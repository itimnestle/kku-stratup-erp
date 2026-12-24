// Shared between the Express server and the React app. Pure TS: no runtime deps.

export type Role = 'admin' | 'committee' | 'member';
export type MemberStatus = 'pending' | 'active' | 'alumni' | 'inactive' | 'rejected';
/** The club's six departments (ฝ่าย). Stored as these keys. */
export type Division = 'marketing' | 'learning' | 'technology' | 'partnerships' | 'people' | 'coordination';
export type TxKind = 'income' | 'expense';
export type TxStatus = 'pending' | 'approved' | 'rejected';
export type EventType = 'เวิร์กชอป' | 'แฮกกาธอน' | 'Pitching' | 'มีตติ้ง';
export type AssetCondition = 'ดี' | 'พอใช้' | 'ชำรุด' | 'สูญหาย';
export type LoanStatus = 'requested' | 'out' | 'returned' | 'rejected';
export type TeamCategory =
  | 'AgriTech'
  | 'EdTech'
  | 'Campus App'
  | 'HealthTech'
  | 'Business Model'
  | 'อื่น ๆ';
export type TeamStage = 'idea' | 'validation' | 'mvp' | 'traction' | 'funded';
export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'done';
export type TaskPriority = 'high' | 'medium' | 'low';
export type AnnouncementCategory = 'ทั่วไป' | 'รับสมัคร' | 'กิจกรรม' | 'ด่วน';
export type Audience = 'all' | 'committee';
export type DocCategory =
  | 'แบบฟอร์ม'
  | 'ระเบียบ'
  | 'รายงานการประชุม'
  | 'โครงการ'
  | 'สื่อ'
  | 'อื่น ๆ';

export const ROLES: Role[] = ['admin', 'committee', 'member'];
export const MEMBER_STATUSES: MemberStatus[] = ['pending', 'active', 'alumni', 'inactive', 'rejected'];
export const DIVISIONS: Division[] = ['marketing', 'learning', 'technology', 'partnerships', 'people', 'coordination'];

export const DEPARTMENT: Record<Division, { th: string; en: string; area: string; areaEn: string }> = {
  marketing: { th: 'ฝ่ายการตลาด', en: 'Marketing Department', area: 'การตลาด', areaEn: 'Marketing' },
  learning: { th: 'ฝ่ายวิชาการและการเรียนรู้', en: 'Learning Department', area: 'วิชาการและการเรียนรู้', areaEn: 'Learning' },
  technology: { th: 'ฝ่ายเทคโนโลยี', en: 'Technology Department', area: 'เทคโนโลยี', areaEn: 'Technology' },
  partnerships: { th: 'ฝ่ายพันธมิตรและเครือข่าย', en: 'Partnerships Department', area: 'พันธมิตรและเครือข่าย', areaEn: 'Partnerships' },
  people: { th: 'ฝ่ายพัฒนาสมาชิกและชุมชน', en: 'People & Community Department', area: 'พัฒนาสมาชิกและชุมชน', areaEn: 'People & Community' },
  coordination: { th: 'ฝ่ายประสานงานชมรม', en: 'Club Coordination Department', area: 'ประสานงานชมรม', areaEn: 'Club Coordination' },
};

// ── Core team (คณะทำงานหลัก): boards, department ranks, and every position ──

export type PositionTier = 'advisory' | 'executive' | 'head' | 'deputy' | 'senior' | 'associate';

export const TIERS: { key: PositionTier; th: string; en: string }[] = [
  { key: 'advisory', th: 'คณะที่ปรึกษา', en: 'Advisory Board' },
  { key: 'executive', th: 'คณะกรรมการบริหาร', en: 'Executive Board' },
  { key: 'head', th: 'หัวหน้าฝ่าย', en: 'Department Heads' },
  { key: 'deputy', th: 'รองหัวหน้าฝ่าย', en: 'Deputy Department Heads' },
  { key: 'senior', th: 'สมาชิกอาวุโส', en: 'Senior Associates' },
  { key: 'associate', th: 'สมาชิกฝ่าย', en: 'Associates' },
];

export interface PositionDef {
  key: string;
  tier: PositionTier;
  department: Division | null;
  th: string;
  en: string;
}

const BOARD_POSITIONS: PositionDef[] = [
  { key: 'club_advisor', tier: 'advisory', department: null, th: 'อาจารย์ที่ปรึกษาชมรม', en: 'Club Advisor' },
  { key: 'senior_advisor', tier: 'advisory', department: null, th: 'รุ่นพี่ที่ปรึกษา', en: 'Senior Advisor' },
  { key: 'president', tier: 'executive', department: null, th: 'ประธานชมรม', en: 'President' },
  { key: 'vice_president', tier: 'executive', department: null, th: 'รองประธานชมรม', en: 'Vice President' },
  { key: 'executive_secretary', tier: 'executive', department: null, th: 'เลขานุการบริหาร', en: 'Executive Secretary' },
  { key: 'treasurer', tier: 'executive', department: null, th: 'เหรัญญิก', en: 'Treasurer' },
];

const DEPARTMENT_POSITIONS: PositionDef[] = DIVISIONS.flatMap((d) => {
  const { area, areaEn } = DEPARTMENT[d];
  return [
    { key: `head_${d}`, tier: 'head' as const, department: d, th: `หัวหน้าฝ่าย${area}`, en: `Head of ${areaEn}` },
    { key: `deputy_${d}`, tier: 'deputy' as const, department: d, th: `รองหัวหน้าฝ่าย${area}`, en: `Deputy Head of ${areaEn}` },
    { key: `senior_${d}`, tier: 'senior' as const, department: d, th: `สมาชิกอาวุโสฝ่าย${area}`, en: `Senior ${areaEn} Associate` },
    { key: `associate_${d}`, tier: 'associate' as const, department: d, th: `สมาชิกฝ่าย${area}`, en: `${areaEn} Associate` },
  ];
});

/** Every position, in org-chart order. `profiles.position` stores the key. */
export const POSITIONS: PositionDef[] = [...BOARD_POSITIONS, ...DEPARTMENT_POSITIONS];
export const POSITION_KEYS: string[] = POSITIONS.map((p) => p.key);
const POSITION_BY_KEY = new Map(POSITIONS.map((p) => [p.key, p]));

export function positionOf(key: string | null | undefined): PositionDef | null {
  return key ? (POSITION_BY_KEY.get(key) ?? null) : null;
}

/** Thai title for a stored position key, e.g. "หัวหน้าฝ่ายเทคโนโลยี". */
export function positionLabel(key: string | null | undefined): string | null {
  return positionOf(key)?.th ?? null;
}

export function departmentLabel(d: Division | null | undefined): string | null {
  return d ? DEPARTMENT[d].th : null;
}
export const EVENT_TYPES: EventType[] = ['เวิร์กชอป', 'แฮกกาธอน', 'Pitching', 'มีตติ้ง'];
export const ASSET_CONDITIONS: AssetCondition[] = ['ดี', 'พอใช้', 'ชำรุด', 'สูญหาย'];
export const TEAM_CATEGORIES: TeamCategory[] = [
  'AgriTech',
  'EdTech',
  'Campus App',
  'HealthTech',
  'Business Model',
  'อื่น ๆ',
];
export const TEAM_STAGES: TeamStage[] = ['idea', 'validation', 'mvp', 'traction', 'funded'];
export const TASK_STATUSES: TaskStatus[] = ['todo', 'in_progress', 'review', 'done'];
export const TASK_PRIORITIES: TaskPriority[] = ['high', 'medium', 'low'];
export const ANNOUNCEMENT_CATEGORIES: AnnouncementCategory[] = ['ทั่วไป', 'รับสมัคร', 'กิจกรรม', 'ด่วน'];
export const AUDIENCES: Audience[] = ['all', 'committee'];
export const DOC_CATEGORIES: DocCategory[] = [
  'แบบฟอร์ม',
  'ระเบียบ',
  'รายงานการประชุม',
  'โครงการ',
  'สื่อ',
  'อื่น ๆ',
];
export const INCOME_CATEGORIES = ['ค่าสมาชิก', 'สปอนเซอร์', 'ทุนมหาวิทยาลัย', 'รายได้กิจกรรม', 'อื่น ๆ'];
export const EXPENSE_CATEGORIES = ['อาหาร/เครื่องดื่ม', 'สถานที่', 'วัสดุอุปกรณ์', 'เดินทาง', 'ประชาสัมพันธ์', 'ของรางวัล', 'อื่น ๆ'];

export const LABELS = {
  role: { admin: 'ผู้ดูแลระบบ', committee: 'กรรมการ', member: 'สมาชิก' } satisfies Record<Role, string>,
  status: {
    pending: 'รอพิจารณา',
    active: 'สมาชิกปัจจุบัน',
    alumni: 'ศิษย์เก่า',
    inactive: 'พักสมาชิกภาพ',
    rejected: 'ไม่ผ่าน',
  } satisfies Record<MemberStatus, string>,
  txStatus: { pending: 'รออนุมัติ', approved: 'อนุมัติ', rejected: 'ไม่อนุมัติ' } satisfies Record<TxStatus, string>,
  loanStatus: {
    requested: 'รออนุมัติ',
    out: 'กำลังยืม',
    returned: 'คืนแล้ว',
    rejected: 'ไม่อนุมัติ',
  } satisfies Record<LoanStatus, string>,
  stage: {
    idea: 'ไอเดีย',
    validation: 'ทดสอบสมมติฐาน',
    mvp: 'ต้นแบบ MVP',
    traction: 'มีผู้ใช้จริง',
    funded: 'ได้ทุน',
  } satisfies Record<TeamStage, string>,
  taskStatus: {
    todo: 'รอเริ่ม',
    in_progress: 'กำลังทำ',
    review: 'รอตรวจ',
    done: 'เสร็จแล้ว',
  } satisfies Record<TaskStatus, string>,
  priority: { high: 'ด่วน', medium: 'ปกติ', low: 'ไม่รีบ' } satisfies Record<TaskPriority, string>,
  audience: { all: 'ทุกคน', committee: 'เฉพาะกรรมการ' } satisfies Record<Audience, string>,
};

export interface Profile {
  userId: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  role: Role;
  status: MemberStatus;
  studentId: string | null;
  faculty: string | null;
  yearLevel: number | null;
  division: Division | null;
  position: string | null;
  phone: string | null;
  lineId: string | null;
  motivation: string | null;
  approvedByName: string | null;
  approvedAt: string | null;
  createdAt: string;
}

export interface Budget {
  id: string;
  name: string;
  term: string;
  cap: number;
  note: string | null;
  spent: number;
  pending: number;
}

export interface Transaction {
  id: string;
  docNo: string;
  kind: TxKind;
  amount: number;
  title: string;
  category: string;
  budgetId: string | null;
  budgetName: string | null;
  occurredOn: string;
  status: TxStatus;
  receiptUrl: string | null;
  note: string | null;
  requestedBy: string;
  requesterName: string;
  decidedByName: string | null;
  decidedAt: string | null;
  createdAt: string;
}

export interface FinanceSummary {
  balance: number;
  income: number;
  expense: number;
  pendingExpense: number;
  budgets: Budget[];
}

export interface EventItem {
  id: string;
  title: string;
  description: string;
  eventType: EventType;
  location: string;
  startsAt: string;
  endsAt: string | null;
  capacity: number | null;
  budgetId: string | null;
  registeredCount: number;
  checkedInCount: number;
  myRegisteredAt: string | null;
  myCheckedInAt: string | null;
}

export interface Attendee {
  userId: string;
  displayName: string;
  studentId: string | null;
  faculty: string | null;
  registeredAt: string;
  checkedInAt: string | null;
  checkedInByName: string | null;
}

export interface Asset {
  id: string;
  code: string;
  name: string;
  category: string;
  condition: AssetCondition;
  location: string | null;
  note: string | null;
  openLoanId: string | null;
  openLoanStatus: LoanStatus | null;
  openLoanBorrower: string | null;
  openLoanDueOn: string | null;
}

export interface Loan {
  id: string;
  docNo: string;
  assetId: string;
  assetCode: string;
  assetName: string;
  borrowerId: string;
  borrowerName: string;
  purpose: string;
  dueOn: string;
  status: LoanStatus;
  decidedByName: string | null;
  decidedAt: string | null;
  returnedAt: string | null;
  receivedByName: string | null;
  createdAt: string;
}

export interface TeamMember {
  userId: string;
  displayName: string;
  role: string | null;
}

export interface Team {
  id: string;
  name: string;
  tagline: string;
  description: string;
  category: TeamCategory;
  stage: TeamStage;
  demoUrl: string | null;
  milestone: string | null;
  members: TeamMember[];
  updatedAt: string;
}

export interface Task {
  id: string;
  docNo: string;
  title: string;
  details: string;
  division: Division;
  assigneeId: string | null;
  assigneeName: string | null;
  dueOn: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  progress: number;
  createdBy: string;
  createdAt: string;
  completedByName: string | null;
  completedAt: string | null;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  category: AnnouncementCategory;
  audience: Audience;
  isPinned: boolean;
  authorId: string;
  authorName: string;
  createdAt: string;
}

export interface DocumentLink {
  id: string;
  title: string;
  category: DocCategory;
  url: string;
  description: string | null;
  audience: Audience;
  createdByName: string;
  createdAt: string;
}

/** Minimal member reference for pickers. */
export interface MemberRef {
  userId: string;
  displayName: string;
  studentId: string | null;
  division: Division | null;
}

export type InboxKind = 'applicant' | 'expense' | 'loan' | 'overdue';

export interface InboxItem {
  kind: InboxKind;
  id: string;
  docNo: string | null;
  title: string;
  who: string;
  amount: number | null;
  date: string;
}

export interface Overview {
  inbox: InboxItem[];
  finance: FinanceSummary | null;
  upcoming: EventItem[];
  myTasks: Task[];
  myLoans: Loan[];
  myRequests: Transaction[];
  announcements: Announcement[];
}

/** Items waiting for the caller, keyed by drawer. Printed on the drawer fronts. */
export interface DrawerCounts {
  members: number;
  finance: number;
  assets: number;
  tasks: number;
  events: number;
  announcements: number;
}

export const FIELD = {
  NAME: 80,
  TITLE: 140,
  SHORT: 60,
  MEDIUM: 120,
  NOTE: 500,
  LONG: 1000,
  BODY: 4000,
  URL: 500,
} as const;
