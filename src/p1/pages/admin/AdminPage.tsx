import { Link } from '../../../lib/router';
import { cx } from '../../../ui/primitives';
import { useP1 } from '../../session';
import { NAV, PageBody, PageHeader } from '../../Shell';
import { Forbidden } from '../../ui';
import { AuditSection } from './AuditSection';
import { ImportSection } from './ImportSection';
import { InvitationsSection } from './InvitationsSection';
import { MasterDataSection } from './MasterDataSection';
import { RolesSection } from './RolesSection';
import { UsersSection } from './UsersSection';

export type AdminSection = 'users' | 'invitations' | 'roles' | 'master-data' | 'import' | 'audit';

const DESCRIPTION: Record<AdminSection, string> = {
  users: 'อนุมัติ เชื่อม หรือระงับบัญชี',
  invitations: 'ลิงก์เชิญใช้ได้ครั้งเดียว',
  roles: 'ใครทำอะไรในระบบได้',
  'master-data': 'รายการอ้างอิงที่ใช้ทั่วระบบ',
  import: 'ตรวจทุกแถวก่อนบันทึก',
  audit: 'บันทึกแบบแก้ไขไม่ได้',
};

const ADMIN_ITEMS = NAV.find((g) => g.id === 'admin')?.items ?? [];
const sectionOf = (path: string) => path.replace('/admin/', '') as AdminSection;

export function AdminPage({ section }: { section: AdminSection }) {
  const { canAny } = useP1();
  const items = ADMIN_ITEMS.filter((i) => !i.any || canAny(...i.any));
  const current = ADMIN_ITEMS.find((i) => sectionOf(i.path) === section);
  const allowed = Boolean(current && (!current.any || canAny(...current.any)));

  return (
    <>
      <PageHeader title={current?.label ?? 'ผู้ดูแลระบบ'} description={allowed ? DESCRIPTION[section] : undefined}>
        {items.length > 1 && (
          <nav aria-label="ส่วนของผู้ดูแลระบบ" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
            {items.map((i) => {
              const on = sectionOf(i.path) === section;
              const Icon = i.icon;
              return (
                <Link
                  key={i.path}
                  to={i.path}
                  aria-current={on ? 'page' : undefined}
                  className={cx(
                    'flex h-11 shrink-0 items-center gap-2 rounded-full px-4 text-[15.5px] font-semibold transition-colors',
                    on ? 'bg-ink text-white' : 'bg-paper text-ink-2 shadow-[inset_0_0_0_1.5px_var(--color-rule)] hover:text-ink'
                  )}
                >
                  <Icon className="size-[18px]" aria-hidden />
                  {i.label}
                </Link>
              );
            })}
          </nav>
        )}
      </PageHeader>
      <PageBody>
        {!allowed ? (
          <Forbidden />
        ) : section === 'users' ? (
          <UsersSection />
        ) : section === 'invitations' ? (
          <InvitationsSection />
        ) : section === 'roles' ? (
          <RolesSection />
        ) : section === 'master-data' ? (
          <MasterDataSection />
        ) : section === 'import' ? (
          <ImportSection />
        ) : (
          <AuditSection />
        )}
      </PageBody>
    </>
  );
}
