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
        {/* A valid card carries its own masthead; every other state keeps the page header. */}
        {!(load.kind === 'ok' && load.card.state !== 'VOID') && (
          <header className="flex items-center gap-2.5 px-1">
            <img src={BRAND_MARK} alt="" className="size-8" />
            <p className="text-[15px] leading-tight">
              <span className="block font-bold tracking-[0.02em]">KKU STARTUP</span>
              <span className="block text-[13px] text-ink-3">ตรวจสอบบัตรสมาชิก</span>
            </p>
          </header>
        )}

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
  const p = c.position;
  const group = p ? (p.departmentTh ?? (p.tier === 'EXECUTIVE' ? 'คณะกรรมการบริหาร' : p.tier === 'ADVISOR' ? 'คณะที่ปรึกษา' : null)) : null;
  const titleEn = p?.nameEn && p.nameEn !== p.nameTh ? p.nameEn : null;

  return (
    <>
      <article
        aria-label={`บัตรสมาชิกของ ${name}`}
        className="animate-rise relative isolate flex w-full flex-col overflow-hidden rounded-[28px] bg-[linear-gradient(180deg,#f9f0ea_0%,#fbf5f1_100%)] shadow-[0_1px_2px_rgb(28_29_33/0.06),0_24px_48px_-24px_rgb(120_40_20/0.35)]"
      >
        <CardArches />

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
          {/* Initials sit underneath so the frame is never blank while a cold photo request loads. */}
          <div className="relative mt-2 aspect-square w-[min(100%-72px,256px)] rounded-[34px] bg-white p-[6px] shadow-[0_18px_36px_-18px_rgb(120_40_20/0.45)] min-[480px]:mt-0 min-[480px]:w-[228px]">
            {/* Phones: clipped onto the photo's top edge. Full-width card: beside the photo, as on the printed badge. */}
            <span className="absolute -top-3 left-1/2 z-10 -translate-x-1/2 rounded-full bg-[linear-gradient(180deg,#cf4526,#a52d14)] px-3.5 py-1.5 text-[11.5px] leading-none font-bold tracking-[0.1em] whitespace-nowrap text-white shadow-[0_4px_10px_-4px_rgb(154_42_18/0.6)] min-[480px]:top-4 min-[480px]:left-[calc(100%+12px)] min-[480px]:translate-x-0 min-[480px]:px-3 min-[480px]:py-[7px] min-[480px]:text-[11px]">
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

          <h1 className="mt-5 text-[27px] leading-tight font-bold break-words text-ink min-[380px]:text-[30px]">{name}</h1>
          {c.nickname && (
            <p className="mt-1 text-[16px] text-ink-2">
              ชื่อเล่น <span className="ml-1 text-[21px] font-bold text-brand">{c.nickname}</span>
            </p>
          )}

          <div className={cx('relative w-full rounded-[22px] bg-[#f6e4dc]/80 px-4 pb-4', titleEn ? 'mt-9 pt-7' : 'mt-6 pt-4')}>
            {titleEn && (
              <p className="absolute -top-[18px] left-1/2 max-w-[calc(100%-16px)] -translate-x-1/2 truncate rounded-full bg-[linear-gradient(180deg,#cf4526,#a52d14)] px-5 py-[7px] text-[13px] leading-none font-bold tracking-[0.2em] whitespace-nowrap text-white uppercase shadow-[0_6px_14px_-8px_rgb(154_42_18/0.7)] min-[380px]:px-7 min-[380px]:text-[14px]">
                {titleEn}
              </p>
            )}
            {p ? (
              <>
                <p className="text-[22px] leading-snug font-bold break-words text-ink min-[380px]:text-[24px]">{p.nameTh}</p>
                {group && <p className="mt-0.5 text-[15.5px] break-words text-ink-2">{group}</p>}
              </>
            ) : alumni ? (
              <p className="text-[19px] font-bold">ศิษย์เก่าชมรม</p>
            ) : (
              <p className="text-[15px] text-ink-2">สมาชิกชมรม · ไม่มีตำแหน่งในวาระนี้</p>
            )}
          </div>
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
          src="/brand/card-illustration.webp"
          alt=""
          aria-hidden
          width={880}
          height={211}
          className="-mt-1 block aspect-[880/211] w-full [mask-image:linear-gradient(180deg,transparent_0%,#000_28%)]"
        />
      </article>
      <Contacts contacts={c.contacts ?? []} />
    </>
  );
}

/** Concentric arches behind the photo, echoing a campus gateway; fades out before the name. */
function CardArches() {
  const arches = [0, 1, 2, 3].map((i) => {
    const r = 150 + i * 26;
    const cy = 205;
    return `M ${200 - r} 460 V ${cy} A ${r} ${r} 0 0 1 ${200 + r} ${cy} V 460`;
  });
  return (
    <svg aria-hidden viewBox="0 0 400 460" className="pointer-events-none absolute inset-x-0 top-[60px] -z-10 w-full">
      <defs>
        <linearGradient id="ca-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.55" stopColor="#fff" />
          <stop offset="0.9" stopColor="#000" />
        </linearGradient>
        <mask id="ca-mask">
          <rect width="400" height="460" fill="url(#ca-fade)" />
        </mask>
        <linearGradient id="ca-left" gradientUnits="userSpaceOnUse" x1="0" y1="420" x2="160" y2="120">
          <stop offset="0" stopColor="#e9805f" stopOpacity="0" />
          <stop offset="0.45" stopColor="#d65a3b" stopOpacity="0.85" />
          <stop offset="1" stopColor="#b8381c" />
        </linearGradient>
        <linearGradient id="ca-right" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c0361a" />
          <stop offset="1" stopColor="#e9805f" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g mask="url(#ca-mask)" fill="none">
        {arches.map((d, i) => (
          <path key={i} d={d} stroke={i % 2 ? '#f6e6de' : '#f1dbd0'} strokeWidth={i % 2 ? 14 : 18} />
        ))}
        <path d="M 14 460 V 330 A 216 216 0 0 1 152 128" stroke="url(#ca-left)" strokeWidth="30" strokeLinecap="round" />
        <circle cx="438" cy="330" r="104" stroke="#f3ddd2" strokeWidth="18" />
        <circle cx="438" cy="330" r="80" fill="url(#ca-right)" />
      </g>
    </svg>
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
