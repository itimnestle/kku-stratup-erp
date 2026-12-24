import { Bell, BellRing } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useRouter } from '../../lib/router';
import { cx } from '../../ui/primitives';
import { useNotifications } from './NotificationsProvider';

/** Unread count as a red badge; rings for a few seconds when something new arrives. */
export function UnreadBadge({ n, className, pulse }: { n: number; className?: string; pulse?: boolean }) {
  if (n <= 0) return null;
  return (
    <span
      aria-hidden
      className={cx(
        'num inline-grid h-[22px] min-w-[22px] place-items-center rounded-full bg-brand px-1.5 text-[12.5px] leading-none font-bold text-white ring-2 ring-paper',
        pulse && 'animate-badge',
        className
      )}
    >
      {n > 99 ? '99+' : n}
    </span>
  );
}

function useRecentArrival(): boolean {
  const { lastArrival } = useNotifications();
  const [ringing, setRinging] = useState(false);
  useEffect(() => {
    if (!lastArrival) return;
    setRinging(true);
    const t = window.setTimeout(() => setRinging(false), 4500);
    return () => window.clearTimeout(t);
  }, [lastArrival]);
  return ringing;
}

/** Header bell (phones): the most visible spot on a small screen. */
export function NotificationBell({ className }: { className?: string }) {
  const { unread } = useNotifications();
  const { path } = useRouter();
  const ringing = useRecentArrival();
  const on = path === '/notifications';
  const Icon = ringing ? BellRing : Bell;
  return (
    <Link
      to="/notifications"
      aria-label={unread > 0 ? `การแจ้งเตือน ยังไม่อ่าน ${unread} รายการ` : 'การแจ้งเตือน'}
      aria-current={on ? 'page' : undefined}
      data-testid="notification-bell"
      className={cx(
        'relative grid size-11 place-items-center rounded-full transition-colors',
        unread > 0 ? 'bg-brand-soft text-brand-ink' : 'bg-paper text-ink-2 shadow-[inset_0_0_0_1.5px_var(--color-rule)]',
        on && 'bg-ink text-white shadow-none',
        className
      )}
    >
      <Icon className={cx('size-[22px]', ringing && 'animate-bell')} strokeWidth={2.2} aria-hidden />
      <UnreadBadge n={unread} pulse={ringing} className="absolute -top-1 -right-1" />
    </Link>
  );
}

/** Count shown next to the nav item (rail and phone menu). */
export function NavUnread({ className }: { className?: string }) {
  const { unread } = useNotifications();
  const ringing = useRecentArrival();
  return <UnreadBadge n={unread} pulse={ringing} className={className} />;
}
