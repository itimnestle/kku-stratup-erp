// Phase 1 shared vocabulary: used by the API (server/p1) and the UI (src/p1).
// Values mirror the CHECK constraints in server/migrations/005–009.

export const MEMBER_TYPES = ['STUDENT', 'FACULTY_ADVISOR', 'ALUMNI_ADVISOR', 'ALUMNI', 'OTHER'] as const;
export type MemberType = (typeof MEMBER_TYPES)[number];

export const MEMBER_STATUSES = ['ACTIVE', 'INACTIVE', 'ALUMNI', 'RESIGNED', 'ARCHIVED'] as const;
export type MemberStatus = (typeof MEMBER_STATUSES)[number];

export const ACCOUNT_STATUSES = ['PENDING', 'ACTIVE', 'BLOCKED', 'REVOKED'] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export const TERM_STATUSES = ['DRAFT', 'CURRENT', 'CLOSED'] as const;
export type TermStatus = (typeof TERM_STATUSES)[number];

export const APPOINTMENT_STATUSES = ['PLANNED', 'ACTIVE', 'CLOSED', 'CANCELLED'] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export const TIERS = ['ADVISOR', 'EXECUTIVE', 'HEAD', 'DEPUTY_HEAD', 'SENIOR_ASSOCIATE', 'ASSOCIATE'] as const;
export type Tier = (typeof TIERS)[number];

export const DEGREE_LEVELS = ['BACHELOR', 'MASTER', 'DOCTORATE', 'OTHER'] as const;
export type DegreeLevel = (typeof DEGREE_LEVELS)[number];

export const VISIBILITIES = ['PRIVATE', 'DIRECTORY'] as const;
export type Visibility = (typeof VISIBILITIES)[number];

export const CONTACT_VISIBILITIES = ['PRIVATE', 'DEPARTMENT', 'DIRECTORY'] as const;
export type ContactVisibility = (typeof CONTACT_VISIBILITIES)[number];

export const CONTACT_KINDS = [
  'KKU_EMAIL', 'PERSONAL_EMAIL', 'PHONE', 'LINE', 'INSTAGRAM', 'FACEBOOK', 'DISCORD', 'LINKEDIN', 'GITHUB', 'PORTFOLIO',
] as const;
export type ContactKind = (typeof CONTACT_KINDS)[number];

export const ROLE_CODES = [
  'SUPER_ADMIN', 'EXECUTIVE', 'MEMBER_ADMIN', 'DEPARTMENT_HEAD', 'CORE_MEMBER', 'ADVISOR', 'ALUMNI',
] as const;
export type RoleCode = (typeof ROLE_CODES)[number];

export const SCOPE_TYPES = ['ORGANIZATION', 'TERM', 'DEPARTMENT'] as const;
export type ScopeType = (typeof SCOPE_TYPES)[number];

export const PERMISSIONS = [
  'dashboard.read', 'directory.read', 'organization.read', 'members.read', 'members.create', 'members.update',
  'members.archive', 'members.private.read', 'contacts.private.read', 'profile.self.read', 'profile.self.update',
  'appointments.read', 'appointments.manage', 'terms.manage', 'departments.manage', 'positions.manage',
  'academics.manage', 'skills.catalog.manage', 'skills.verify', 'invitations.manage', 'accounts.manage',
  'roles.read', 'roles.grant', 'imports.manage', 'exports.basic', 'exports.sensitive', 'audit.read',
  'notifications.send',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const PROFILE_TEXT_FIELDS = {
  about_me: 2000,
  personal_motto: 300,
  personal_vision: 2000,
  club_vision: 2000,
  interests: 2000,
  experience: 3000,
  achievements: 3000,
  development_goals: 2000,
  working_preferences: 1000,
} as const;
export type ProfileTextField = keyof typeof PROFILE_TEXT_FIELDS;

export const PROFILE_VISIBILITY_FIELDS = [
  'identity_visibility', 'photo_visibility', 'skills_visibility', 'academic_visibility',
] as const;

// ── Thai labels ──
export const LABEL = {
  memberType: {
    STUDENT: 'นักศึกษา', FACULTY_ADVISOR: 'อาจารย์ที่ปรึกษา', ALUMNI_ADVISOR: 'รุ่นพี่ที่ปรึกษา', ALUMNI: 'ศิษย์เก่า', OTHER: 'อื่น ๆ',
  } satisfies Record<MemberType, string>,
  memberStatus: {
    ACTIVE: 'ปฏิบัติงาน', INACTIVE: 'พักการปฏิบัติงาน', ALUMNI: 'ศิษย์เก่า', RESIGNED: 'ลาออก', ARCHIVED: 'เก็บประวัติ',
  } satisfies Record<MemberStatus, string>,
  accountStatus: {
    PENDING: 'รออนุมัติ/เชื่อมบัญชี', ACTIVE: 'ใช้งานได้', BLOCKED: 'ระงับชั่วคราว', REVOKED: 'เพิกถอนแล้ว',
  } satisfies Record<AccountStatus, string>,
  termStatus: { DRAFT: 'ร่าง', CURRENT: 'วาระปัจจุบัน', CLOSED: 'ปิดแล้ว' } satisfies Record<TermStatus, string>,
  appointmentStatus: {
    PLANNED: 'รออนุมัติ', ACTIVE: 'มีผล', CLOSED: 'สิ้นสุดแล้ว', CANCELLED: 'ยกเลิก',
  } satisfies Record<AppointmentStatus, string>,
  tier: {
    ADVISOR: 'ที่ปรึกษา', EXECUTIVE: 'คณะกรรมการบริหาร', HEAD: 'หัวหน้าฝ่าย', DEPUTY_HEAD: 'รองหัวหน้าฝ่าย',
    SENIOR_ASSOCIATE: 'สมาชิกอาวุโส', ASSOCIATE: 'สมาชิก',
  } satisfies Record<Tier, string>,
  degree: { BACHELOR: 'ปริญญาตรี', MASTER: 'ปริญญาโท', DOCTORATE: 'ปริญญาเอก', OTHER: 'อื่น ๆ' } satisfies Record<DegreeLevel, string>,
  visibility: { PRIVATE: 'เฉพาะฉันและผู้ดูแล', DIRECTORY: 'สมาชิกภายในเห็นได้' } satisfies Record<Visibility, string>,
  contactVisibility: {
    PRIVATE: 'ส่วนตัว (ฉันและผู้ดูแลที่ได้รับสิทธิ์)', DEPARTMENT: 'คนในฝ่ายเดียวกัน', DIRECTORY: 'สมาชิกภายในทั้งหมด',
  } satisfies Record<ContactVisibility, string>,
  contactKind: {
    KKU_EMAIL: 'อีเมล KKU', PERSONAL_EMAIL: 'อีเมลส่วนตัว', PHONE: 'โทรศัพท์', LINE: 'LINE ID', INSTAGRAM: 'Instagram',
    FACEBOOK: 'Facebook', DISCORD: 'Discord', LINKEDIN: 'LinkedIn', GITHUB: 'GitHub', PORTFOLIO: 'Portfolio',
  } satisfies Record<ContactKind, string>,
  role: {
    SUPER_ADMIN: 'ผู้ดูแลระบบสูงสุด', EXECUTIVE: 'คณะกรรมการบริหาร', MEMBER_ADMIN: 'ผู้ดูแลทะเบียนสมาชิก',
    DEPARTMENT_HEAD: 'หัวหน้าฝ่าย', CORE_MEMBER: 'สมาชิกคณะทำงาน', ADVISOR: 'ที่ปรึกษา', ALUMNI: 'ศิษย์เก่า',
  } satisfies Record<RoleCode, string>,
  scope: { ORGANIZATION: 'ทั้งองค์กร', TERM: 'ทั้งวาระ', DEPARTMENT: 'เฉพาะฝ่าย' } satisfies Record<ScopeType, string>,
  proficiency: ['', 'เริ่มต้น', 'พื้นฐาน', 'ปานกลาง', 'ขั้นสูง', 'เชี่ยวชาญ'] as const,
  profileText: {
    about_me: 'เกี่ยวกับฉัน', personal_motto: 'คติประจำตัว', personal_vision: 'วิสัยทัศน์ส่วนตัว',
    club_vision: 'วิสัยทัศน์ต่อชมรม', interests: 'ความสนใจ', experience: 'ประสบการณ์', achievements: 'ผลงาน',
    development_goals: 'เป้าหมายการพัฒนา', working_preferences: 'รูปแบบการทำงานที่ถนัด',
  } satisfies Record<ProfileTextField, string>,
  missing: {
    photo: 'รูปโปรไฟล์', nickname: 'ชื่อเล่น', faculty: 'คณะ', major: 'สาขา', year_of_study: 'ชั้นปี',
    personal_motto: 'คติประจำตัว', personal_vision: 'วิสัยทัศน์ส่วนตัว', club_vision: 'วิสัยทัศน์ต่อชมรม',
    about_me: 'เกี่ยวกับฉัน', contacts: 'ช่องทางติดต่อ', skills: 'ความถนัด',
  } as Record<string, string>,
} as const;

// ── Validators that mirror app.valid_contact() in SQL (unit-tested for parity) ──
const CONTACT_RULES: Record<ContactKind, RegExp[]> = {
  KKU_EMAIL: [/^[a-z0-9._%+_-]+@([a-z0-9-]+\.)*(kku\.ac\.th|kkumail\.com)$/i],
  PERSONAL_EMAIL: [/^[a-z0-9._%+_-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i],
  PHONE: [/^\+?[0-9][0-9-]{5,19}$/],
  LINE: [/^@?[A-Za-z0-9._-]{1,50}$/, /^https:\/\/line\.me\/[A-Za-z0-9/._~?=%-]+$/],
  INSTAGRAM: [/^@?[A-Za-z0-9._]{1,30}$/, /^https:\/\/(www\.)?instagram\.com\/[A-Za-z0-9._]{1,30}\/?$/],
  FACEBOOK: [/^[A-Za-z0-9.]{3,50}$/, /^https:\/\/(www\.|m\.)?facebook\.com\/[A-Za-z0-9./?=_%-]+$/],
  DISCORD: [/^[A-Za-z0-9_.]{2,32}(#[0-9]{4})?$/],
  LINKEDIN: [/^https:\/\/([a-z]{2,3}\.)?linkedin\.com\/(in|company)\/[A-Za-z0-9_%-]+\/?$/],
  GITHUB: [/^[A-Za-z0-9-]{1,39}$/, /^https:\/\/github\.com\/[A-Za-z0-9-]{1,39}\/?$/],
  PORTFOLIO: [/^https:\/\/[A-Za-z0-9.-]+\.[A-Za-z]{2,}(\/[A-Za-z0-9/._~?#=&%+-]*)?$/],
};

export function isValidContact(kind: ContactKind, value: string): boolean {
  if (value !== value.trim() || value.length < 1 || value.length > 500 || /\s/.test(value)) return false;
  return CONTACT_RULES[kind].some((re) => re.test(value));
}

export const CONTACT_HINT: Record<ContactKind, string> = {
  KKU_EMAIL: 'อีเมล @kku.ac.th หรือ @kkumail.com',
  PERSONAL_EMAIL: 'เช่น name@example.com',
  PHONE: 'ตัวเลข เช่น 0812345678 หรือ +66812345678',
  LINE: 'LINE ID หรือลิงก์ https://line.me/…',
  INSTAGRAM: '@username หรือลิงก์ instagram.com',
  FACEBOOK: 'ชื่อผู้ใช้ หรือลิงก์ https://facebook.com/…',
  DISCORD: 'username',
  LINKEDIN: 'ลิงก์ https://linkedin.com/in/…',
  GITHUB: 'username หรือลิงก์ github.com',
  PORTFOLIO: 'ลิงก์ https://…',
};

/** Safe outbound link for a contact (https only, expected host), or null to show as text. */
export function contactHref(kind: ContactKind, value: string): string | null {
  if (!isValidContact(kind, value)) return null;
  switch (kind) {
    case 'KKU_EMAIL':
    case 'PERSONAL_EMAIL':
      return `mailto:${value}`;
    case 'PHONE':
      return `tel:${value}`;
    case 'INSTAGRAM':
      return value.startsWith('https://') ? value : `https://instagram.com/${value.replace(/^@/, '')}`;
    case 'GITHUB':
      return value.startsWith('https://') ? value : `https://github.com/${value}`;
    case 'FACEBOOK':
      return value.startsWith('https://') ? value : `https://facebook.com/${value}`;
    case 'LINE':
      return value.startsWith('https://') ? value : null;
    case 'LINKEDIN':
    case 'PORTFOLIO':
      return value;
    default:
      return null;
  }
}

export function hasPermission(perms: readonly string[] | undefined, code: Permission): boolean {
  return Boolean(perms?.includes(code));
}

export function memberDisplayName(m: { firstNameTh: string; lastNameTh: string; nickname?: string | null; honorific?: string | null }): string {
  const base = `${m.honorific ? m.honorific + ' ' : ''}${m.firstNameTh} ${m.lastNameTh}`;
  return m.nickname ? `${base} (${m.nickname})` : base;
}

/** Spreadsheet formula-injection guard for exported cells. */
export function escapeCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const s = String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

/** Half-open date range helpers ([starts_on, ends_on)). Dates are 'YYYY-MM-DD'. */
export function lastDayOf(endsOnExclusive: string): string {
  const d = new Date(`${endsOnExclusive}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function inRange(date: string, startsOn: string, endsOn: string): boolean {
  return date >= startsOn && date < endsOn;
}

/** Audit-log entity types with Thai labels (audit filter, dashboard activity). */
export const AUDIT_ENTITY_TYPES: { value: string; label: string }[] = [
  { value: 'user_account', label: 'บัญชีผู้ใช้' },
  { value: 'invitation', label: 'คำเชิญ' },
  { value: 'user_role_grant', label: 'การมอบบทบาท' },
  { value: 'member', label: 'สมาชิก' },
  { value: 'member_appointment', label: 'การแต่งตั้ง' },
  { value: 'academic_term', label: 'วาระ' },
  { value: 'department', label: 'ฝ่าย' },
  { value: 'position', label: 'ตำแหน่ง' },
  { value: 'faculty', label: 'คณะ' },
  { value: 'major', label: 'สาขา' },
  { value: 'skill', label: 'ทักษะ' },
  { value: 'skill_category', label: 'หมวดทักษะ' },
  { value: 'import_job', label: 'งานนำเข้า' },
  { value: 'notification_broadcast', label: 'ประกาศแจ้งเตือน' },
  { value: 'push_subscription', label: 'อุปกรณ์รับแจ้งเตือน' },
  { value: 'route', label: 'เส้นทาง API' },
];
export const AUDIT_ENTITY_LABEL: Record<string, string> = Object.fromEntries(AUDIT_ENTITY_TYPES.map((e) => [e.value, e.label]));
