import { useMemo } from 'react';
import { DEPARTMENT, DIVISIONS, POSITIONS, TIERS, positionOf, type Division, type PositionDef, type PositionTier, type Profile } from '../shared/erp';
import { Avatar, SectionHead } from '../ui/primitives';
import { Card } from '../ui/Card';

type Holders = Map<string, Profile[]>;

function tierLabel(tier: PositionTier) {
  return TIERS.find((t) => t.key === tier)!;
}

/** One line of the roster: the position title and who fills it. */
function PositionLine({ pos, holders, onOpen, label }: { pos: PositionDef; holders: Profile[]; onOpen: (p: Profile) => void; label?: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-x-4 gap-y-1.5 border-b-[1.5px] border-rule-soft py-3 last:border-b-0 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)]">
      <div className="min-w-0">
        <div className="text-[15.5px] leading-snug font-semibold text-ink">{label ?? pos.th}</div>
        <div className="hidden text-[13.5px] text-ink-3 sm:block">{pos.en}</div>
      </div>
      <HolderList holders={holders} onOpen={onOpen} />
    </div>
  );
}

function HolderList({ holders, onOpen }: { holders: Profile[]; onOpen: (p: Profile) => void }) {
  return (
    <ul className="flex min-w-0 flex-wrap items-center gap-2">
      {holders.map((p) => (
        <li key={p.userId} className="min-w-0">
          <button
            type="button"
            onClick={() => onOpen(p)}
            className="flex h-11 min-w-0 items-center gap-2 rounded-full bg-ground py-1 pr-3.5 pl-1 text-left transition-colors hover:bg-ground-2"
          >
            <Avatar name={p.displayName} size="sm" />
            <span className="truncate text-[15px] font-semibold">{p.displayName}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Filled positions each get a line; vacant ones fold into a single summary so the roster stays short on a phone. */
function Roster({ positions, holders, onOpen, labelFor }: { positions: PositionDef[]; holders: Holders; onOpen: (p: Profile) => void; labelFor?: (p: PositionDef) => string }) {
  const filled = positions.filter((p) => (holders.get(p.key) ?? []).length > 0);
  const vacant = positions.filter((p) => !(holders.get(p.key) ?? []).length);
  return (
    <div>
      {filled.map((pos) => (
        <PositionLine key={pos.key} pos={pos} label={labelFor?.(pos)} holders={holders.get(pos.key) ?? []} onOpen={onOpen} />
      ))}
      {vacant.length > 0 && (
        <p className="pt-3 text-[15px] text-ink-3">
          <span className="font-semibold text-ink-2">ว่าง {vacant.length} ตำแหน่ง</span> · {vacant.map((p) => labelFor?.(p) ?? p.th).join(', ')}
        </p>
      )}
    </div>
  );
}

function BoardCard({ tier, holders, onOpen }: { tier: 'advisory' | 'executive'; holders: Holders; onOpen: (p: Profile) => void }) {
  const t = tierLabel(tier);
  const positions = POSITIONS.filter((p) => p.tier === tier);
  const filled = positions.filter((p) => (holders.get(p.key) ?? []).length > 0).length;
  return (
    <Card title={t.th} meta={`${t.en} · มีผู้ดำรงตำแหน่ง ${filled} จาก ${positions.length}`}>
      <Roster positions={positions} holders={holders} onOpen={onOpen} />
    </Card>
  );
}

function DepartmentCard({ d, holders, unassigned, onOpen }: { d: Division; holders: Holders; unassigned: Profile[]; onOpen: (p: Profile) => void }) {
  const dept = DEPARTMENT[d];
  const positions = POSITIONS.filter((p) => p.department === d);
  const people = positions.reduce((n, p) => n + (holders.get(p.key) ?? []).length, 0);
  return (
    <Card title={dept.th} meta={`${dept.en} · ${people} คน`}>
      <Roster positions={positions} holders={holders} onOpen={onOpen} labelFor={(p) => tierLabel(p.tier).th} />
      {unassigned.length > 0 && (
        <p className="mt-3 rounded-[12px] bg-ground px-3.5 py-2.5 text-[14.5px] text-ink-2">
          สมาชิกที่เลือกฝ่ายนี้แต่ยังไม่มีตำแหน่ง <span className="num font-semibold text-ink">{unassigned.length}</span> คน
        </p>
      )}
    </Card>
  );
}

/** คณะทำงานหลัก: the advisory and executive boards, then each department's ranks, filled from the register. */
export function CoreTeam({ members, onOpen }: { members: Profile[]; onOpen: (p: Profile) => void }) {
  const { holders, unassigned } = useMemo(() => {
    const holders: Holders = new Map();
    const unassigned = new Map<Division, Profile[]>();
    for (const p of members) {
      const pos = positionOf(p.position);
      if (pos) holders.set(pos.key, [...(holders.get(pos.key) ?? []), p]);
      else if (p.division) unassigned.set(p.division, [...(unassigned.get(p.division) ?? []), p]);
    }
    return { holders, unassigned };
  }, [members]);

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="boards-title">
        <SectionHead id="boards-title" title={<>คณะกรรมการ <span className="text-[15px] font-medium text-ink-3">Boards</span></>} />
        <div className="grid items-start gap-3 lg:grid-cols-2">
          <BoardCard tier="executive" holders={holders} onOpen={onOpen} />
          <BoardCard tier="advisory" holders={holders} onOpen={onOpen} />
        </div>
      </section>
      <section aria-labelledby="departments-title">
        <SectionHead id="departments-title" title={<>ฝ่าย <span className="text-[15px] font-medium text-ink-3">Departments</span></>} />
        <div className="grid items-start gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {DIVISIONS.map((d) => (
            <DepartmentCard key={d} d={d} holders={holders} unassigned={unassigned.get(d) ?? []} onOpen={onOpen} />
          ))}
        </div>
      </section>
    </div>
  );
}
