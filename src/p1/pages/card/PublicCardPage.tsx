import { ChevronRight, CircleAlert, Copy, Globe, SearchX, ShieldX } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { initials } from '../../../lib/format';
import { contactHref, LABEL, type ContactKind, type MemberType } from '../../../shared/p1';
import { useToast } from '../../../ui/Sheet';
import { cx, Spinner } from '../../../ui/primitives';
import { Barcode, type BadgeKind } from '../directory/Badge';
import { CONTACT_ICON } from '../directory/contactMeta';
import { BRAND_MARK } from '../../seasonal/season';

/**
 * /c/<token> — what anyone sees after scanning a member's card QR. No sign-in.
 * Shows only the public subset the server returns (022): name, position, member code, validity.
 */

interface PublicCard {
  state: 'ACTIVE' | 'ALUMNI' | 'VOID';
  checkedAt: string;
  issuedAt?: string;
  memberCode?: string;
  honorific?: string | null;
  firstNameTh?: string;
  lastNameTh?: string;
  firstNameEn?: string | null;
  lastNameEn?: string | null;
  nickname?: string | null;
  memberType?: MemberType;
  hasPhoto?: boolean;
  term?: { nameTh: string; nameEn: string; endsOn: string } | null;
  position?: { nameTh: string; nameEn: string | null; tier: string; departmentTh: string | null } | null;
  /** 025: seat already decided for the upcoming term (e.g. president-elect). */
  nextPosition?: { nameTh: string; nameEn: string | null; tier: string; departmentTh: string | null; termTh: string; termEn: string } | null;
  contacts?: { kind: ContactKind; value: string }[];
}

type Load = { kind: 'loading' } | { kind: 'ok'; card: PublicCard } | { kind: 'missing' } | { kind: 'error'; message: string };

export function PublicCardPage({ token }: { token: string }) {
  const [load, setLoad] = useState<Load>({ kind: 'loading' });

  useEffect(() => {
    let alive = true;
    // Plain fetch, never the signed-in token: a scanner's stale session must not turn a public page into a 401.
    fetch(`/api/v1/public/cards/${encodeURIComponent(token)}`, { cache: 'no-store' })
      .then(async (res) => {
        if (!alive) return;
        if (res.status === 404) return setLoad({ kind: 'missing' });
        if (res.status === 429) return setLoad({ kind: 'error', message: 'มีการสแกนบ่อยเกินไป รอสักครู่แล้วลองใหม่' });
        if (!res.ok) return setLoad({ kind: 'error', message: 'ตรวจสอบบัตรไม่สำเร็จ ลองใหม่อีกครั้ง' });
        const body = (await res.json()) as { data: PublicCard };
        setLoad({ kind: 'ok', card: body.data });
      })
      .catch(() => alive && setLoad({ kind: 'error', message: 'เชื่อมต่อไม่ได้ ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่' }));
    return () => {
      alive = false;
    };
  }, [token]);

  useEffect(() => {
    document.title = 'ตรวจสอบบัตรสมาชิก · KKU STARTUP';
  }, []);

  return (
    <main className="min-h-dvh bg-ground px-4 pt-[max(20px,env(safe-area-inset-top))] pb-[max(28px,env(safe-area-inset-bottom))]">
      <div className="mx-auto flex w-full max-w-[440px] flex-col gap-4">
        <header className="flex items-center gap-2.5 px-1">
          <img src={BRAND_MARK} alt="" className="size-8" />
          <p className="text-[15px] leading-tight">
            <span className="block font-bold tracking-[0.02em]">KKU STARTUP</span>
            <span className="block text-[13px] text-ink-3">ตรวจสอบบัตรสมาชิก</span>
          </p>
        </header>

        {load.kind === 'loading' && (
          <div className="grid min-h-[60dvh] place-items-center">
            <Spinner label="กำลังตรวจสอบบัตร" />
          </div>
        )}
        {load.kind === 'missing' && (
          <Notice
            tone="brand"
            icon={<SearchX />}
            title="ไม่พบบัตรนี้"
            body="QR นี้ไม่มีในระบบ หรือเจ้าของบัตรออก QR ใหม่แล้ว ขอให้เจ้าของเปิดบัตรล่าสุดจากแอปให้สแกนอีกครั้ง"
          />
        )}
        {load.kind === 'error' && <Notice tone="neutral" icon={<CircleAlert />} title="ยังตรวจสอบไม่ได้" body={load.message} />}
        {load.kind === 'ok' && load.card.state === 'VOID' && (
          <Notice
            tone="brand"
            icon={<ShieldX />}
            title="บัตรนี้ไม่มีผลแล้ว"
            body="เจ้าของบัตรไม่ได้เป็นสมาชิกของชมรมในขณะนี้ บัตรนี้จึงใช้ยืนยันสถานะไม่ได้"
          />
        )}
        {load.kind === 'ok' && load.card.state !== 'VOID' && <VerifiedCard token={token} card={load.card} />}
      </div>
    </main>
  );
}

export function Notice({ tone, icon, title, body }: { tone: 'brand' | 'neutral'; icon: ReactNode; title: string; body: string }) {
  return (
    <section role="status" className="animate-rise rounded-[24px] bg-paper px-6 py-9 text-center shadow-[0_1px_2px_rgb(28_29_33/0.06)]">
      <span
        aria-hidden
        className={cx(
          'mx-auto grid size-16 place-items-center rounded-full [&_svg]:size-8 [&_svg]:stroke-[2]',
          tone === 'brand' ? 'bg-brand-soft text-brand-ink' : 'bg-ground text-ink-2'
        )}
      >
        {icon}
      </span>
      <h1 className="mt-4 text-[22px] font-bold">{title}</h1>
      <p className="mx-auto mt-2 max-w-[34ch] text-[15.5px] leading-relaxed text-ink-2">{body}</p>
    </section>
  );
}

const KIND_TAG: Record<BadgeKind, string> = { member: 'MEMBER', advisor: 'ADVISOR', alumni: 'ALUMNI' };

function VerifiedCard({ token, card: c }: { token: string; card: PublicCard }) {
  const [photoOk, setPhotoOk] = useState(Boolean(c.hasPhoto));
  const [photoLoaded, setPhotoLoaded] = useState(false);
  const alumni = c.state === 'ALUMNI';
  const advisor = c.memberType === 'FACULTY_ADVISOR' || c.memberType === 'ALUMNI_ADVISOR';
  const kind: BadgeKind = alumni ? 'alumni' : advisor ? 'advisor' : 'member';
  const name = `${c.honorific ? c.honorific + ' ' : ''}${c.firstNameTh} ${c.lastNameTh}`;
  const groupOf = (x: { departmentTh: string | null; tier: string }) =>
    x.departmentTh ?? (x.tier === 'EXECUTIVE' ? 'คณะกรรมการบริหาร' : x.tier === 'ADVISOR' ? 'คณะที่ปรึกษา' : null);
  const np = c.nextPosition;
  // "President" → "President-Elect"; multi-word titles read better as "Incoming Head of …".
  const electEn = np?.nameEn ? (np.nameEn.includes(' ') ? `Incoming ${np.nameEn}` : `${np.nameEn}-Elect`) : null;
  const electTh = np ? `ว่าที่${np.nameTh}` : null;
  // The box shows the current seat; with none, the seat decided for next term.
  const p = c.position
    ? { th: c.position.nameTh, en: c.position.nameEn, group: groupOf(c.position) }
    : np && !alumni
      ? { th: electTh!, en: electEn, group: np.termTh }
      : null;
  const group = p?.group ?? null;
  const titleEn = p?.en && p.en !== p.th ? p.en : null;

  return (
    <>
      <article
        aria-label={`บัตรสมาชิกของ ${name}`}
        className="animate-rise @container relative isolate flex w-full flex-col overflow-hidden rounded-[28px] bg-[linear-gradient(180deg,#fdf7f3_0%,#fdf8f5_100%)] shadow-[0_1px_2px_rgb(28_29_33/0.06),0_24px_48px_-24px_rgb(120_40_20/0.35)]"
      >

        <header className="flex items-center justify-center gap-3 px-5 pt-6 min-[380px]:gap-4">
          <span className="flex min-w-0 items-center gap-2">
            <img src={BRAND_MARK} alt="" className="size-10 shrink-0 min-[380px]:size-11" />
            <span className="min-w-0 text-left leading-tight">
              <span className="block text-[15px] font-bold tracking-[0.01em] whitespace-nowrap text-brand min-[380px]:text-[17px]">KKU STARTUP</span>
              <span className="block text-[12.5px] whitespace-nowrap text-ink-2 min-[380px]:text-[13.5px]">บัตรสมาชิกชมรม</span>
            </span>
          </span>
          <span aria-hidden className="h-9 w-px shrink-0 bg-brand/35" />
          <img src="/brand/kku-university.webp" alt="มหาวิทยาลัยขอนแก่น" className="h-9 w-auto shrink-0 min-[380px]:h-10" />
        </header>

        <div className="relative flex flex-col items-center px-5 pt-5 text-center min-[380px]:px-6">
          {/* Ribbon cut from the card artwork; sized in card widths (cqw) and hung from the photo's top edge. */}
          <img
            src="/brand/card-ribbon-left.webp"
            alt=""
            aria-hidden
            className="pointer-events-none absolute top-[calc(28px+6.6cqw)] left-0 -z-10 w-[32cqw]"
          />
          <img
            src="/brand/card-ribbon-right.webp"
            alt=""
            aria-hidden
            className="pointer-events-none absolute top-[calc(28px+10.25cqw)] right-0 -z-10 w-[31.5cqw]"
          />
          {/* Initials sit underneath so the frame is never blank while a cold photo request loads. */}
          <div className="relative mt-2 aspect-square w-[min(100%-72px,256px)] rounded-[34px] bg-white p-[6px] shadow-[0_18px_36px_-18px_rgb(120_40_20/0.45)]">
            {/* Clipped onto the photo's top edge, centred. */}
            <span className="absolute -top-3 left-1/2 z-10 -translate-x-1/2 rounded-full bg-[linear-gradient(180deg,#cf4526,#a52d14)] px-3.5 py-1.5 text-[11.5px] leading-none font-bold tracking-[0.1em] whitespace-nowrap text-white shadow-[0_4px_10px_-4px_rgb(154_42_18/0.6)]">
              {KIND_TAG[kind]}
            </span>
            <span
              aria-hidden
              className="grid size-full place-items-center rounded-[28px] bg-[linear-gradient(160deg,#d9573a,#9a2a12)] text-[clamp(56px,18vw,80px)] font-semibold text-white"
            >
              {initials(c.firstNameTh ?? '')}
            </span>
            {photoOk && (
              <img
                src={`/api/v1/public/cards/${encodeURIComponent(token)}/photo`}
                alt={`รูปของ ${name}`}
                onLoad={() => setPhotoLoaded(true)}
                onError={() => setPhotoOk(false)}
                className={cx(
                  'absolute inset-[6px] size-[calc(100%-12px)] rounded-[28px] bg-ground object-cover transition-opacity duration-300 motion-reduce:transition-none',
                  photoLoaded ? 'opacity-100' : 'opacity-0'
                )}
              />
            )}
          </div>

          <h1 className="mt-5 text-[clamp(28px,8.6vw,35px)] leading-tight font-bold break-words text-ink">{name}</h1>
          {c.nickname && (
            <p className="mt-1.5 text-[18px] text-ink-2">
              ชื่อเล่น <span className="ml-1 text-[25px] font-bold text-brand">{c.nickname}</span>
            </p>
          )}

          <div className={cx('relative w-full rounded-[22px] bg-[#f8e7e0] px-4 pb-4', titleEn ? 'mt-9' : 'mt-6 pt-4')}>
            {titleEn && (
              // Slanted ribbon tab straddling the box's top edge. In flow (not absolute) so a title too
              // long for one line wraps and pushes the Thai title down instead of being cut off.
              <p
                className="relative mx-auto -mt-[17px] mb-2.5 w-fit max-w-[calc(100%+8px)] bg-[linear-gradient(100deg,#b8321a,#d24a2a)] px-6 py-[9px] leading-[1.25] font-bold tracking-[0.12em] text-balance text-white uppercase [clip-path:polygon(14px_0,100%_0,calc(100%-14px)_100%,0_100%)]"
                // Shrinks with the card (cqw) and the title's length so it stays on one line where it can.
                style={{ fontSize: `clamp(10px, calc((100cqw - 116px) / ${(titleEn.length * 0.88).toFixed(2)}), 14px)` }}
              >
                {titleEn}
              </p>
            )}
            {p ? (
              <>
                <p className="text-[25px] leading-snug font-bold break-words text-ink min-[380px]:text-[28px]">{p.th}</p>
                {group && (
                  <p className="mt-1 flex items-center justify-center gap-2.5 text-[17.5px] text-ink-2 min-[380px]:gap-3">
                    <span aria-hidden className="h-px max-w-12 min-w-3 flex-1 bg-brand/45" />
                    <span className="min-w-0 break-words">{group}</span>
                    <span aria-hidden className="h-px max-w-12 min-w-3 flex-1 bg-brand/45" />
                  </p>
                )}
              </>
            ) : alumni ? (
              <p className="text-[19px] font-bold">ศิษย์เก่าชมรม</p>
            ) : (
              <p className="text-[15px] text-ink-2">สมาชิกชมรม · ไม่มีตำแหน่งในวาระนี้</p>
            )}
          </div>
          {c.position && np && (
            <p className="mt-3 inline-flex items-center gap-2 rounded-full border border-brand/30 bg-white/70 px-3.5 py-1.5 text-[14.5px] text-ink-2">
              <span className="font-bold text-brand">{electTh}</span>
              <span aria-hidden className="text-brand/40">·</span>
              <span>{np.termTh}</span>
            </p>
          )}
        </div>

        <div className="mx-5 mt-5 h-px bg-brand/30 min-[380px]:mx-6" />
        <div className="flex items-center gap-4 px-5 pt-3.5 min-[380px]:px-6">
          <div className="min-w-0 text-left">
            <p className="text-[12.5px] font-medium text-ink-3">รหัสสมาชิก</p>
            <p className="docno text-[18px] font-bold whitespace-nowrap text-ink min-[380px]:text-[19px]">{c.memberCode}</p>
            <p className="text-[12.5px] text-ink-3">{alumni ? 'ศิษย์เก่า' : c.memberType ? LABEL.memberType[c.memberType] : ''}</p>
          </div>
          <span aria-hidden className="h-14 w-px shrink-0 bg-brand/30" />
          <Barcode value={c.memberCode ?? ''} className="h-12 min-w-0 flex-1 text-ink" />
        </div>

        <img
          src="/brand/card-ribbon-campus.webp"
          alt=""
          aria-hidden
          width={880}
          height={194}
          className="mt-1 block aspect-[880/194] w-full [mask-image:linear-gradient(180deg,transparent_0%,#000_22%)]"
        />
      </article>
      <Contacts contacts={c.contacts ?? []} />
    </>
  );
}

/** Channels the member shows to the club. Links open the app; handles without a link (LINE ID, Discord) copy. */
function Contacts({ contacts }: { contacts: { kind: ContactKind; value: string }[] }) {
  const toast = useToast();
  if (!contacts.length) return null;
  const copy = (kind: ContactKind, value: string) =>
    void navigator.clipboard
      ?.writeText(value)
      .then(() => toast(`คัดลอก ${LABEL.contactKind[kind]} แล้ว`))
      .catch(() => toast(value));
  return (
    <section aria-labelledby="card-contacts" className="animate-rise overflow-hidden rounded-[24px] bg-paper shadow-[0_1px_2px_rgb(28_29_33/0.06)]">
      <h2 id="card-contacts" className="px-5 pt-4 pb-1 text-[14px] font-semibold text-ink-3">
        ช่องทางติดต่อ
      </h2>
      <ul className="divide-y divide-rule-soft">
        {contacts.map((ct) => {
          const href = contactHref(ct.kind, ct.value);
          const Icon = CONTACT_ICON[ct.kind] ?? Globe;
          const face = (
            <>
              <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-ground text-ink [&_svg]:size-[21px] [&_svg]:stroke-[2]">
                <Icon />
              </span>
              <span className="min-w-0 flex-1 text-left">
                <span className="block text-[13px] text-ink-3">{LABEL.contactKind[ct.kind]}</span>
                <span className="block truncate text-[16px] font-semibold">{ct.value}</span>
              </span>
              <span aria-hidden className="shrink-0 text-ink-3 [&_svg]:size-5">{href ? <ChevronRight /> : <Copy />}</span>
            </>
          );
          const cls = 'flex min-h-[64px] w-full items-center gap-3 px-5 py-2.5 transition-colors hover:bg-ground active:bg-ground';
          return (
            <li key={`${ct.kind}-${ct.value}`}>
              {href ? (
                <a href={href} className={cls} {...(href.startsWith('https://') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                  {face}
                </a>
              ) : (
                <button type="button" aria-label={`คัดลอก ${LABEL.contactKind[ct.kind]} ${ct.value}`} onClick={() => copy(ct.kind, ct.value)} className={cls}>
                  {face}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
