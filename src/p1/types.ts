import type {
  AccountStatus,
  AppointmentStatus,
  ContactKind,
  ContactVisibility,
  MemberStatus,
  MemberType,
  Permission,
  RoleCode,
  ScopeType,
  TermStatus,
  Tier,
  Visibility,
} from '../shared/p1';

/** Shapes returned by /api/v1 (camelCase; dates are 'YYYY-MM-DD', timestamps ISO strings). */

export interface SessionData {
  account: { status: AccountStatus | 'DENIED'; linked?: boolean; reason?: 'EMAIL_NOT_VERIFIED' | 'NOT_INVITED' };
  access: {
    active: boolean;
    account: { status: AccountStatus; memberId: string | null; isBootstrapOperator: boolean; version: number } | null;
    grants: { role: RoleCode; scopeType: ScopeType; termId: string | null; departmentId: string | null }[];
    permissions: Permission[];
    orgPermissions: Permission[];
  };
  member: {
    id: string;
    memberCode: string;
    firstNameTh: string;
    lastNameTh: string;
    nickname: string | null;
    honorific: string | null;
    status: MemberStatus;
    memberType: MemberType;
    hasPhoto: boolean;
  } | null;
  currentTerm: Term | null;
}

export interface Term {
  id: string;
  code: string;
  nameTh: string;
  nameEn: string;
  startsOn: string;
  endsOn: string;
  status: TermStatus;
  closedAt?: string | null;
  version?: number;
}

export interface MemberListItem {
  id: string;
  memberCode: string;
  firstNameTh: string;
  lastNameTh: string;
  firstNameEn: string | null;
  lastNameEn: string | null;
  nickname: string | null;
  honorific: string | null;
  memberType: MemberType;
  status: MemberStatus;
  version: number;
  hasPhoto: boolean;
  facultyTh: string | null;
  majorTh: string | null;
  yearOfStudy: number | null;
  positionCode: string | null;
  positionTh: string | null;
  tier: Tier | null;
  departmentCode: string | null;
  departmentTh: string | null;
  appointmentStatus: AppointmentStatus | null;
  completion: number;
}

export interface Contact {
  id?: string;
  kind: ContactKind;
  value: string;
  visibility: ContactVisibility;
  isPrimary: boolean;
  version?: number;
}

export interface MemberSkill {
  skillId: string;
  code: string;
  nameTh: string;
  nameEn: string;
  categoryCode: string;
  categoryTh: string;
  proficiency: number;
  yearsExperience: number | null;
  evidenceUrl: string | null;
  note: string | null;
  verificationStatus: 'SELF_REPORTED' | 'VERIFIED';
  verifiedAt: string | null;
  updatedAt: string;
}

export interface MemberAppointmentRow {
  id: string;
  termId: string;
  termCode: string;
  termTh: string;
  termStatus: TermStatus;
  positionCode: string;
  positionTh: string;
  positionEn: string;
  tier: Tier;
  departmentCode: string | null;
  departmentTh: string | null;
  startsOn: string;
  endsOn: string;
  status: AppointmentStatus;
  isPrimary: boolean;
  reportsToAppointmentId: string | null;
  endedReason: string | null;
  version: number;
}

export interface MemberDetail {
  member: {
    id: string;
    memberCode: string;
    firstNameTh: string;
    lastNameTh: string;
    firstNameEn: string | null;
    lastNameEn: string | null;
    nickname: string | null;
    honorific: string | null;
    memberType: MemberType;
    status: MemberStatus;
    joinedOn: string | null;
    archivedAt: string | null;
    version: number;
    createdAt: string;
    updatedAt: string;
  };
  profile: {
    hasPhoto: boolean;
    aboutMe: string | null;
    personalMotto: string | null;
    personalVision: string | null;
    clubVision: string | null;
    interests: string | null;
    experience: string | null;
    achievements: string | null;
    developmentGoals: string | null;
    workingPreferences: string | null;
    identityVisibility: Visibility;
    photoVisibility: Visibility;
    skillsVisibility: Visibility;
    academicVisibility: Visibility;
    version: number;
  } | null;
  academic: {
    facultyId: string | null;
    majorId: string | null;
    degreeLevel: string | null;
    yearOfStudy: number | null;
    admissionYear: number | null;
    facultyTh: string | null;
    facultyEn: string | null;
    majorTh: string | null;
    majorEn: string | null;
  } | null;
  private: { studentId: string | null; internalNote: string | null } | null;
  contacts: Contact[];
  skills: MemberSkill[];
  appointments: MemberAppointmentRow[];
  account: { status: AccountStatus; emailNormalized: string | null; verifiedAt: string | null; lastSeenAt: string | null } | null;
  completion: { percent: number; missing: string[] } | null;
  isSelf: boolean;
  can: { update: boolean; archive: boolean; verifySkills: boolean; editPrivate: boolean; audit: boolean };
}
