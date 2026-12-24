import { BellRing, CheckCheck, Inbox, Megaphone, Send, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useRouter } from '../../lib/router';
import { Button, cx, EmptyState, ErrorNote, SelectField, Spinner, TabRow, Tag, TextArea, TextField } from '../../ui/primitives';
import { useToast } from '../../ui/Sheet';
import { fieldErrorsOf, get, messageOf, post, v1Page, type Page } from '../api';
import { InstallCard, PushSetupCard } from '../notify/DeviceSetup';
import { useNotifications, V1_NOTIFICATION } from '../notify/NotificationsProvider';
import { dayHeading, dayKey, kindIcon, relativeThai, safeLink, type NotificationItem } from '../notify/shared';
import { useP1 } from '../session';
import { PageBody, PageHeader } from '../Shell';
import { Panel } from '../ui';
import { V1_REFRESH } from '../hooks';

type Tab = 'all' | 'unread' | 'send';
const PAGE_SIZE = 30;

export function NotificationsPage() {
  const { can } = useP1();
  const { unread, markRead } = useNotifications();
  const toast = useToast();
  const canSend = can('notifications.send');
  const [tab, setTab] = useState<Tab>('all');

  const tabs: { value: Tab; label: string; count?: number }[] = [
    { value: 'all', label: 'ทั้งหมด' },
    { value: 'unread', label: 'ยังไม่อ่าน', count: unread },
    ...(canSend ? [{ value: 'send' as Tab, label: 'ส่งประกาศ' }] : []),
  ];

  return (
    <>
      <PageHeader
        title="การแจ้งเตือน"
        actions={
          tab !== 'send' ? (
            <Button
              icon={<CheckCheck />}
              disabled={unread === 0}
              onClick={() =>
                void markRead()
                  .then(() => toast('อ่านทั้งหมดแล้ว'))
                  .catch((e) => toast(messageOf(e), 'error'))
              }
            >
              อ่านทั้งหมดแล้ว
            </Button>
          ) : undefined
        }
      >
        <TabRow value={tab} onChange={setTab} tabs={tabs} />
      </PageHeader>
      <PageBody>
        {tab === 'send' && canSend ? (
          <BroadcastSection />
        ) : (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
            <Inbox_ filter={tab === 'unread' ? 'unread' : 'all'} />
            <aside className="flex flex-col gap-4 lg:sticky lg:top-6">
              <PushSetupCard prominent={false} />
              <InstallCard narrow />
              <SoundToggle />
            </aside>
          </div>
        )}
      </PageBody>
    </>
  );
}

function SoundToggle() {
  const { sound, setSound } = useNotifications();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={sound}
      onClick={() => setSound(!sound)}
      className="card flex min-h-[64px] items-center gap-3.5 px-5 py-3 text-left"
    >
      <span aria-hidden className={cx('grid size-10 place-items-center rounded-[12px]', sound ? 'bg-ink text-white' : 'bg-ground text-ink-3')}>
        {sound ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-semibold">เสียงและการสั่นในแอป</span>
        <span className="block text-[14px] text-ink-3">{sound ? 'เปิดอยู่ — แตะเพื่อปิด' : 'ปิดอยู่ — แตะเพื่อเปิด'}</span>
      </span>
      <span aria-hidden className={cx('relative h-7 w-12 shrink-0 rounded-full transition-colors', sound ? 'bg-brand' : 'bg-ground-2')}>
        <span className={cx('absolute top-1 size-5 rounded-full bg-white shadow transition-[left]', sound ? 'left-6' : 'left-1')} />
      </span>
    </button>
  );
}

function Inbox_({ filter }: { filter: 'all' | 'unread' }) {
  const { markRead } = useNotifications();
  const { navigate } = useRouter();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(
    async (p: number) => {
      const res = (await v1Page<NotificationItem>(
        `/notifications?page=${p}&pageSize=${PAGE_SIZE}${filter === 'unread' ? '&filter=unread' : ''}`
      )) as Page<NotificationItem>;
      return res;
    },
    [filter]
  );

  const reload = useCallback(async () => {
    try {
      const res = await load(1);
      setItems(res.data);
      setTotal(res.pagination.total);
      setPage(1);
      setError(null);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, [load]);

  useEffect(() => {
    setLoading(true);
    void reload();
  }, [reload]);

  // New arrivals and read-state changes elsewhere refresh the list in place; so does pull-to-refresh.
  useEffect(() => {
    const on = () => void reload();
    const onPull = (e: Event) => {
      const list = (e as CustomEvent<Promise<unknown>[]>).detail;
      const p = reload();
      if (Array.isArray(list)) list.push(p);
    };
    window.addEventListener(V1_NOTIFICATION, on);
    window.addEventListener(V1_REFRESH, onPull);
    return () => {
      window.removeEventListener(V1_NOTIFICATION, on);
      window.removeEventListener(V1_REFRESH, onPull);
    };
  }, [reload]);

  const loadMore = async () => {
    setMore(true);
    try {
      const res = await load(page + 1);
      setItems((list) => [...list, ...res.data.filter((n) => !list.some((x) => x.id === n.id))]);
      setPage(page + 1);
      setTotal(res.pagination.total);
    } finally {
      setMore(false);
    }
  };

  const groups = useMemo(() => {
    const out: { key: string; items: NotificationItem[] }[] = [];
    for (const n of items) {
      const key = dayKey(n.createdAt);
      const last = out[out.length - 1];
      if (last?.key === key) last.items.push(n);
      else out.push({ key, items: [n] });
    }
    return out;
  }, [items]);

  if (loading) return <Spinner />;
  if (error) return <ErrorNote message={messageOf(error)} onRetry={() => void reload()} />;
  if (!items.length) {
    return (
      <EmptyState
        icon={<Inbox />}
        title={filter === 'unread' ? 'อ่านครบทุกรายการแล้ว' : 'ยังไม่มีการแจ้งเตือน'}
        body="เมื่อได้รับการแต่งตั้ง ได้รับสิทธิ์ใหม่ หรือมีประกาศจากชมรม จะแสดงที่นี่และเด้งเตือนบนอุปกรณ์ที่เปิดการแจ้งเตือนไว้"
      />
    );
  }

  const open = (n: NotificationItem) => {
    if (!n.readAt) void markRead([n.id]).catch(() => {});
    navigate(safeLink(n.link));
  };

  return (
    <div className="flex flex-col gap-6" data-testid="notification-list">
      {groups.map((g) => (
        <section key={g.key} aria-labelledby={`day-${g.key}`}>
          <h2 id={`day-${g.key}`} className="mb-2 px-1 text-[14px] font-semibold text-ink-3">
            {dayHeading(g.key)}
          </h2>
          <ul className="card divide-y-[1.5px] divide-rule-soft overflow-hidden">
            {g.items.map((n) => {
              const Icon = kindIcon(n.kind);
              const isUnread = !n.readAt;
              const high = n.priority === 'HIGH';
              return (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => open(n)}
                    data-testid="notification-row"
                    data-unread={isUnread || undefined}
                    className={cx(
                      'relative flex w-full items-start gap-3.5 px-4 py-4 text-left transition-colors sm:px-5',
                      isUnread ? 'bg-brand-soft/60 hover:bg-brand-soft' : 'hover:bg-ground'
                    )}
                  >
                    {isUnread && <span aria-hidden className="absolute top-0 bottom-0 left-0 w-1 bg-brand" />}
                    <span
                      aria-hidden
                      className={cx(
                        'grid size-11 shrink-0 place-items-center rounded-[13px] [&_svg]:size-[21px] [&_svg]:stroke-[2.1]',
                        high && isUnread ? 'bg-brand text-white' : isUnread ? 'bg-ink text-white' : 'bg-ground text-ink-3'
                      )}
                    >
                      <Icon />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className={cx('text-[16px] leading-snug', isUnread ? 'font-bold text-ink' : 'font-semibold text-ink-2')}>
                          {n.title}
                        </span>
                        {high && <Tag tone="brand">สำคัญ</Tag>}
                        {n.kind === 'broadcast' && <Tag>ประกาศ</Tag>}
                      </span>
                      {n.body && <span className="mt-0.5 block text-[15px] leading-relaxed whitespace-pre-line text-ink-3">{n.body}</span>}
                      <span className="mt-1 block text-[13.5px] text-ink-3">
                        {relativeThai(n.createdAt)}
                        {isUnread && <span className="sr-only"> · ยังไม่อ่าน</span>}
                      </span>
                    </span>
                    {isUnread && <span aria-hidden className="mt-2 size-2.5 shrink-0 rounded-full bg-brand" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {items.length < total && (
        <Button className="self-center" busy={more} onClick={() => void loadMore()}>
          ดูเพิ่มเติม ({total - items.length})
        </Button>
      )}
    </div>
  );
}

// ── Broadcast composer ──
interface Targets {
  all: boolean;
  departments: { id: string; code: string; nameTh: string }[];
}
interface BroadcastRow {
  id: string;
  audience: 'ALL' | 'DEPARTMENT';
  priority: 'NORMAL' | 'HIGH';
  title: string;
  body: string;
  link: string | null;
  recipientCount: number;
  createdAt: string;
  departmentName: string | null;
  senderName: string;
  mine: boolean;
}

const LINK_OPTIONS = [
  { value: '', label: 'หน้าการแจ้งเตือน (ค่าเริ่มต้น)' },
  { value: '/home', label: 'หน้าแรก' },
  { value: '/organization/chart', label: 'โครงสร้างองค์กร' },
  { value: '/directory', label: 'สมุดรายชื่อ' },
  { value: '/my-profile', label: 'โปรไฟล์ของฉัน' },
];

function BroadcastSection() {
  const toast = useToast();
  const [targets, setTargets] = useState<Targets | null>(null);
  const [history, setHistory] = useState<BroadcastRow[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [audience, setAudience] = useState('');
  const [priority, setPriority] = useState<'NORMAL' | 'HIGH'>('NORMAL');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});

  const loadHistory = useCallback(async () => {
    setHistory(await get<BroadcastRow[]>('/notifications/broadcasts'));
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        const t = await get<Targets>('/notifications/broadcast-targets');
        setTargets(t);
        setAudience(t.all ? 'ALL' : t.departments[0] ? `DEPARTMENT:${t.departments[0].id}` : '');
        await loadHistory();
      } catch (e) {
        setError(e);
      }
    })();
  }, [loadHistory]);

  if (error) return <ErrorNote message={messageOf(error)} />;
  if (!targets) return <Spinner />;
  if (!targets.all && !targets.departments.length) {
    return <EmptyState icon={<Megaphone />} title="ยังไม่มีกลุ่มที่คุณส่งประกาศถึงได้" body="สิทธิ์ส่งประกาศผูกกับตำแหน่งในวาระปัจจุบัน" />;
  }

  const options = [
    ...(targets.all ? [{ value: 'ALL', label: 'สมาชิกที่ใช้งานอยู่ทุกคน' }] : []),
    ...targets.departments.map((d) => ({ value: `DEPARTMENT:${d.id}`, label: d.nameTh, group: 'เฉพาะฝ่าย' })),
  ];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!title.trim()) errs.title = 'กรุณากรอกหัวข้อ';
    if (!body.trim()) errs.body = 'กรุณากรอกรายละเอียด';
    setFields(errs);
    if (Object.keys(errs).length) return;
    const [aud, dept] = audience.split(':');
    const who = options.find((o) => o.value === audience)?.label ?? '';
    if (!window.confirm(`ส่งประกาศถึง “${who}” ตอนนี้เลยไหม?\nผู้รับจะได้รับการแจ้งเตือนทันที และยกเลิกไม่ได้`)) return;
    setBusy(true);
    try {
      const res = await post<{ id: string; recipients: number }>('/notifications/broadcasts', {
        audience: aud,
        departmentId: dept ?? null,
        priority,
        title: title.trim(),
        body: body.trim(),
        link: link || null,
      });
      toast(res.recipients ? `ส่งถึง ${res.recipients} คนแล้ว` : 'บันทึกแล้ว แต่ยังไม่มีผู้รับในกลุ่มนี้');
      setTitle('');
      setBody('');
      setLink('');
      setPriority('NORMAL');
      await loadHistory();
    } catch (err) {
      setFields(fieldErrorsOf(err));
      toast(messageOf(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
      <Panel title="ส่งประกาศแจ้งเตือน">
        <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4" noValidate>
          <SelectField label="ส่งถึง" required value={audience} onChange={(e) => setAudience(e.target.value)} options={options} />
          <fieldset>
            <legend className="field-label mb-1.5">ความสำคัญ</legend>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {(
                [
                  ['NORMAL', 'ปกติ', 'แสดงแถบแจ้งเตือนสักครู่แล้วหายไป'],
                  ['HIGH', 'สำคัญ', 'แถบสีแดงค้างจนกว่าจะกดดู · เด้งบนเครื่องแบบค้างไว้'],
                ] as const
              ).map(([value, label, hint]) => (
                <label
                  key={value}
                  className={cx(
                    'flex cursor-pointer items-start gap-3 rounded-[16px] p-3.5 transition-shadow',
                    priority === value ? 'bg-paper shadow-[inset_0_0_0_2px_var(--color-ink)]' : 'bg-ground'
                  )}
                >
                  <input
                    type="radio"
                    name="priority"
                    value={value}
                    checked={priority === value}
                    onChange={() => setPriority(value)}
                    className="mt-1 size-5 accent-brand"
                  />
                  <span>
                    <span className="block text-[16px] font-semibold">{label}</span>
                    <span className="block text-[14px] text-ink-3">{hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <TextField
            label="หัวข้อ"
            required
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            error={fields.title}
            hint={`${title.length}/120 · สั้น ชัด อ่านจบในแถบแจ้งเตือน`}
          />
          <TextArea
            label="รายละเอียด"
            required
            rows={4}
            maxLength={1000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            error={fields.body}
            hint={`${body.length}/1000 · บนหน้าจอล็อกจะเห็นประมาณ 2–3 บรรทัดแรก`}
          />
          <SelectField label="เมื่อแตะแล้วเปิดหน้า" value={link} onChange={(e) => setLink(e.target.value)} options={LINK_OPTIONS} error={fields.link} />
          <div className="flex justify-end">
            <Button type="submit" variant="primary" size="lg" icon={<Send />} busy={busy}>
              ส่งประกาศ
            </Button>
          </div>
        </form>
      </Panel>

      <div className="flex flex-col gap-4">
        <section aria-label="ตัวอย่าง">
          <p className="mb-2 px-1 text-[14px] font-semibold text-ink-3">ตัวอย่างที่ผู้รับจะเห็น</p>
          <div className={cx('rounded-[22px] p-4 text-white shadow-[var(--shadow-lift)]', priority === 'HIGH' ? 'bg-brand' : 'bg-ink')}>
            <div className="flex items-start gap-3">
              <span className={cx('grid size-11 shrink-0 place-items-center rounded-[14px]', priority === 'HIGH' ? 'bg-white text-brand' : 'bg-brand text-white')}>
                <BellRing className="size-[22px]" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className={cx('text-[12.5px] font-semibold', priority === 'HIGH' ? 'text-white/85' : 'text-brand-on-ink')}>
                  {priority === 'HIGH' ? 'สำคัญ · ' : ''}KKU STARTUP · เมื่อสักครู่
                </p>
                <p className="text-[16.5px] leading-snug font-bold break-words">{title.trim() || 'หัวข้อประกาศ'}</p>
                <p className="mt-0.5 line-clamp-3 text-[14.5px] break-words text-white/85">{body.trim() || 'รายละเอียดสั้น ๆ ของประกาศ'}</p>
              </div>
            </div>
          </div>
        </section>

        <Panel title="ประกาศที่ส่งล่าสุด">
          {history.length === 0 ? (
            <p className="text-[15px] text-ink-3">ยังไม่มีประกาศ</p>
          ) : (
            <ul className="-my-2 divide-y-[1.5px] divide-rule-soft">
              {history.map((b) => (
                <li key={b.id} className="py-3">
                  <p className="flex flex-wrap items-center gap-2 text-[15.5px] font-semibold">
                    {b.title}
                    {b.priority === 'HIGH' && <Tag tone="brand">สำคัญ</Tag>}
                  </p>
                  <p className="mt-0.5 text-[14px] text-ink-3">
                    {b.audience === 'ALL' ? 'ทุกคน' : b.departmentName} · ผู้รับ {b.recipientCount} คน · {b.mine ? 'คุณ' : b.senderName} ·{' '}
                    {relativeThai(b.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
