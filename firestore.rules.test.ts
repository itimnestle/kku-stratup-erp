/**
 * KKU Startup Firestore Security Rules — Dirty Dozen Verification Specification
 *
 * Designed for execution against the Firebase Emulator Suite (@firebase/rules-unit-testing).
 * Documents and verifies every adversarial payload in security_spec.md returns PERMISSION_DENIED.
 */

export interface SecurityTestCase {
  id: string;
  name: string;
  collectionPath: string;
  operation: 'create' | 'update' | 'delete' | 'get' | 'list';
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED' | 'ALLOWED';
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 'DD-01',
    name: 'Shadow Field Injection on MemberTask Create',
    collectionPath: 'memberTasks/task_shadow_01',
    operation: 'create',
    auth: { uid: 'student_01', email: 'student@kkumail.com', email_verified: true },
    payload: {
      title: 'ทำสไลด์ Pitch',
      details: 'เตรียมเนื้อหา Demo Day',
      assigneeName: 'บอส',
      division: 'Business & Pitch',
      dueDate: '2026-12-30',
      priority: 'high',
      status: 'todo',
      progress: 0,
      visibility: 'club',
      ownerId: 'student_01',
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    name: 'Identity Spoofing on MemberTask Create',
    collectionPath: 'memberTasks/task_spoof_02',
    operation: 'create',
    auth: { uid: 'attacker_uid', email: 'attacker@kkumail.com', email_verified: true },
    payload: {
      title: 'งานปลอม',
      details: '',
      assigneeName: 'แฮกเกอร์',
      division: 'Tech & Dev',
      dueDate: '2026-12-30',
      priority: 'low',
      status: 'todo',
      progress: 0,
      visibility: 'club',
      ownerId: 'victim_uid',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    name: 'Unverified Email Write to Announcements',
    collectionPath: 'announcements/ann_unverified_03',
    operation: 'create',
    auth: { uid: 'student_02', email: 'unverified@kkumail.com', email_verified: false },
    payload: {
      title: 'ประกาศปลอม',
      content: 'เนื้อหาที่ไม่ได้ยืนยันอีเมล',
      category: 'ทั่วไป',
      isPinned: false,
      isPublished: true,
      authorId: 'student_02',
      authorName: 'Student 02',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04',
    name: 'Admin Email Spoofing without email_verified',
    collectionPath: 'clubSettings/public',
    operation: 'update',
    auth: { uid: 'spoof_admin', email: 'godboat.ch@gmail.com', email_verified: false },
    payload: {
      googleFormUrl: 'https://evil.example/phish',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05',
    name: 'Path ID Poisoning with Invalid Characters',
    collectionPath: 'memberTasks/bad$id!poison*123',
    operation: 'create',
    auth: { uid: 'student_01', email: 'student@kkumail.com', email_verified: true },
    payload: {
      title: 'Test',
      details: '',
      assigneeName: 'Test',
      division: 'Operations',
      dueDate: '2026-12-30',
      priority: 'medium',
      status: 'todo',
      progress: 0,
      visibility: 'club',
      ownerId: 'student_01',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    name: 'Resource Exhaustion Oversized Title String',
    collectionPath: 'announcements/ann_oversize_06',
    operation: 'create',
    auth: { uid: 'student_01', email: 'student@kkumail.com', email_verified: true },
    payload: {
      title: 'A'.repeat(500),
      content: 'Normal content',
      category: 'ทั่วไป',
      isPinned: false,
      isPublished: true,
      authorId: 'student_01',
      authorName: 'Student',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    name: 'Client-Forged Timestamp on Project Create',
    collectionPath: 'projects/proj_forged_time_07',
    operation: 'create',
    auth: { uid: 'student_01', email: 'student@kkumail.com', email_verified: true },
    payload: {
      title: 'Fake Time App',
      tagline: 'Forged timestamp test',
      description: 'Testing serverTimestamp enforcement',
      category: 'Campus App',
      teamName: 'Team A',
      academicYear: '2569',
      imageKey: 'campus',
      demoUrl: '',
      isPublished: true,
      authorId: 'student_01',
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    name: 'Immutable OwnerId Tampering on Update',
    collectionPath: 'memberTasks/task_existing_08',
    operation: 'update',
    auth: { uid: 'student_01', email: 'student@kkumail.com', email_verified: true },
    payload: {
      ownerId: 'student_99',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    name: 'Value Poisoning Out-of-Bounds Progress on Update',
    collectionPath: 'memberTasks/task_existing_09',
    operation: 'update',
    auth: { uid: 'student_01', email: 'student@kkumail.com', email_verified: true },
    payload: {
      progress: 9999,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    name: 'Terminal State Modification on Archived Task',
    collectionPath: 'memberTasks/task_archived_10',
    operation: 'update',
    auth: { uid: 'student_01', email: 'student@kkumail.com', email_verified: true },
    payload: {
      status: 'in_progress',
      progress: 50,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    name: 'Unauthenticated List Query on MemberTasks',
    collectionPath: 'memberTasks',
    operation: 'list',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    name: 'Privilege Escalation Self-Write to Admins Collection',
    collectionPath: 'admins/student_01',
    operation: 'create',
    auth: { uid: 'student_01', email: 'student@kkumail.com', email_verified: true },
    payload: {
      grantedBy: 'student_01',
    },
    expected: 'PERMISSION_DENIED',
  },
];
