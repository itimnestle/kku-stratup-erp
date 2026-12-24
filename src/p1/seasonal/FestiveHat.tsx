import type { ReactNode } from 'react';
import { cx } from '../../ui/primitives';
import { FESTIVE } from './season';

/**
 * Puts the Santa hat from the festive K mark on an avatar during the Christmas → New Year
 * window. Outside it, renders the avatar untouched. Decorative only: hidden from assistive tech,
 * never takes pointer events, and hidden in print.
 */
export function FestiveHat({ children, className }: { children: ReactNode; className?: string }) {
  if (!FESTIVE) return <>{children}</>;
  return (
    <span className={cx('relative inline-grid shrink-0', className)}>
      {children}
      <img
        src="/brand/santa-hat.webp"
        alt=""
        aria-hidden
        draggable={false}
        className="pointer-events-none absolute -top-[27%] -left-[7%] w-[90%] max-w-none -rotate-[12deg] drop-shadow-[0_1px_1px_rgb(28_29_33/0.22)] select-none print:hidden"
      />
    </span>
  );
}
