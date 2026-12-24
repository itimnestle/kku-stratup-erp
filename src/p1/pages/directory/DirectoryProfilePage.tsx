import {
  BadgeCheck,
  BookOpen,
  Copy,
  FileText,
  Flag,
  GraduationCap,
  Heart,
  Layers,
  Quote,
  Sparkles,
  Telescope,
  UserRound,
  Globe,
  Lock,
  QrCode,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from '../../../lib/router';
import { contactHref, LABEL, type ContactKind } from '../../../shared/p1';
import { Button } from '../../../ui/primitives';
import { useToast } from '../../../ui/Sheet';
import { useV1 } from '../../hooks';
import { useP1 } from '../../session';
import { PageBody, PageHeader } from '../../Shell';
import { Forbidden, Loadable, Panel } from '../../ui';
import { CardQrSheet } from '../card/CardQrSheet';
import { IdBadge } from './Badge';
import { CONTACT_ICON, CONTACT_SHORT } from './contactMeta';
import { cardName, type DirectoryCard, type DirectorySkill, type SkillCatalog } from './types';

const IDENTITY_FIELDS = [
  ['personalMotto', 'คติประจำตัว', Quote],
  ['aboutMe', 'เกี่ยวกับฉัน', UserRound],
  ['personalVision', 'วิสัยทัศน์', Telescope],
  ['clubVision', 'ต่อชมรม', Flag],
  ['interests', 'ความสนใจ', Heart],
] as const;

export function DirectoryProfilePage({ id }: { id: string }) {
  const { can } = useP1();
  const back = { to: '/directory', label: 'สมุดรายชื่อ' };
  if (!can('directory.read')) {
    return (
      <>
        <PageHeader title="สมุดรายชื่อ" back={back} />
        <PageBody>
          <Forbidden />
        </PageBody>
      </>
    );
  }
  return <Profile id={id} />;
}

function Profile({ id }: { id: string }) {
  const { can, data: session } = useP1();
  const [qrOpen, setQrOpen] = useState(false);
  const res = useV1<DirectoryCard>(`/directory/${encodeURIComponent(id)}`);
  const catalog = useV1<SkillCatalog>('/skills');
  const c = res.data;
  const back = { to: '/directory', label: 'สมุดรายชื่อ' };

  const skillGroups = useMemo(() => {
    const names = new Map<string, { th: string; order: number }>();
    catalog.data?.categories.forEach((cat) => names.set(cat.code, { th: cat.nameTh, order: cat.sortOrder }));
    const groups = new Map<string, DirectorySkill[]>();
    (c?.skills ?? []).forEach((s) => groups.set(s.categoryCode, [...(groups.get(s.categoryCode) ?? []), s]));
    return [...groups.entries()]
      .map(([code, skills]) => ({ code, label: names.get(code)?.th ?? code, order: names.get(code)?.order ?? 999, skills }))
      .sort((a, b) => a.order - b.order);
  }, [c, catalog.data]);

  if (!c) {
    return (
      <>
        <PageHeader title="สมุดรายชื่อ" back={back} />
        <PageBody>
          <Loadable loading={res.loading && !res.data} error={res.error} status={res.status} onRetry={() => void res.reload()}>
            {null}
          </Loadable>
        </PageBody>
      </>
    );
  }

  const identity = c.identity
    ? IDENTITY_FIELDS.map(([key, label, icon]) => ({ key, label, icon, text: c.identity?.[key] ?? null })).filter((x) => x.text)
    : [];
  const facts = c.academic
    ? [
        { label: 'คณะ', icon: GraduationCap, value: c.academic.facultyTh },
        { label: 'สาขา', icon: BookOpen, value: c.academic.majorTh },
        { label: 'ชั้นปี', icon: Layers, value: c.academic.yearOfStudy ? `ปี ${c.academic.yearOfStudy}` : null },
      ].filter((f) => f.value)
    : [];

  return (
    <>
      <PageHeader back={back} title={cardName(c)} hideTitle />
      <PageBody className="pt-3 md:pt-4">
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[440px_minmax(0,1fr)] lg:gap-8">
          <div className="flex flex-col gap-3 lg:sticky lg:top-8">
            <IdBadge card={c} />
            {/* The holder shows their own QR; an admin may open it for any member (the server checks scope). */}
            {(session?.member?.id === c.id || can('members.update')) && (
              <>
                <Button variant="dark" icon={<QrCode />} className="mx-auto w-full sm:max-w-[440px]" onClick={() => setQrOpen(true)}>
                  {session?.member?.id === c.id ? 'แสดง QR บัตรของฉัน' : 'QR บัตรสมาชิก'}
                </Button>
                <CardQrSheet memberId={c.id} name={cardName(c)} open={qrOpen} onClose={() => setQrOpen(false)} />
              </>
            )}
            <ContactButtons contacts={c.contacts} />
            {can('members.read') && c.canOpenRecord && (
              <Link to={`/core-team/${c.id}`} className="mx-auto w-full sm:max-w-[440px]">
                <Button icon={<FileText />} className="w-full">
                  ดูในทะเบียนสมาชิก
                </Button>
              </Link>
            )}
          </div>

          <div className="flex flex-col gap-4">
            <Panel title="การศึกษา" icon={<GraduationCap />}>
              {facts.length ? (
                <dl className="flex flex-col gap-3">
                  {facts.map((f) => (
                    <div key={f.label} className="flex items-center gap-3">
                      <dt className="grid size-9 shrink-0 place-items-center rounded-full bg-ground text-ink-2" title={f.label}>
                        <f.icon className="size-[18px]" aria-hidden />
                        <span className="sr-only">{f.label}</span>
                      </dt>
                      <dd className="min-w-0 text-[15.5px] font-semibold break-words">{f.value}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <Hidden text="ไม่เปิดเผย" />
              )}
            </Panel>

            {identity.length > 0 && (
              <Panel title="ตัวตน" icon={<UserRound />}>
                <div className="flex flex-col gap-4">
                  {identity.map((x) => (
                    <div key={x.key} className="flex gap-3">
                      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-ground text-ink-2">
                        <x.icon className="size-[18px]" />
                      </span>
                      <div className="min-w-0 pt-0.5">
                        <h3 className="text-[13px] font-semibold text-ink-3">{x.label}</h3>
                        <p className="text-[15.5px] break-words whitespace-pre-line">{x.text}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </Panel>
            )}

            {c.skills && c.skills.length > 0 && (
              <Panel title="ความถนัด" icon={<Sparkles />}>
                <div className="flex flex-col gap-4">
                  {skillGroups.map((g) => (
                    <section key={g.code} aria-label={g.label}>
                      <h3 className="mb-2 text-[13.5px] font-semibold text-ink-3">{g.label}</h3>
                      <ul className="flex flex-wrap gap-2">
                        {g.skills.map((s) => (
                          <li
                            key={s.skillId}
                            className="inline-flex items-center gap-2 rounded-full bg-ground py-1.5 pr-3 pl-3.5 text-[14.5px] font-semibold"
                            title={`${s.nameEn || s.nameTh} · ${LABEL.proficiency[s.proficiency] ?? ''}`}
                          >
                            {s.nameTh}
                            <span className="text-[12.5px] font-medium text-ink-3">{LABEL.proficiency[s.proficiency]}</span>
                            {s.verified && (
                              <>
                                <BadgeCheck className="size-4 text-go" aria-hidden />
                                <span className="sr-only">ยืนยันแล้ว</span>
                              </>
                            )}
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))}
                </div>
              </Panel>
            )}

            {!c.identity && (
              <p className="flex items-center gap-2 px-1 text-[14px] text-ink-3">
                <Lock className="size-4 shrink-0" aria-hidden />
                เรื่องส่วนตัวไม่เปิดเผย
              </p>
            )}
          </div>
        </div>
      </PageBody>
    </>
  );
}

function Hidden({ text }: { text: string }) {
  return (
    <p className="flex items-start gap-2 text-[15px] text-ink-3">
      <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
      {text}
    </p>
  );
}

/** Round icon buttons, like a phone's contact card: tap opens the app, or copies the handle. */
function ContactButtons({ contacts }: { contacts: DirectoryCard['contacts'] }) {
  const toast = useToast();
  if (!contacts.length) {
    return (
      <p className="mx-auto flex w-full sm:max-w-[440px] items-center justify-center gap-2 py-1 text-[14px] text-ink-3">
        <Lock className="size-4" aria-hidden />
        ไม่มีช่องทางติดต่อที่เปิดให้คุณเห็น
      </p>
    );
  }
  const copy = (kind: ContactKind, value: string) =>
    void navigator.clipboard
      ?.writeText(value)
      .then(() => toast(`คัดลอก ${LABEL.contactKind[kind]} แล้ว`))
      .catch(() => toast(value));
  return (
    <ul aria-label="ช่องทางติดต่อ" className="mx-auto flex w-full sm:max-w-[440px] flex-wrap justify-center gap-x-2 gap-y-3">
      {contacts.map((ct) => {
        const href = contactHref(ct.kind, ct.value);
        const Icon = CONTACT_ICON[ct.kind] ?? Globe;
        const label = `${LABEL.contactKind[ct.kind]}: ${ct.value}${ct.visibility === 'DEPARTMENT' ? ' (เฉพาะคนในฝ่าย)' : ''}`;
        const face = (
          <>
            <span className="relative grid size-14 place-items-center rounded-full bg-paper text-ink shadow-[0_1px_2px_rgb(28_29_33/0.06),inset_0_0_0_1.5px_var(--color-rule-soft)] transition-transform group-hover:-translate-y-0.5 group-active:scale-95 [&_svg]:size-[22px] [&_svg]:stroke-[2]">
              <Icon />
              {!href && <Copy className="absolute -right-0.5 -bottom-0.5 size-5 rounded-full bg-ink p-1 text-white" />}
            </span>
            <span className="max-w-[72px] truncate text-[12.5px] font-semibold text-ink-2">{CONTACT_SHORT[ct.kind]}</span>
          </>
        );
        const cls = 'group flex w-[72px] flex-col items-center gap-1.5';
        return (
          <li key={`${ct.kind}-${ct.value}`}>
            {href ? (
              <a
                href={href}
                aria-label={label}
                title={ct.value}
                {...(href.startsWith('https://') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                className={cls}
              >
                {face}
              </a>
            ) : (
              <button type="button" aria-label={`คัดลอก ${label}`} title={ct.value} onClick={() => copy(ct.kind, ct.value)} className={cls}>
                {face}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
