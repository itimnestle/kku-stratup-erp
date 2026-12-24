import {
  Bell,
  BellRing,
  CalendarDays,
  KeyRound,
  Megaphone,
  ShieldCheck,
  ShieldOff,
  Sparkles,
  UserCheck,
  UserMinus,
  UserPlus,
  UserPen,
  type LucideIcon,
} from 'lucide-react';

export interface NotificationItem {
  id: string;
  kind: string;
  priority: 'NORMAL' | 'HIGH';
  title: string;
  body: string | null;
  link: string | null;
  entityType?: string | null;
  entityId?: string | null;
  broadcastId?: string | null;
  createdAt: string;
  readAt?: string | null;
}

/** What the server pushes over the live stream and Web Push (plus the new unread count). */
export interface LiveNotification extends NotificationItem {
  unread: number;
}

const KIND_ICON: Record<string, LucideIcon> = {
  'appointment.create': UserPlus,
  'appointment.activate': UserCheck,
  'appointment.transfer': UserPen,
  'appointment.end': UserMinus,
  'appointment.cancel': UserMinus,
  'department.member_joined': UserPlus,
  'role.grant': ShieldCheck,
  'role.revoke': ShieldOff,
  'account.active': KeyRound,
  'account.link': KeyRound,
  'account.pending': KeyRound,
  'invitation.accept': UserCheck,
  'member.update': UserPen,
  'member.status': UserPen,
  'member.skill.verify': Sparkles,
  'term.activate': CalendarDays,
  broadcast: Megaphone,
  'system.test': BellRing,
};

export function kindIcon(kind: string): LucideIcon {
  return KIND_ICON[kind] ?? Bell;
}

export const KIND_GROUP_LABEL: Record<string, string> = {
  broadcast: 'ประกาศ',
  'system.test': 'ทดสอบ',
};

/** "เมื่อสักครู่", "5 นาทีที่แล้ว", "เมื่อวาน 14:05", "3 ม.ค. 2569 09:00". */
export function relativeThai(iso: string, now = Date.now()): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  const diff = Math.max(0, now - t);
  const min = Math.floor(diff / 60_000);
  if (min < 1) return 'เมื่อสักครู่';
  if (min < 60) return `${min} นาทีที่แล้ว`;
  const hours = Math.floor(min / 60);
  const d = new Date(t);
  const time = d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' });
  if (hours < 12) return `${hours} ชั่วโมงที่แล้ว`;
  if (dayKey(iso) === dayKey(new Date(now).toISOString())) return `วันนี้ ${time}`;
  if (dayKey(iso) === dayKey(new Date(now - 86_400_000).toISOString())) return `เมื่อวาน ${time}`;
  return `${d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Bangkok' })} ${time}`;
}

/** Calendar day in Bangkok time, for grouping. */
export function dayKey(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date(iso));
}

export function dayHeading(key: string, now = Date.now()): string {
  const today = dayKey(new Date(now).toISOString());
  const yesterday = dayKey(new Date(now - 86_400_000).toISOString());
  if (key === today) return 'วันนี้';
  if (key === yesterday) return 'เมื่อวาน';
  return new Date(`${key}T00:00:00+07:00`).toLocaleDateString('th-TH', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Bangkok',
  });
}

/** Internal links only; anything else opens the inbox. */
export function safeLink(link: string | null | undefined): string {
  return link && link.startsWith('/') && !link.startsWith('//') ? link : '/notifications';
}
