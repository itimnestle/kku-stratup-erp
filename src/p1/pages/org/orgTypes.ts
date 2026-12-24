import type { AppointmentStatus, TermStatus, Tier } from '../../../shared/p1';
import type { Term } from '../../types';

/**
 * Response shapes for the organization and dashboard endpoints (server/p1/routes/organization.ts,
 * directory.ts → app.org_chart / app.dashboard in 013_p1_read_models.sql). Keys arrive camelCased.
 */

export interface ChartNode {
  appointmentId: string;
  memberId: string;
  name: string;
  nickname: string | null;
  hasPhoto: boolean;
  positionCode: string;
  positionTh: string;
  positionEn: string;
  tier: Tier;
  departmentCode: string | null;
  isPrimary: boolean;
  status: AppointmentStatus;
  reportsTo: string | null;
  startsOn: string;
  endsOn: string;
}

export interface ChartVacancy {
  positionCode: string;
  positionTh: string;
  tier: Tier;
  departmentCode: string | null;
  openSeats: number;
}

export interface ChartDepartment {
  id: string;
  code: string;
  nameTh: string;
  nameEn: string;
}

export interface OrgChart {
  term: { id: string; code: string; nameTh: string; status: TermStatus; startsOn: string; endsOn: string } | null;
  asOf?: string;
  nodes: ChartNode[];
  vacancies: ChartVacancy[];
  departments: ChartDepartment[];
  /** null when the caller cannot read the member registry for that term. */
  unassigned?: { memberId: string; name: string; nickname: string | null }[] | null;
}

export type DashboardScope = 'ORGANIZATION' | 'TERM' | 'DEPARTMENT' | 'AGGREGATE';

export interface DashboardFull {
  term: { id: string; code: string; nameTh: string; status: TermStatus };
  scope: DashboardScope;
  asOf: string;
  isHistorical: boolean;
  coreTeamActive: number;
  /** null in DEPARTMENT scope. */
  advisorsActive: number | null;
  departmentsActive: number;
  departmentsTotal: number;
  positionsFilled: number;
  positionTypesTotal: number;
  byDepartment: { code: string; nameTh: string; members: number; primaryMembers: number }[];
  byFaculty: { facultyTh: string; members: number }[];
  byYear: { year: string; members: number }[];
  topSkills: { nameTh: string; nameEn: string; members: number }[];
  vacancies: { positionTh: string; positionCode: string }[];
  /** null in AGGREGATE scope. */
  profileCompletion: { average: number; complete: number; members: number } | null;
  /** null without audit.read. */
  recentActivity: { eventAt: string; action: string; entityType: string; outcome: string }[] | null;
}

export type DashboardData = DashboardFull | { term: null; scope: null };

export interface TermsResponse {
  terms: (Term & { version: number })[];
  canManage: boolean;
  /** Business date (Asia/Bangkok) from app.today(). */
  today: string;
}

export interface Department {
  id: string;
  code: string;
  nameTh: string;
  nameEn: string;
  descriptionTh: string | null;
  descriptionEn: string | null;
  sortOrder: number;
  isActive: boolean;
}

export interface DepartmentsResponse {
  departments: Department[];
  chart: OrgChart;
  canManage: boolean;
}

export interface Position {
  id: string;
  code: string;
  nameTh: string;
  nameEn: string;
  tier: Tier;
  departmentId: string | null;
  departmentCode: string | null;
  departmentTh: string | null;
  descriptionTh: string | null;
  descriptionEn: string | null;
  maxConcurrentHolders: number | null;
  sortOrder: number;
  isActive: boolean;
}

export interface PositionsResponse {
  positions: Position[];
  canManage: boolean;
}

export interface Appointment {
  id: string;
  memberId: string;
  termId: string;
  positionId: string;
  reportsToAppointmentId: string | null;
  startsOn: string;
  endsOn: string;
  status: AppointmentStatus;
  isPrimary: boolean;
  appointmentNote: string | null;
  endedReason: string | null;
  version: number;
  activatedAt: string | null;
  positionCode: string;
  positionTh: string;
  tier: Tier;
  departmentCode: string | null;
  departmentTh: string | null;
  /** null when the member row is hidden from the caller. */
  firstNameTh: string | null;
  lastNameTh: string | null;
  nickname: string | null;
  memberCode: string | null;
  termCode: string;
  termStatus: TermStatus;
}

export interface AppointmentsResponse {
  appointments: Appointment[];
  canManage: boolean;
}

export interface TransferResult {
  oldId: string;
  newId: string;
  grantsRevoked: number;
  subordinatesToReview: number;
}

export interface CloseTermResult {
  appointmentsClosed: number;
  appointmentsCancelled: number;
  grantsRevoked: number;
  endsOn: string;
}
