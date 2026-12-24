import type { Response } from 'express';
import webpush from 'web-push';
import { sql } from '../db';
import { env } from '../env';

/**
 * Notification delivery. New rows in public.notifications fire pg_notify('kku_notification');
 * this module LISTENs, claims each row once (push_sent_at), and hands it to
 *   1. open app windows of that user (server-sent events), and
 *   2. every registered device of that user (Web Push, if VAPID keys are configured).
 * A sweep re-delivers anything that arrived while the listener was down.
 */

export const pushEnabled = Boolean(env.vapidPublicKey && env.vapidPrivateKey);
let vapidReady = false;
function ensureVapid(): boolean {
  if (!pushEnabled) return false;
  if (!vapidReady) {
    webpush.setVapidDetails(env.vapidSubject, env.vapidPublicKey, env.vapidPrivateKey);
    vapidReady = true;
  }
  return true;
}

/**
 * Push endpoints are URLs supplied by browsers. Only well-known push services are accepted,
 * so the server can never be used to send requests to arbitrary hosts (SSRF).
 */
const PUSH_HOST_SUFFIXES = [
  'fcm.googleapis.com', // Chrome, Edge (Android), Opera, Samsung Internet
  'push.services.mozilla.com', // Firefox
  'notify.windows.com', // Edge on Windows
  'push.apple.com', // Safari / iOS home-screen apps
];
export function isAllowedPushEndpoint(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return false;
  const host = url.hostname.toLowerCase();
  return PUSH_HOST_SUFFIXES.some((s) => host === s || host.endsWith(`.${s}`));
}

// ── Server-sent events hub (one process; see HANDOVER for multi-instance notes) ──
const MAX_STREAMS_PER_USER = 6;
const streams = new Map<string, Set<Response>>();

export function addStream(userId: string, res: Response): () => void {
  let set = streams.get(userId);
  if (!set) streams.set(userId, (set = new Set()));
  if (set.size >= MAX_STREAMS_PER_USER) {
    const oldest = set.values().next().value as Response | undefined;
    if (oldest) {
      set.delete(oldest);
      oldest.end();
    }
  }
  set.add(res);
  return () => {
    set!.delete(res);
    if (set!.size === 0) streams.delete(userId);
  };
}

export function writeEvent(res: Response, event: string, data: unknown) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function broadcastToUser(userId: string, event: string, data: unknown) {
  for (const res of streams.get(userId) ?? []) writeEvent(res, event, data);
}

/** Read state changed in one window: keep the badge in step in the user's other windows. */
export function publishUnread(userId: string, unread: number) {
  broadcastToUser(userId, 'unread', { unread });
}

export interface PushPayload {
  id: string;
  kind: string;
  priority: 'NORMAL' | 'HIGH';
  title: string;
  body: string | null;
  link: string | null;
  createdAt: string;
  unread: number;
}

/** Push messages are capped at ~4 KB after encryption; Thai text is 3 bytes a character. */
export function pushBody(payload: PushPayload): string {
  const body = payload.body && payload.body.length > 280 ? `${payload.body.slice(0, 279)}…` : payload.body;
  return JSON.stringify({ ...payload, body });
}

interface ClaimedRow {
  id: string;
  userId: string;
  kind: string;
  priority: 'NORMAL' | 'HIGH';
  title: string;
  body: string | null;
  link: string | null;
  createdAt: Date;
}

interface SubscriptionRow {
  id: string;
  endpoint: string;
  p256dh: string;
  authSecret: string;
}

type Sender = (sub: SubscriptionRow, body: string, priority: 'NORMAL' | 'HIGH') => Promise<void>;

const defaultSender: Sender = async (sub, body, priority) => {
  await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.authSecret } }, body, {
    TTL: 24 * 60 * 60,
    urgency: priority === 'HIGH' ? 'high' : 'normal',
  });
};
let sender: Sender = defaultSender;
/** Tests replace the network call. */
export function setPushSender(fn: Sender | null) {
  sender = fn ?? defaultSender;
}

/** Delivers one notification. Safe to call more than once: only the first call claims it. */
export async function deliver(id: string): Promise<{ delivered: boolean; pushed: number; removed: number }> {
  const [row] = await sql<ClaimedRow[]>`
    update public.notifications set push_sent_at = now()
    where id = ${id} and push_sent_at is null
    returning id, user_id, kind, priority, title, body, link, created_at`;
  if (!row) return { delivered: false, pushed: 0, removed: 0 };
  const [{ unread }] = await sql<{ unread: number }[]>`
    select count(*)::int as unread from public.notifications where user_id = ${row.userId} and read_at is null`;
  const payload: PushPayload = {
    id: row.id,
    kind: row.kind,
    priority: row.priority,
    title: row.title,
    body: row.body,
    link: row.link,
    createdAt: new Date(row.createdAt).toISOString(),
    unread,
  };
  broadcastToUser(row.userId, 'notification', payload);

  if (!ensureVapid() && sender === defaultSender) return { delivered: true, pushed: 0, removed: 0 };
  const subs = await sql<SubscriptionRow[]>`
    select id, endpoint, p256dh, auth_secret from public.push_subscriptions where user_id = ${row.userId}`;
  const body = pushBody(payload);
  let pushed = 0;
  let removed = 0;
  await Promise.all(
    subs.map(async (sub) => {
      if (!isAllowedPushEndpoint(sub.endpoint)) {
        await sql`delete from public.push_subscriptions where id = ${sub.id}`;
        removed++;
        return;
      }
      try {
        await sender(sub, body, row.priority);
        pushed++;
        await sql`update public.push_subscriptions set last_success_at = now(), failure_count = 0 where id = ${sub.id}`;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          // The browser dropped this subscription (uninstalled, permission revoked, expired).
          await sql`delete from public.push_subscriptions where id = ${sub.id}`;
          removed++;
        } else {
          await sql`
            with u as (update public.push_subscriptions set failure_count = failure_count + 1 where id = ${sub.id} returning id, failure_count)
            delete from public.push_subscriptions p using u where p.id = u.id and u.failure_count >= 10`;
          console.warn(`push delivery failed (status ${status ?? 'n/a'})`);
        }
      }
    })
  );
  return { delivered: true, pushed, removed };
}

// ── Queue with bounded concurrency ──
const queue: string[] = [];
const queued = new Set<string>();
let active = 0;
const CONCURRENCY = 4;

function enqueue(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id) || queued.has(id)) return;
  queued.add(id);
  queue.push(id);
  pump();
}

function pump() {
  while (active < CONCURRENCY && queue.length) {
    const id = queue.shift()!;
    active++;
    deliver(id)
      .catch((err) => console.warn('notification delivery error:', (err as Error).message))
      .finally(() => {
        active--;
        queued.delete(id);
        pump();
      });
  }
}

async function sweep() {
  try {
    const rows = await sql<{ id: string }[]>`
      select id from public.notifications
      where push_sent_at is null and created_at > now() - interval '1 day'
      order by created_at limit 500`;
    rows.forEach((r) => enqueue(r.id));
  } catch (err) {
    console.warn('notification sweep failed:', (err as Error).message);
  }
}

let started = false;
export async function startNotificationDispatcher(): Promise<void> {
  if (started) return;
  started = true;
  try {
    await sql.listen('kku_notification', (id) => enqueue(id), () => void sweep());
    setInterval(() => void sweep(), 60_000).unref();
    console.log(`Notifications: live delivery on${pushEnabled ? ', Web Push on' : ', Web Push off (no VAPID keys)'}.`);
  } catch (err) {
    started = false;
    console.warn('Notifications: listener not started (migrations applied?):', (err as Error).message);
  }
}
