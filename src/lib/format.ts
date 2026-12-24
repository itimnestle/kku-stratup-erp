const TZ = 'Asia/Bangkok';

const moneyFmt = new Intl.NumberFormat('th-TH', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const moneyShortFmt = new Intl.NumberFormat('th-TH', { maximumFractionDigits: 0 });

export function money(value: number): string {
  return moneyFmt.format(value);
}

export function moneyShort(value: number): string {
  return moneyShortFmt.format(value);
}

function toDate(value: string): Date {
  // YYYY-MM-DD is a calendar date: anchor it at noon Bangkok so it never shifts a day.
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00+07:00`) : new Date(value);
}

/** 24 ธ.ค. 2569 */
export function dateTH(value: string | null | undefined): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat('th-TH', {
    timeZone: TZ,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(toDate(value));
}

/** 24 ธ.ค. */
export function dateShort(value: string): string {
  return new Intl.DateTimeFormat('th-TH', { timeZone: TZ, day: 'numeric', month: 'short' }).format(
    toDate(value)
  );
}

/** 14:30 */
export function timeTH(value: string): string {
  return new Intl.DateTimeFormat('th-TH', {
    timeZone: TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(value));
}

export function dateTimeTH(value: string): string {
  return `${dateTH(value)} · ${timeTH(value)} น.`;
}

/** Parts for a calendar block: day number, short month, weekday. */
export function dayParts(value: string) {
  const d = toDate(value);
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('th-TH', { timeZone: TZ, ...o }).format(d);
  return { day: fmt({ day: 'numeric' }), month: fmt({ month: 'short' }), weekday: fmt({ weekday: 'short' }) };
}

/** Today as YYYY-MM-DD in Bangkok. */
export function todayISO(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);
}

/** Value for <input type="datetime-local"> from an ISO string, in Bangkok time. */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour') === '24' ? '00' : get('hour')}:${get('minute')}`;
}

/** datetime-local value (Bangkok wall time) → ISO. */
export function fromLocalInput(value: string): string {
  return value ? new Date(`${value}:00+07:00`).toISOString() : '';
}

export function daysUntil(dateISO: string): number {
  const today = toDate(todayISO()).getTime();
  return Math.round((toDate(dateISO).getTime() - today) / 86400000);
}

export function relativeDue(dateISO: string | null): { text: string; tone: 'late' | 'soon' | 'ok' } | null {
  if (!dateISO) return null;
  const n = daysUntil(dateISO);
  if (n < 0) return { text: `เลยกำหนด ${-n} วัน`, tone: 'late' };
  if (n === 0) return { text: 'ครบกำหนดวันนี้', tone: 'soon' };
  if (n === 1) return { text: 'พรุ่งนี้', tone: 'soon' };
  if (n <= 3) return { text: `อีก ${n} วัน`, tone: 'soon' };
  return { text: dateShort(dateISO), tone: 'ok' };
}

export function initials(name: string): string {
  const clean = name.trim();
  if (!clean) return '?';
  const parts = clean.split(/\s+/);
  const first = Array.from(parts[0])[0] ?? '';
  const second = parts[1] ? (Array.from(parts[1])[0] ?? '') : '';
  return (first + second).toUpperCase();
}

export function greeting(): string {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hour12: false }).format(new Date())
  );
  if (hour < 11) return 'อรุณสวัสดิ์';
  if (hour < 17) return 'สวัสดีตอนบ่าย';
  return 'สวัสดีตอนเย็น';
}
