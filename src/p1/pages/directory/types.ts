import type { ContactKind, ContactVisibility, DegreeLevel, MemberStatus, MemberType, Tier } from '../../../shared/p1';

/** Shapes of the directory / catalog endpoints (server/p1/routes/directory.ts, app.directory_card). */

export interface DirectorySkill {
  skillId: string;
  nameTh: string;
  nameEn: string;
  categoryCode: string;
  proficiency: number;
  verified: boolean;
}

export interface DirectoryContact {
  kind: ContactKind;
  value: string;
  visibility: ContactVisibility;
}

/** Only what the member chose to show: `academic`, `skills` and `identity` are absent when hidden. */
export interface DirectoryCard {
  /** Only on the single-profile response: whether the registry record is inside your scope. */
  canOpenRecord?: boolean;
  id: string;
  memberCode: string;
  firstNameTh: string;
  lastNameTh: string;
  firstNameEn: string | null;
  lastNameEn: string | null;
  nickname: string | null;
  honorific: string | null;
  memberType: MemberType;
  /** ACTIVE or ALUMNI: only those two are listed (migration 021). */
  status?: MemberStatus;
  hasPhoto: boolean;
  position: {
    code: string;
    nameTh: string;
    nameEn: string;
    tier: Tier;
    departmentCode: string | null;
    departmentTh: string | null;
  } | null;
  academic?: {
    facultyTh: string | null;
    facultyEn: string | null;
    majorTh: string | null;
    majorEn: string | null;
    yearOfStudy: number | null;
  };
  skills?: DirectorySkill[];
  contacts: DirectoryContact[];
  identity?: {
    aboutMe: string | null;
    personalMotto: string | null;
    personalVision: string | null;
    clubVision: string | null;
    interests: string | null;
  };
}

export interface SkillCategory {
  id: string;
  code: string;
  nameTh: string;
  nameEn: string;
  sortOrder: number;
  isActive: boolean;
}

export interface SkillItem {
  id: string;
  categoryId: string;
  code: string;
  nameTh: string;
  nameEn: string;
  description: string | null;
  isActive: boolean;
  listedCount: number;
}

export interface SkillCatalog {
  categories: SkillCategory[];
  skills: SkillItem[];
  canManage: boolean;
}

export interface Faculty {
  id: string;
  code: string;
  nameTh: string;
  nameEn: string;
  sortOrder: number;
  isActive: boolean;
}

export interface Major {
  id: string;
  facultyId: string;
  code: string;
  nameTh: string;
  nameEn: string;
  degreeLevel: DegreeLevel | null;
  sortOrder: number;
  isActive: boolean;
}

export interface Academics {
  faculties: Faculty[];
  majors: Major[];
  canManage: boolean;
}

export interface Department {
  id: string;
  code: string;
  nameTh: string;
  nameEn: string;
  sortOrder: number;
  isActive: boolean;
}

export const isAdvisorType = (t: MemberType) => t === 'FACULTY_ADVISOR' || t === 'ALUMNI_ADVISOR';
export const isAlumni = (c: Pick<DirectoryCard, 'status' | 'memberType'>) => c.status === 'ALUMNI' || c.memberType === 'ALUMNI';

/** "ชื่อ นามสกุล" with honorific; nickname is shown separately on cards. */
export function cardName(c: Pick<DirectoryCard, 'firstNameTh' | 'lastNameTh' | 'honorific'>): string {
  return `${c.honorific ? c.honorific + ' ' : ''}${c.firstNameTh} ${c.lastNameTh}`;
}
