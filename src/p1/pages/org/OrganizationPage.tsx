import { Briefcase, Building2, CalendarRange, Network, UserPlus, type LucideIcon } from 'lucide-react';
import { PageBody, PageHeader } from '../../Shell';
import { useP1 } from '../../session';
import { Forbidden } from '../../ui';
import { AppointmentsSection } from './AppointmentsSection';
import { ChartSection } from './ChartSection';
import { DepartmentsSection } from './DepartmentsSection';
import { SectionNav } from './orgShared';
import { PositionsSection } from './PositionsSection';
import { TermsSection } from './TermsSection';

type Section = 'chart' | 'departments' | 'positions' | 'terms' | 'appointments';

const SECTIONS: { id: Section; label: string; icon: LucideIcon }[] = [
  { id: 'chart', label: 'ผังองค์กร', icon: Network },
  { id: 'departments', label: 'ฝ่าย', icon: Building2 },
  { id: 'positions', label: 'ตำแหน่ง', icon: Briefcase },
  { id: 'terms', label: 'วาระ', icon: CalendarRange },
  { id: 'appointments', label: 'การแต่งตั้ง', icon: UserPlus },
];

export function OrganizationPage({ section }: { section: Section }) {
  const { can, canAny } = useP1();
  // Appointments are also readable with appointments.read alone (own/department rows).
  const allowed = section === 'appointments' ? canAny('organization.read', 'appointments.read') : can('organization.read');

  return (
    <>
      <PageHeader title="โครงสร้างองค์กร">
        <SectionNav items={SECTIONS.map((s) => ({ path: `/organization/${s.id}`, label: s.label, icon: s.icon }))} current={`/organization/${section}`} />
      </PageHeader>
      <PageBody>
        {!allowed ? (
          <Forbidden />
        ) : section === 'chart' ? (
          <ChartSection />
        ) : section === 'departments' ? (
          <DepartmentsSection />
        ) : section === 'positions' ? (
          <PositionsSection />
        ) : section === 'terms' ? (
          <TermsSection />
        ) : (
          <AppointmentsSection />
        )}
      </PageBody>
    </>
  );
}
