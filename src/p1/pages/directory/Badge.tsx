import { useMemo } from 'react';
import { Link } from '../../../lib/router';
import { LABEL } from '../../../shared/p1';
import { cx } from '../../../ui/primitives';
import { MemberAvatar } from '../../ui';
import { cardName, isAdvisorType, isAlumni, type DirectoryCard } from './types';

/**
 * The directory's visual unit: a club ID badge. Core-team badges carry the brick-red band,
 * advisors the ink band and alumni the graphite band, so the groups separate at a glance.
 */

/** Decorative barcode drawn from the member code: same code, same bars. */
export function Barcode({ value, className }: { value: string; className?: string }) {
  const bars = useMemo(() => {
    const out: { x: number; w: number }[] = [];
    let x = 0;
    for (const ch of value) {
      const c = ch.charCodeAt(0);
      for (let i = 0; i < 3; i++) {
        const w = 1 + ((c >> (i * 2)) & 1) + ((c >> (i + 3)) & 1);
        out.push({ x, w });
        x += w + 1 + ((c >> i) & 1);
      }
    }
    return { out, width: x };
  }, [value]);
  return (
    <svg aria-hidden viewBox={`0 0 ${bars.width} 30`} preserveAspectRatio="none" className={className}>
      {bars.out.map((b, i) => (
        <rect key={i} x={b.x} y={0} width={b.w} height={30} fill="currentColor" />
      ))}
    </svg>
  );
}

export type BadgeKind = 'member' | 'advisor' | 'alumni';

function kindOf(c: DirectoryCard): BadgeKind {
  if (isAlumni(c)) return 'alumni';
  return isAdvisorType(c.memberType) ? 'advisor' : 'member';
}

const BAND: Record<BadgeKind, string> = {
  member: 'bg-brand',
  advisor: 'bg-ink',
  alumni: 'bg-ink-2',
};
const KIND_TAG: Record<BadgeKind, string> = {
  member: 'MEMBER',
  advisor: 'ADVISOR',
  alumni: 'ALUMNI',
};

/** Group line under the position: department, or the board / advisory group when there is none. */
function groupOf(c: DirectoryCard): { th: string; en: string } | null {
  const p = c.position;
  if (!p) return null;
  if (p.departmentTh) return { th: p.departmentTh, en: '' };
  if (p.tier === 'EXECUTIVE') return { th: 'คณะกรรมการบริหาร', en: 'Executive Board' };
  if (p.tier === 'ADVISOR') return { th: 'คณะที่ปรึกษา', en: 'Advisory Board' };
  return null;
}

export function Band({ kind, size }: { kind: BadgeKind; size: 'lg' | 'sm' }) {
  return (
    <div className={cx('relative shrink-0 text-white', BAND[kind], size === 'lg' ? 'px-5 pt-8 pb-[112px] sm:px-6' : 'h-[52px]')}>
      {/* Lanyard slot */}
      <span
        aria-hidden
        className={cx(
          'absolute left-1/2 -translate-x-1/2 rounded-full bg-black/25 shadow-[inset_0_1px_2px_rgb(0_0_0/0.35)]',
          size === 'lg' ? 'top-3 h-2.5 w-16' : 'top-2.5 h-2 w-11',
        )}
      />
      {size === 'lg' && (
        <div className="flex items-center gap-2.5">
          <span className="grid size-11 shrink-0 place-items-center rounded-[12px] bg-white">
            <img src="/brand/kku-startup-mark.webp" alt="" className="size-8" />
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block text-[15px] font-bold tracking-[0.02em] whitespace-nowrap min-[400px]:text-[17px]">KKU STARTUP</span>
            <span className="block text-[13px] text-white/80">บัตรสมาชิกชมรม</span>
          </span>
          <span className="ml-auto shrink-0 rounded-full bg-white/15 px-3 py-1 text-[12.5px] font-bold tracking-[0.08em]">{KIND_TAG[kind]}</span>
        </div>
      )}
    </div>
  );
}

/**
 * Full-size badge on the profile page. On a phone it fills the screen between the bars, like
 * holding up a real card; on wider screens it is a fixed, generous card.
 * The person's name is the page h1, so it is not repeated to screen readers.
 */
export function IdBadge({ card: c }: { card: DirectoryCard }) {
  const kind = kindOf(c);
  const en = [c.firstNameEn, c.lastNameEn].filter(Boolean).join(' ');
  const group = groupOf(c);
  return (
    <article
      aria-label="บัตรสมาชิก"
      className="animate-rise relative mx-auto flex w-full flex-col overflow-hidden rounded-[28px] bg-paper shadow-[0_1px_2px_rgb(28_29_33/0.06),0_24px_48px_-24px_rgb(28_29_33/0.35)] max-sm:min-h-[min(calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-176px),760px)] sm:max-w-[440px]"
    >
      <Band kind={kind} size="lg" />
      <div className="relative -mt-[104px] flex flex-1 flex-col items-center px-6 pb-5 text-center">
        <MemberAvatar
          id={c.id}
          name={c.firstNameTh}
          hasPhoto={c.hasPhoto}
          size="badge"
          square
          className="ring-[7px] ring-paper"
        />
        {/* On a tall phone card the name and role sit centred in the space left, not split apart. */}
        <div className="flex w-full flex-1 flex-col items-center justify-center">
          <p aria-hidden className="mt-4 text-[26px] leading-tight font-bold break-words">
            {cardName(c)}
          </p>
          {(c.nickname || en) && (
            <p className="mt-1 text-[15.5px] text-ink-3">{[c.nickname ? `ชื่อเล่น ${c.nickname}` : null, en || null].filter(Boolean).join(' · ')}</p>
          )}
          <div className="w-full pt-6">
            <div className="w-full rounded-[18px] bg-ground px-4 py-3.5">
              {c.position ? (
                <>
                  {c.position.nameEn && c.position.nameEn !== c.position.nameTh && (
                    <p className="text-[12px] font-bold tracking-[0.12em] text-brand-ink uppercase">{c.position.nameEn}</p>
                  )}
                  <p className="text-[19px] leading-snug font-bold break-words">{c.position.nameTh}</p>
                  {group && (
                    <p className="mt-1 text-[14.5px] break-words text-ink-2">
                      {group.th}
                      {group.en && <span className="whitespace-nowrap text-ink-3"> · {group.en}</span>}
                    </p>
                  )}
                </>
              ) : kind === 'alumni' ? (
                <>
                  <p className="text-[12px] font-bold tracking-[0.12em] text-ink-3 uppercase">Alumni</p>
                  <p className="text-[19px] leading-snug font-bold">ศิษย์เก่าชมรม</p>
                </>
              ) : (
                <p className="text-[15px] text-ink-3">ไม่มีตำแหน่งในวาระปัจจุบัน</p>
              )}
            </div>
          </div>
        </div>
      </div>
      <div className="mx-6 border-t-2 border-dashed border-rule-soft" />
      <div className="flex items-end justify-between gap-4 px-6 pt-4 pb-6">
        <div className="min-w-0">
          <p className="text-[12.5px] font-medium text-ink-3">รหัสสมาชิก</p>
          <p className="docno text-[18px] font-bold text-ink">{c.memberCode}</p>
          <p className="text-[12.5px] text-ink-3">{kind === 'alumni' ? 'ศิษย์เก่า' : LABEL.memberType[c.memberType]}</p>
        </div>
        <Barcode value={c.memberCode} className="h-11 w-[132px] shrink-0 text-ink" />
      </div>
    </article>
  );
}

/** Small badge for the directory grid. Keeps the `card` class: it is the tappable surface. */
export function MiniBadge({ card: c }: { card: DirectoryCard }) {
  const kind = kindOf(c);
  const group = groupOf(c);
  return (
    <Link to={`/directory/${c.id}`} className="card flex h-full flex-col overflow-hidden text-center transition-shadow hover:shadow-[var(--shadow-lift)]">
      <Band kind={kind} size="sm" />
      <div className="relative -mt-8 flex flex-1 flex-col items-center px-3 pb-3">
        <MemberAvatar id={c.id} name={c.firstNameTh} hasPhoto={c.hasPhoto} size="lg" square className="ring-4 ring-paper" />
        <p className="mt-2 line-clamp-2 text-[15.5px] leading-snug font-bold break-words">{cardName(c)}</p>
        {c.nickname && <p className="text-[13.5px] text-ink-3">{c.nickname}</p>}
        <div className="mt-2 flex w-full flex-1 flex-col justify-center rounded-[12px] bg-ground px-2 py-2">
          {c.position ? (
            <>
              <p className="line-clamp-2 text-[13.5px] leading-snug font-semibold break-words">{c.position.nameTh}</p>
              {group && <p className="mt-0.5 line-clamp-1 text-[12.5px] text-ink-3">{group.th}</p>}
            </>
          ) : kind === 'alumni' ? (
            <p className="text-[13.5px] font-semibold text-ink-2">ศิษย์เก่า</p>
          ) : (
            <p className="text-[13px] text-ink-3">ไม่มีตำแหน่งในวาระนี้</p>
          )}
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-dashed border-rule-soft px-3 py-2">
        <span className="docno truncate text-[12px] font-semibold">{c.memberCode}</span>
        <Barcode value={c.memberCode} className="h-4 w-12 shrink-0 text-ink-3" />
      </div>
    </Link>
  );
}
