import { money, moneyShort } from '../lib/format';
import { cx } from './primitives';

/**
 * Budget as a capacity with a hard ceiling: spent (solid), pending requests (hatched),
 * remaining (empty track). Going over the ceiling is a visible state, never hidden.
 */
export function CapacityBar({
  name,
  cap,
  spent,
  pending,
  compact,
}: {
  name: string;
  cap: number;
  spent: number;
  pending: number;
  compact?: boolean;
}) {
  const used = spent + pending;
  const over = used > cap;
  const scale = Math.max(cap, used) || 1;
  const pct = (v: number) => `${Math.min(100, (v / scale) * 100)}%`;
  const remaining = cap - used;

  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-3">
        <span className={cx('truncate font-semibold text-ink', compact ? 'text-[15px]' : 'text-[16px]')}>{name}</span>
        <span className={cx('num shrink-0 text-[14px]', over ? 'font-bold text-brand-ink' : 'text-ink-3')}>
          {over ? `เกินงบ ${money(-remaining)}` : `เหลือ ${money(remaining)}`}
        </span>
      </div>
      <div
        className="relative mt-2 h-2.5 overflow-hidden rounded-full bg-ground-2"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={cap}
        aria-valuenow={used}
        aria-label={`${name}: ใช้ ${money(spent)} รออนุมัติ ${money(pending)} จากงบ ${money(cap)}`}
      >
        <div className="absolute inset-y-0 left-0 bg-ink" style={{ width: pct(spent) }} />
        <div
          className="hatch absolute inset-y-0 text-ink/40"
          style={{ left: pct(spent), width: pct(pending) }}
        />
        {over && (
          <>
            <div
              className="absolute inset-y-0 right-0 bg-brand"
              style={{ width: `${((used - cap) / scale) * 100}%` }}
            />
            <div className="absolute inset-y-0 w-[2px] bg-paper" style={{ left: pct(cap) }} />
          </>
        )}
      </div>
      {!compact && (
        <div className="num mt-1.5 flex justify-between text-[13.5px] text-ink-3">
          <span>
            ใช้ {moneyShort(spent)}
            {pending > 0 && ` · รอ ${moneyShort(pending)}`}
          </span>
          <span>งบ {moneyShort(cap)}</span>
        </div>
      )}
    </div>
  );
}
