import { Router } from 'express';
import { env } from '../../env';
import { ApiError, h, jb, ok, rateLimit, requireIdentity, withActor } from '../core';
import { Input, q, qInt } from '../input';
import { addStream, isAllowedPushEndpoint, publishUnread, pushEnabled, writeEvent } from '../push';

export const notifications = Router();

const SELECT = `id, kind, priority, title, body, link, entity_type, entity_id, broadcast_id, created_at, read_at`;

/** Inbox: newest first. `?filter=unread` for unread only. */
notifications.get(
  '/notifications',
  h(async (req, res) => {
    const unreadOnly = q(req.query, 'filter', 10) === 'unread';
    const page = qInt(req.query, 'page', 1, 1000, 1);
    const pageSize = qInt(req.query, 'pageSize', 1, 100, 30);
    const result = await withActor(req, async (tx) => {
      const [{ canReceiveNotifications: allowed }] = await tx`select app.can_receive_notifications()`;
      if (!allowed) throw new ApiError(403, 'FORBIDDEN', 'บัญชีนี้รับการแจ้งเตือนไม่ได้');
      const rows = await tx.unsafe(
        `select ${SELECT}, count(*) over () as total from public.notifications
         where user_id = auth.uid() ${unreadOnly ? 'and read_at is null' : ''}
         order by created_at desc limit $1 offset $2`,
        [pageSize, (page - 1) * pageSize]
      );
      const [{ unread }] = await tx`select count(*)::int as unread from public.notifications where user_id = auth.uid() and read_at is null`;
      const total = rows.length ? Number(rows[0].total) : 0;
      return { rows: rows.map(({ total: _t, ...r }) => r), total, unread };
    });
    res.json({
      data: result.rows,
      pagination: { total: result.total, page, pageSize },
      unread: result.unread,
      requestId: res.getHeader('X-Request-Id'),
    });
  })
);

/** Badge count and this account's delivery setup. */
notifications.get(
  '/notifications/summary',
  h(async (req, res) => {
    const data = await withActor(req, async (tx) => {
      const [{ canReceiveNotifications: allowed }] = await tx`select app.can_receive_notifications()`;
      if (!allowed) return { unread: 0, pushDevices: 0, allowed: false };
      const [{ unread }] = await tx`select count(*)::int as unread from public.notifications where user_id = auth.uid() and read_at is null`;
      const [{ myPushDeviceCount: pushDevices }] = await tx`select app.my_push_device_count()`;
      return { unread, pushDevices, allowed: true };
    });
    ok(res, { ...data, push: { enabled: pushEnabled, publicKey: pushEnabled ? env.vapidPublicKey : null } });
  })
);

/** Marks the given notifications (or all, when `ids` is omitted) as read. */
notifications.post(
  '/notifications/read',
  h(async (req, res) => {
    const body = (req.body ?? {}) as { ids?: unknown };
    let ids: string[] | null = null;
    if (body.ids !== undefined) {
      if (!Array.isArray(body.ids) || body.ids.length > 200 || !body.ids.every((v) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v))) {
        throw new ApiError(400, 'VALIDATION', 'รายการแจ้งเตือนไม่ถูกต้อง');
      }
      ids = body.ids as string[];
    }
    const id = requireIdentity(req).id;
    const data = await withActor(req, async (tx) => {
      const [{ markNotificationsRead: changed }] = await tx`select app.mark_notifications_read(${ids ? `{${ids.join(',')}}` : null}::uuid[])`;
      const [{ unread }] = await tx`select count(*)::int as unread from public.notifications where user_id = auth.uid() and read_at is null`;
      return { changed, unread };
    });
    publishUnread(id, data.unread);
    ok(res, data);
  })
);

notifications.post(
  '/notifications/test',
  rateLimit('notification-test', 6, 10 * 60_000),
  h(async (req, res) => {
    const data = await withActor(req, async (tx) => {
      const [{ sendTestNotification: id }] = await tx`select app.send_test_notification()`;
      return { id };
    });
    ok(res, { ...data, push: pushEnabled });
  })
);

/**
 * Live updates for open app windows (server-sent events over an authenticated fetch).
 * Closed after 10 minutes so the client reconnects with a fresh token.
 */
notifications.get(
  '/notifications/stream',
  rateLimit('notification-stream', 60, 60_000),
  h(async (req, res) => {
    const identity = requireIdentity(req);
    const unread = await withActor(req, async (tx) => {
      const [{ canReceiveNotifications: allowed }] = await tx`select app.can_receive_notifications()`;
      if (!allowed) throw new ApiError(403, 'FORBIDDEN', 'บัญชีนี้รับการแจ้งเตือนไม่ได้');
      const [{ unread: n }] = await tx`select count(*)::int as unread from public.notifications where user_id = auth.uid() and read_at is null`;
      return n as number;
    });
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    res.write('retry: 5000\n\n');
    writeEvent(res, 'ready', { unread });
    const remove = addStream(identity.id, res);
    const heartbeat = setInterval(() => res.write(': keep-alive\n\n'), 25_000);
    const lifetime = setTimeout(() => {
      writeEvent(res, 'reconnect', {});
      res.end();
    }, 10 * 60_000);
    req.on('close', () => {
      clearInterval(heartbeat);
      clearTimeout(lifetime);
      remove();
    });
  })
);

// ── Device registration (Web Push) ──
notifications.post(
  '/push/subscriptions',
  rateLimit('push-subscribe', 30, 15 * 60_000),
  h(async (req, res) => {
    if (!pushEnabled) throw new ApiError(422, 'DOMAIN_RULE', 'เซิร์ฟเวอร์ยังไม่ได้เปิดการแจ้งเตือนแบบพุช (ยังไม่ได้ตั้งค่า VAPID)');
    const body = (req.body ?? {}) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
    const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : '';
    const p256dh = typeof body.keys?.p256dh === 'string' ? body.keys.p256dh : '';
    const auth = typeof body.keys?.auth === 'string' ? body.keys.auth : '';
    if (!endpoint || endpoint.length > 1000 || !isAllowedPushEndpoint(endpoint)) {
      throw new ApiError(400, 'VALIDATION', 'เบราว์เซอร์นี้ใช้บริการแจ้งเตือนที่ระบบไม่รองรับ');
    }
    if (!/^[A-Za-z0-9_-]{40,200}={0,2}$/.test(p256dh) || !/^[A-Za-z0-9_-]{10,100}={0,2}$/.test(auth)) {
      throw new ApiError(400, 'VALIDATION', 'ข้อมูลการลงทะเบียนอุปกรณ์ไม่ถูกต้อง');
    }
    const agent = String(req.headers['user-agent'] ?? '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 300) || null;
    const data = await withActor(req, async (tx) => {
      const [{ savePushSubscription: id }] = await tx`select app.save_push_subscription(${endpoint}, ${p256dh}, ${auth}, ${agent})`;
      const [{ myPushDeviceCount: devices }] = await tx`select app.my_push_device_count()`;
      return { id, devices };
    });
    ok(res, data);
  })
);

notifications.post(
  '/push/unsubscribe',
  h(async (req, res) => {
    const body = (req.body ?? {}) as { endpoint?: unknown };
    const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim().slice(0, 1000) : '';
    if (!endpoint) throw new ApiError(400, 'VALIDATION', 'ไม่พบอุปกรณ์ที่จะยกเลิก');
    const data = await withActor(req, async (tx) => {
      const [{ deletePushSubscription: removed }] = await tx`select app.delete_push_subscription(${endpoint})`;
      return { removed };
    });
    ok(res, data);
  })
);

// ── Broadcasts ──
notifications.get(
  '/notifications/broadcast-targets',
  h(async (req, res) => {
    const data = await withActor(req, async (tx) => {
      const [{ broadcastTargets }] = await tx`select app.broadcast_targets()`;
      return broadcastTargets;
    });
    ok(res, data);
  })
);

notifications.get(
  '/notifications/broadcasts',
  h(async (req, res) => {
    const data = await withActor(req, async (tx) => {
      const [{ broadcastHistory }] = await tx`select app.broadcast_history(30)`;
      // jsonb keys are snake_case; match the camelCase used everywhere else.
      return (broadcastHistory as Record<string, unknown>[]).map((r) =>
        Object.fromEntries(Object.entries(r).map(([k, v]) => [k.replace(/_([a-z])/g, (_m, c: string) => c.toUpperCase()), v]))
      );
    });
    ok(res, data);
  })
);

notifications.post(
  '/notifications/broadcasts',
  rateLimit('broadcast', 10, 10 * 60_000),
  h(async (req, res) => {
    const input = Input.from(req.body);
    input.oneOf('audience', ['ALL', 'DEPARTMENT'] as const, { required: true });
    input.uuid('departmentId');
    input.oneOf('priority', ['NORMAL', 'HIGH'] as const);
    input.text('title', { max: 120, required: true });
    input.text('body', { max: 1000, required: true });
    input.text('link', {
      max: 300,
      pattern: /^\/(?!\/)[A-Za-z0-9/_.?=&%-]*$/,
      patternMessage: 'ลิงก์ต้องเป็นหน้าในระบบ เช่น /directory',
    });
    const out = input.out;
    if (out.audience === 'DEPARTMENT' && !out.department_id) input.fail('departmentId', 'กรุณาเลือกฝ่าย');
    const payload = input.done();
    const data = await withActor(req, async (tx) => {
      const [{ sendBroadcast }] = await tx`select app.send_broadcast(${jb(payload)})`;
      return sendBroadcast;
    });
    ok(res, data);
  })
);
