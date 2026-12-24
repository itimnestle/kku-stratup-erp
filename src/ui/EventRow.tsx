import { Check, MapPin } from 'lucide-react';
import type { ReactNode } from 'react';
import { dayParts, timeTH } from '../lib/format';
import type { EventItem } from '../shared/erp';
import { cx } from './primitives';

/** What an event row shows on its right edge: attendance, registration, or seats taken. */
export function EventState({ event }: { event: EventItem }) {
  if (event.myCheckedInAt) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-go-soft px-2.5 py-0.5 text-[14px] font-semibold text-go">
        <Check className="size-4 stroke-[2.75]" aria-hidden />
        เข้าร่วมแล้ว
      </span>
    );
  }
  if (event.myRegisteredAt) {
    return (
      <span className="inline-flex items-center gap-1 text-[15px] font-semibold text-go">
        <Check className="size-[18px] stroke-[2.75]" aria-hidden />
        ลงแล้ว
      </span>
    );
  }
  return (
    <span className="num text-[15px] font-medium text-ink-2">
      {event.registeredCount}
      {event.capacity ? `/${event.capacity}` : ' คน'}
    </span>
  );
}

/** Departures-board row: the date small, the time big, then what and where. */
export function EventRow({ event, aside, className }: { event: EventItem; aside?: ReactNode; className?: string }) {
  const d = dayParts(event.startsAt);
  return (
    <div className={cx('flex items-center gap-4', className)}>
      <div className="w-[76px] shrink-0">
        <div className="text-[14px] leading-tight text-ink-3">
          {d.weekday} {d.day} {d.month}
        </div>
        <div className="num text-[25px] leading-tight font-bold">{timeTH(event.startsAt)}</div>
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[17px] leading-snug font-semibold">{event.title}</div>
        <div className="mt-0.5 flex items-center gap-1.5 text-[14.5px] text-ink-3">
          <MapPin className="size-4 shrink-0" aria-hidden />
          <span className="truncate">{event.location}</span>
        </div>
      </div>
      <div className="shrink-0">{aside ?? <EventState event={event} />}</div>
    </div>
  );
}
