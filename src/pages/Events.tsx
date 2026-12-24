import { ArrowLeft, CalendarDays, Check, MapPin, Pencil, Plus, ScanLine, Search, Trash2, Undo2, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { PageBody, PageHeader } from '../app/Shell';
import { del, errorMessage, post, put } from '../lib/api';
import { dateShort, dateTH, dayParts, fromLocalInput, timeTH, toLocalInput } from '../lib/format';
import { Link, takeQueryParam, useRouter } from '../lib/router';
import { useSession } from '../lib/session';
import { useResource } from '../lib/useResource';
import { departmentLabel, EVENT_TYPES, FIELD, type Attendee, type Budget, type EventItem, type MemberRef } from '../shared/erp';
import { Button, cx, EmptyState, ErrorNote, IconButton, SelectField, Spinner, TabRow, Tag, TextArea, TextField } from '../ui/primitives';
import { Sheet, SheetForm, useConfirm, useToast } from '../ui/Sheet';
import { ActionButton, Status } from '../ui/Card';

const isPast = (e: EventItem) => new Date(e.endsAt ?? e.startsAt).getTime() < Date.now();

// ── Event form ──

function EventForm({ event, onDone, onCancel }: { event: EventItem | null; onDone: () => void; onCancel: () => void }) {
  const confirm = useConfirm();
  const budgets = useResource<Pick<Budget, 'id' | 'name' | 'term'>[]>('/finance/budgets');
  const [f, setF] = useState({
    title: event?.title ?? '',
    eventType: event?.eventType ?? '',
    location: event?.location ?? '',
    startsAt: toLocalInput(event?.startsAt),
    endsAt: toLocalInput(event?.endsAt),
    capacity: event?.capacity ? String(event.capacity) : '',
    budgetId: event?.budgetId ?? '',
    description: event?.description ?? '',
  });
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));

  return (
    <SheetForm
      submitLabel={event ? 'บันทึก' : 'สร้างกิจกรรม'}
      onCancel={onCancel}
      onSubmit={async () => {
        const body = {
          ...f,
          startsAt: fromLocalInput(f.startsAt),
          endsAt: f.endsAt ? fromLocalInput(f.endsAt) : null,
          capacity: f.capacity ? Number(f.capacity) : null,
        };
        if (event) await put(`/events/${event.id}`, body);
        else await post('/events', body);
        onDone();
      }}
      danger={
        event && (
          <Button
            variant="danger"
            size="sm"
            icon={<Trash2 />}
            onClick={async () => {
              if (!confirm(`ลบกิจกรรม "${event.title}" และรายชื่อผู้เข้าร่วมทั้งหมด?`)) return;
              await del(`/events/${event.id}`);
              onDone();
            }}
          >
            ลบ
          </Button>
        )
      }
    >
      <TextField label="ชื่อกิจกรรม" required maxLength={FIELD.TITLE} value={f.title} onChange={(e) => set({ title: e.target.value })} placeholder="เช่น Pitch Deck Clinic ครั้งที่ 3" />
      <div className="grid grid-cols-2 gap-5">
        <SelectField label="ประเภท" required value={f.eventType} onChange={(e) => set({ eventType: e.target.value as EventItem['eventType'] })} placeholder="เลือก" options={EVENT_TYPES.map((t) => ({ value: t, label: t }))} />
        <TextField label="รับได้ (คน)" type="number" min="1" inputMode="numeric" value={f.capacity} onChange={(e) => set({ capacity: e.target.value })} placeholder="ไม่จำกัด" />
        <TextField label="เริ่ม" type="datetime-local" required value={f.startsAt} onChange={(e) => set({ startsAt: e.target.value })} />
        <TextField label="จบ" type="datetime-local" value={f.endsAt} onChange={(e) => set({ endsAt: e.target.value })} />
      </div>
      <TextField label="สถานที่" required maxLength={FIELD.MEDIUM} value={f.location} onChange={(e) => set({ location: e.target.value })} placeholder="เช่น ห้อง Innovation Lab ตึก SC09" />
      <SelectField
        label="ใช้งบ"
        value={f.budgetId}
        onChange={(e) => set({ budgetId: e.target.value })}
        placeholder="ไม่ระบุ"
        options={(budgets.data ?? []).map((b) => ({ value: b.id, label: b.name }))}
      />
      <TextArea label="รายละเอียด" maxLength={2000} rows={4} value={f.description} onChange={(e) => set({ description: e.target.value })} />
    </SheetForm>
  );
}

// ── My attendance ──

function MyAttendance({ events }: { events: EventItem[] }) {
  const attended = events.filter((e) => e.myCheckedInAt).sort((a, b) => b.startsAt.localeCompare(a.startsAt));
  const registered = events.filter((e) => e.myRegisteredAt && !e.myCheckedInAt && !isPast(e)).length;
  return (
    <section className="card flex min-w-0 flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center sm:gap-8" aria-labelledby="attendance-title">
      <div className="flex items-end gap-6">
        <div>
          <h2 id="attendance-title" className="text-[14.5px] text-ink-3">
            ฉันเข้าร่วมแล้ว
          </h2>
          <div className="num text-[40px] leading-none font-bold">
            {attended.length}
            <span className="ml-1.5 text-[17px] font-semibold text-ink-3">กิจกรรม</span>
          </div>
        </div>
        {registered > 0 && (
          <div>
            <div className="text-[14.5px] text-ink-3">ลงไว้แล้ว</div>
            <div className="num text-[28px] leading-none font-bold">{registered}</div>
          </div>
        )}
      </div>
      {attended.length > 0 ? (
        <ul className="-mx-5 flex min-w-0 flex-1 gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:px-0">
          {attended.slice(0, 6).map((e) => (
            <li key={e.id} className="flex shrink-0 items-center gap-2 rounded-full bg-go-soft py-1.5 pr-3.5 pl-2 text-[14.5px] font-semibold text-go">
              <Check className="size-4 stroke-[2.75]" aria-hidden />
              <span className="num">{dateShort(e.startsAt)}</span>
              <span className="max-w-[16ch] truncate text-ink">{e.title}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[15.5px] text-ink-2">ลงทะเบียนกิจกรรมด้านล่าง แล้วให้กรรมการเช็คชื่อหน้างาน ประวัติจะขึ้นที่นี่</p>
      )}
    </section>
  );
}

// ── Event card ──

function EventCard({ e, onEdit, onChanged }: { e: EventItem; onEdit: () => void; onChanged: (e: EventItem) => void }) {
  const { isCommittee } = useSession();
  const toast = useToast();
  const { navigate } = useRouter();
  const [busy, setBusy] = useState(false);
  const d = dayParts(e.startsAt);
  const past = isPast(e);
  const full = e.capacity !== null && e.registeredCount >= e.capacity;

  const toggle = async () => {
    setBusy(true);
    try {
      onChanged(e.myRegisteredAt ? await del<EventItem>(`/events/${e.id}/register`) : await post<EventItem>(`/events/${e.id}/register`));
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className={cx('card flex flex-col px-5 py-5', past && 'opacity-85')}>
      <div className="flex items-start gap-4">
        <div className="w-[76px] shrink-0">
          <div className="text-[14px] leading-tight text-ink-3">
            {d.weekday} {d.day} {d.month}
          </div>
          <div className="num text-[25px] leading-tight font-bold">{timeTH(e.startsAt)}</div>
          {e.endsAt && <div className="num text-[13.5px] text-ink-3">ถึง {timeTH(e.endsAt)}</div>}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-[17px] leading-snug font-semibold">{e.title}</h3>
          <div className="mt-1 flex flex-col gap-0.5 text-[14.5px] text-ink-2">
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <MapPin className="size-4 shrink-0 text-ink-3" aria-hidden />
              <span className="truncate">{e.location}</span>
            </span>
            <span className="num inline-flex items-center gap-1.5">
              <Users className="size-4 shrink-0 text-ink-3" aria-hidden />
              {past ? `มา ${e.checkedInCount} จาก ${e.registeredCount} คน` : `ลงทะเบียน ${e.registeredCount}${e.capacity ? `/${e.capacity}` : ''} คน`}
            </span>
          </div>
        </div>
        <Tag className="hidden shrink-0 sm:inline-flex">{e.eventType}</Tag>
      </div>
      {e.description && <p className="mt-3 line-clamp-2 text-[15px] text-ink-2">{e.description}</p>}
      <div className="mt-auto flex flex-wrap items-center gap-2.5 pt-4">
        {e.myCheckedInAt ? (
          <Status kind="attended" at={e.myCheckedInAt} />
        ) : past ? (
          <span className="text-[15px] text-ink-3">จบแล้ว</span>
        ) : e.myRegisteredAt ? (
          <>
            <span className="inline-flex items-center gap-1.5 text-[15.5px] font-semibold text-go">
              <Check className="size-[18px] stroke-[2.75]" aria-hidden />
              ลงทะเบียนแล้ว
            </span>
            <Button size="sm" variant="ghost" busy={busy} onClick={toggle}>
              ยกเลิก
            </Button>
          </>
        ) : (
          <Button variant="primary" busy={busy} disabled={full} onClick={toggle} className="flex-1 sm:flex-none">
            {full ? 'เต็มแล้ว' : 'ลงทะเบียน'}
          </Button>
        )}
        {isCommittee && (
          <span className="ml-auto flex items-center gap-1.5">
            <Button size="sm" variant="dark" icon={<ScanLine />} onClick={() => navigate(`/events/${e.id}`)}>
              เช็คชื่อ
            </Button>
            <IconButton label={`แก้ไข ${e.title}`} onClick={onEdit}>
              <Pencil />
            </IconButton>
          </span>
        )}
      </div>
    </article>
  );
}

export function EventsPage() {
  const { isCommittee } = useSession();
  const { data, error, loading, reload, setData } = useResource<EventItem[]>('/events');
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const [edit, setEdit] = useState<EventItem | 'new' | null>(null);

  useEffect(() => {
    if (takeQueryParam('new') && isCommittee) setEdit('new');
  }, [isCommittee]);

  const all = data ?? [];
  const upcoming = all.filter((e) => !isPast(e)).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const past = all.filter(isPast);
  const list = tab === 'upcoming' ? upcoming : past;

  return (
    <>
      <PageHeader
        title="กิจกรรม"
        description="ลงทะเบียนล่วงหน้า แล้วให้กรรมการเช็คชื่อหน้างาน"
        actions={
          isCommittee && (
            <Button variant="primary" icon={<Plus />} onClick={() => setEdit('new')}>
              สร้างกิจกรรม
            </Button>
          )
        }
      />
      <PageBody className="flex flex-col gap-7">
        {loading && !data ? (
          <Spinner />
        ) : error && !data ? (
          <ErrorNote message={error} onRetry={reload} />
        ) : (
          <>
            <MyAttendance events={all} />
            <div>
              <TabRow
                className="mb-4"
                value={tab}
                onChange={setTab}
                tabs={[
                  { value: 'upcoming', label: 'กำลังจะมาถึง', count: upcoming.length },
                  { value: 'past', label: 'ผ่านไปแล้ว', count: past.length },
                ]}
              />
              {list.length === 0 ? (
                <EmptyState
                  title={tab === 'upcoming' ? 'ยังไม่มีกิจกรรมที่กำลังจะมาถึง' : 'ยังไม่มีกิจกรรมที่ผ่านมา'}
                  action={
                    isCommittee && tab === 'upcoming' ? (
                      <Button variant="primary" onClick={() => setEdit('new')}>
                        สร้างกิจกรรมแรก
                      </Button>
                    ) : undefined
                  }
                />
              ) : (
                <div className="grid gap-3 xl:grid-cols-2">
                  {list.map((e) => (
                    <EventCard key={e.id} e={e} onEdit={() => setEdit(e)} onChanged={(next) => setData(all.map((x) => (x.id === next.id ? next : x)))} />
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </PageBody>
      <Sheet open={edit !== null} onClose={() => setEdit(null)} title={edit === 'new' ? 'สร้างกิจกรรม' : 'แก้ไขกิจกรรม'}>
        {edit && (
          <EventForm
            event={edit === 'new' ? null : edit}
            onCancel={() => setEdit(null)}
            onDone={() => {
              setEdit(null);
              void reload();
            }}
          />
        )}
      </Sheet>
    </>
  );
}

// ── Check-in mode: at the door, on a phone ──

type CheckinRow = { userId: string; displayName: string; studentId: string | null; detail: string | null; registered: boolean; checkedInAt: string | null; by: string | null };

export function CheckinPage({ eventId }: { eventId: string }) {
  const { navigate } = useRouter();
  const toast = useToast();
  const events = useResource<EventItem[]>('/events');
  const attendees = useResource<Attendee[]>(`/events/${eventId}/attendees`);
  const members = useResource<MemberRef[]>('/members/refs');
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<'registered' | 'checked' | 'everyone'>('registered');
  const [fresh, setFresh] = useState<string | null>(null);

  const event = events.data?.find((e) => e.id === eventId);

  const rows: CheckinRow[] = useMemo(() => {
    const byId = new Map<string, CheckinRow>();
    for (const m of members.data ?? []) {
      byId.set(m.userId, { userId: m.userId, displayName: m.displayName, studentId: m.studentId, detail: departmentLabel(m.division), registered: false, checkedInAt: null, by: null });
    }
    for (const a of attendees.data ?? []) {
      byId.set(a.userId, { userId: a.userId, displayName: a.displayName, studentId: a.studentId, detail: a.faculty, registered: true, checkedInAt: a.checkedInAt, by: a.checkedInByName });
    }
    return [...byId.values()].sort((a, b) => a.displayName.localeCompare(b.displayName, 'th'));
  }, [members.data, attendees.data]);

  const needle = q.trim().toLowerCase();
  const filtered = rows.filter((r) => {
    if (needle) return r.displayName.toLowerCase().includes(needle) || (r.studentId ?? '').includes(needle);
    if (tab === 'registered') return r.registered;
    if (tab === 'checked') return Boolean(r.checkedInAt);
    return true;
  });
  const checked = rows.filter((r) => r.checkedInAt).length;
  const registered = rows.filter((r) => r.registered).length;

  const checkIn = async (userId: string) => {
    try {
      attendees.setData(await post<Attendee[]>(`/events/${eventId}/checkin`, { userId }));
      setFresh(userId);
      setQ('');
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };
  const undo = async (userId: string) => {
    try {
      attendees.setData(await del<Attendee[]>(`/events/${eventId}/checkin/${userId}`));
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const loading = (events.loading && !events.data) || (attendees.loading && !attendees.data);
  const err = events.error || attendees.error;

  return (
    <>
      <PageHeader
        title={event?.title ?? 'เช็คชื่อ'}
        description={
          event && (
            <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-0.5">
              <span className="inline-flex items-center gap-1">
                <CalendarDays className="size-4" aria-hidden />
                {dateTH(event.startsAt)} {timeTH(event.startsAt)} น.
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-4" aria-hidden />
                {event.location}
              </span>
            </span>
          )
        }
        actions={
          <Button variant="secondary" icon={<ArrowLeft />} onClick={() => navigate('/events')}>
            กลับ
          </Button>
        }
      >
        <div className="flex items-center gap-4 rounded-[24px] bg-ink px-5 py-4 text-white">
          <div className="min-w-0 flex-1" aria-live="polite">
            <div className="num text-[44px] leading-none font-bold">
              {checked}
              <span className="ml-2 text-[18px] font-semibold">คนมาแล้ว</span>
            </div>
            <div className="num mt-1.5 text-[15.5px] text-white/75">จาก {registered} คนที่ลงทะเบียน</div>
          </div>
        </div>
      </PageHeader>
      <PageBody className="max-w-[860px]">
        {loading ? (
          <Spinner />
        ) : err ? (
          <ErrorNote message={err} onRetry={() => { void events.reload(); void attendees.reload(); }} />
        ) : !event ? (
          <EmptyState title="ไม่พบกิจกรรมนี้" action={<Link to="/events" className="text-[16px] font-semibold text-brand-ink underline">กลับไปหน้ากิจกรรม</Link>} />
        ) : (
          <>
            <label className="card sticky top-2 z-10 flex items-center gap-3 px-4 py-1 shadow-[var(--shadow-lift)]">
              <Search className="size-5 shrink-0 text-ink-3" aria-hidden />
              <span className="sr-only">ค้นหาชื่อหรือรหัสนักศึกษา</span>
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="พิมพ์ชื่อหรือรหัสนักศึกษา"
                className="h-13 w-full bg-transparent text-[18px] font-medium text-ink outline-none placeholder:font-normal placeholder:text-ink-3"
                autoComplete="off"
              />
            </label>
            {!needle && (
              <div className="mt-5">
                <TabRow
                  value={tab}
                  onChange={setTab}
                  tabs={[
                    { value: 'registered', label: 'ลงทะเบียนแล้ว', count: registered },
                    { value: 'checked', label: 'มาแล้ว', count: checked },
                    { value: 'everyone', label: 'สมาชิกทุกคน', count: rows.length },
                  ]}
                />
              </div>
            )}
            {filtered.length === 0 ? (
              <div className={needle ? 'mt-4' : ''}>
                <EmptyState title={needle ? 'ไม่พบชื่อนี้' : tab === 'registered' ? 'ยังไม่มีคนลงทะเบียน' : 'ยังไม่มีใครเช็คชื่อ'} body={needle ? 'ตรวจตัวสะกด หรือให้สมาชิกสมัครเข้าระบบก่อน' : 'ค้นหาชื่อด้านบนเพื่อเช็คชื่อคนที่มาโดยไม่ได้ลงทะเบียน'} />
              </div>
            ) : (
              <ul className={cx('card overflow-hidden', needle ? 'mt-4' : 'mt-4')}>
                {filtered.map((r) => (
                  <li key={r.userId} className="list-row flex min-h-[76px] items-center gap-3 px-5 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[17px] font-semibold">{r.displayName}</div>
                      <div className="num truncate text-[14px] text-ink-3">
                        {[r.studentId, r.detail, r.registered ? 'ลงทะเบียนแล้ว' : 'ไม่ได้ลงทะเบียน'].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    {r.checkedInAt ? (
                      <div className="flex items-center gap-1">
                        <Status kind="attended" word={`มา ${timeTH(r.checkedInAt)}`} by={r.by} size="sm" fresh={fresh === r.userId} />
                        <IconButton label={`ยกเลิกการเช็คชื่อ ${r.displayName}`} onClick={() => undo(r.userId)} className="text-ink-3">
                          <Undo2 />
                        </IconButton>
                      </div>
                    ) : (
                      <ActionButton kind="attended" label="มาแล้ว" onPress={() => checkIn(r.userId)} className="px-5" />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </PageBody>
    </>
  );
}
