import type { AccountStatus, Permission, RoleCode, ScopeType } from '../../../shared/p1';

/** Shapes of server/p1/routes/admin.ts and imports.ts (camelCase, nested jsonb keys too). */

export interface AccountGrant {
  id: string;
  roleCode: RoleCode;
  roleTh: string;
  scopeType: ScopeType;
  termId: string | null;
  departmentId: string | null;
  departmentCode: string | null;
  expiresAt: string | null;
  version: number;
}

export interface AccountRow {
  userId: string;
  email: string | null;
  status: AccountStatus;
  memberId: string | null;
  isBootstrapOperator: boolean;
  statusReason: string | null;
  verifiedAt: string | null;
  lastSeenAt: string | null;
  createdAt: string;
  version: number;
  memberCode: string | null;
  firstNameTh: string | null;
  lastNameTh: string | null;
  nickname: string | null;
  grants: AccountGrant[];
}

export type InvitationStatus = 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED';

export interface InvitationRow {
  id: string;
  memberId: string | null;
  email: string;
  status: InvitationStatus;
  expiresAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  memberCode: string | null;
  firstNameTh: string | null;
  lastNameTh: string | null;
  nickname: string | null;
}

export interface CreatedInvitation {
  id: string;
  expiresAt: string;
  link: string;
}

export type ScopeRule = 'GRANT' | 'SELF' | 'INTERNAL' | 'AGGREGATE';

export interface RoleRow {
  id: string;
  code: RoleCode;
  nameTh: string;
  nameEn: string;
  description: string | null;
  isActive: boolean;
  permissions: { code: Permission; scopeRule: ScopeRule }[];
}

export interface RolesData {
  roles: RoleRow[];
  permissions: { code: Permission; description: string | null }[];
  canGrant: boolean;
}

export interface GrantRow {
  id: string;
  userId: string;
  email: string | null;
  roleCode: RoleCode;
  roleTh: string;
  scopeType: ScopeType;
  termId: string | null;
  termCode: string | null;
  departmentId: string | null;
  departmentCode: string | null;
  appointmentId: string | null;
  startsAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
  reason: string | null;
  revokeReason: string | null;
  version: number;
  firstNameTh: string | null;
  lastNameTh: string | null;
  nickname: string | null;
}

export interface AuditRow {
  id: string;
  eventAt: string;
  actorUserId: string | null;
  actorEmail: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  termId: string | null;
  departmentId: string | null;
  outcome: 'SUCCESS' | 'DENIED' | 'FAILED';
  requestId: string | null;
  reason: string | null;
  metadata: unknown;
}

export interface RowIssue {
  row: number;
  field: string;
  message: string;
}

export type ImportMode = 'CREATE_ONLY' | 'UPDATE';
export type ImportStatus = 'VALIDATED' | 'COMMITTING' | 'COMPLETED' | 'FAILED' | 'EXPIRED';

export interface ImportPreview {
  job: { id: string; status: ImportStatus; reused: boolean };
  mode: ImportMode;
  rowCount: number;
  validCount: number;
  errorCount: number;
  errors: RowIssue[];
  warnings: RowIssue[];
  unknownColumns: string[];
  /** Column key → Thai header, so issues name the column the user sees in the file. */
  columnLabels?: Record<string, string>;
}

export interface ImportCommitResult {
  status: string;
  created?: number;
  updated?: number;
  repeated: boolean;
}

export interface ImportJob {
  id: string;
  mode: ImportMode;
  status: ImportStatus;
  rowCount: number;
  validCount: number;
  errorCount: number;
  summary: {
    errors?: RowIssue[];
    warnings?: RowIssue[];
    unknownColumns?: string[];
    created?: number;
    updated?: number;
    errorCode?: string;
  } | null;
  createdAt: string;
  committedAt: string | null;
  expiresAt: string | null;
}

/** Member search result used by pickers (subset of GET /members rows). */
export interface PickedMember {
  id: string;
  memberCode: string;
  firstNameTh: string;
  lastNameTh: string;
  nickname: string | null;
  honorific: string | null;
  status: string;
  memberType: string;
}

export function personName(r: { firstNameTh: string | null; lastNameTh: string | null; nickname?: string | null }): string | null {
  if (!r.firstNameTh) return null;
  return `${r.firstNameTh} ${r.lastNameTh ?? ''}`.trim() + (r.nickname ? ` (${r.nickname})` : '');
}
