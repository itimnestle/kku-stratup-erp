import { addDays, LABEL, lastDayOf } from '../../../shared/p1';
import type { Appointment, Position } from './orgTypes';

export const LIVE = new Set(['PLANNED', 'ACTIVE']);

export function apptName(a: Pick<Appointment, 'firstNameTh' | 'lastNameTh' | 'nickname'>): string {
  if (!a.firstNameTh) return 'สมาชิก (ไม่แสดงชื่อ)';
  const base = `${a.firstNameTh} ${a.lastNameTh ?? ''}`.trim();
  return a.nickname ? `${base} (${a.nickname})` : base;
}

export function clampDate(d: string, min: string, max: string): string {
  if (d < min) return min;
  if (d > max) return max;
  return d;
}

/** Appointments under `id` in the reporting tree (to keep cycles out of the picker). */
export function descendantsOf(id: string, list: Appointment[]): Set<string> {
  const out = new Set<string>();
  const walk = (sup: string) => {
    for (const a of list) {
      if (a.reportsToAppointmentId === sup && !out.has(a.id)) {
        out.add(a.id);
        walk(a.id);
      }
    }
  };
  walk(id);
  return out;
}

/** Supervisors a seat may report to: live, not an advisor, not the same person, no cycles. */
export function supervisorOptions(list: Appointment[], opts: { memberId?: string | null; self?: Appointment | null }) {
  const banned = opts.self ? descendantsOf(opts.self.id, list) : new Set<string>();
  if (opts.self) banned.add(opts.self.id);
  return list
    .filter((a) => LIVE.has(a.status) && a.tier !== 'ADVISOR' && !banned.has(a.id) && (!opts.memberId || a.memberId !== opts.memberId))
    .map((a) => ({
      value: a.id,
      label: `${a.positionTh} — ${apptName(a)}${a.status === 'PLANNED' ? ' (รออนุมัติ)' : ''}`,
      group: a.departmentTh ?? LABEL.tier[a.tier],
    }))
    .sort((x, y) => x.group.localeCompare(y.group, 'th'));
}

/** Default line: deputies and members → their department head; heads and executives → the president. */
export function suggestSupervisor(position: Position | undefined, list: Appointment[], memberId?: string | null): string {
  if (!position || position.tier === 'ADVISOR' || position.code === 'EXE_PRESIDENT') return '';
  const live = list.filter((a) => a.status === 'ACTIVE' && a.memberId !== memberId);
  if (position.tier === 'HEAD' || position.tier === 'EXECUTIVE') return live.find((a) => a.positionCode === 'EXE_PRESIDENT')?.id ?? '';
  return live.find((a) => a.tier === 'HEAD' && a.departmentCode === position.departmentCode)?.id ?? '';
}

/** Position options grouped: advisors, executive committee, then each department. */
export function positionOptions(positions: Position[], exclude?: string) {
  return positions
    .filter((p) => p.isActive && p.id !== exclude)
    .map((p) => ({
      value: p.id,
      label: `${p.nameTh}${p.maxConcurrentHolders ? ` · รับ ${p.maxConcurrentHolders} คน` : ''}`,
      group: p.departmentTh ?? LABEL.tier[p.tier],
    }));
}

/** Seats taken in a period by non-cancelled appointments (mirrors the server's capacity check). */
export function seatsTaken(list: Appointment[], positionId: string, startsOn: string, endsOn: string, except?: string): number {
  return list.filter(
    (a) => a.positionId === positionId && a.status !== 'CANCELLED' && a.id !== except && a.startsOn < endsOn && startsOn < a.endsOn
  ).length;
}

export function defaultStart(today: string, termStart: string, termEndExcl: string): string {
  return clampDate(today, termStart, lastDayOf(termEndExcl));
}

export { addDays, lastDayOf };
