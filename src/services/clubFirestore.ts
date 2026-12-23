import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  FIELD_LIMITS,
  type ActivityItem,
  type ActivityStatus,
  type ActivityType,
  type AnnouncementCategory,
  type AnnouncementItem,
  type ClubDivision,
  type ClubSettings,
  type ImageKey,
  type MemberTaskItem,
  type ProjectCategory,
  type ProjectItem,
  type TaskPriority,
  type TaskStatus,
} from '../types';

function clampText(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function clampUrl(value: string): string {
  const trimmed = value.trim().slice(0, FIELD_LIMITS.URL_MAX);
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`.slice(0, FIELD_LIMITS.URL_MAX);
}

export function formatThaiTimestamp(ts?: Timestamp | string): string {
  if (!ts) return 'เมื่อสักครู่';
  if (typeof ts === 'string') return ts;
  try {
    const date = ts.toDate();
    return new Intl.DateTimeFormat('th-TH', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(date);
  } catch {
    return 'ล่าสุด';
  }
}

function sortByCreatedDesc<T extends { createdAt?: Timestamp | string }>(
  items: T[]
): T[] {
  return [...items].sort((a, b) => {
    const aMs =
      a.createdAt && typeof a.createdAt !== 'string'
        ? a.createdAt.toMillis()
        : 0;
    const bMs =
      b.createdAt && typeof b.createdAt !== 'string'
        ? b.createdAt.toMillis()
        : 0;
    return bMs - aMs;
  });
}

// ── Public One-Time Catalog Reads (Quota-Efficient) ──

export async function fetchPublishedAnnouncements(): Promise<AnnouncementItem[]> {
  const path = 'announcements';
  try {
    const q = query(
      collection(db, path),
      where('isPublished', '==', true),
      limit(30)
    );
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AnnouncementItem, 'id'>),
    }));
    return sortByCreatedDesc(list).sort(
      (a, b) => Number(b.isPinned) - Number(a.isPinned)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPublishedActivities(): Promise<ActivityItem[]> {
  const path = 'activities';
  try {
    const q = query(
      collection(db, path),
      where('isPublished', '==', true),
      limit(30)
    );
    const snap = await getDocs(q);
    return sortByCreatedDesc(
      snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ActivityItem, 'id'>),
      }))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPublishedProjects(): Promise<ProjectItem[]> {
  const path = 'projects';
  try {
    const q = query(
      collection(db, path),
      where('isPublished', '==', true),
      limit(30)
    );
    const snap = await getDocs(q);
    return sortByCreatedDesc(
      snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ProjectItem, 'id'>),
      }))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPublicClubSettings(): Promise<ClubSettings | null> {
  const path = 'clubSettings/public';
  try {
    const snap = await getDoc(doc(db, 'clubSettings', 'public'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      googleFormUrl: String(data.googleFormUrl ?? ''),
      instagramHandle: String(data.instagramHandle ?? '@kkustartup.official'),
      instagramUrl: String(data.instagramUrl ?? ''),
      lineId: String(data.lineId ?? '@kkustartup'),
      lineUrl: String(data.lineUrl ?? ''),
      recruitmentOpen: Boolean(data.recruitmentOpen ?? true),
      recruitmentTerm: String(data.recruitmentTerm ?? 'ภาคการศึกษา 2569'),
      isPublished: Boolean(data.isPublished ?? true),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function checkIsAdminRecord(uid: string): Promise<boolean> {
  const path = `admins/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

// ── Real-Time Member Tasks Subscription (Authenticated Members Only) ──

export function subscribeClubTasks(
  onData: (tasks: MemberTaskItem[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const path = 'memberTasks';
  const q = query(
    collection(db, path),
    where('visibility', '==', 'club'),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const tasks = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<MemberTaskItem, 'id'>),
      }));
      onData(sortByCreatedDesc(tasks));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

// ── Member Task Mutations ──

export interface CreateTaskInput {
  title: string;
  details: string;
  assigneeName: string;
  division: ClubDivision;
  dueDate: string;
  priority: TaskPriority;
  status: Exclude<TaskStatus, 'archived'>;
  progress: number;
  ownerId: string;
}

export async function createMemberTask(input: CreateTaskInput): Promise<void> {
  const path = 'memberTasks';
  const progress = Math.max(0, Math.min(100, Math.round(input.progress)));
  try {
    await addDoc(collection(db, path), {
      title: clampText(input.title, FIELD_LIMITS.TASK_TITLE),
      details: clampText(input.details, FIELD_LIMITS.TASK_DETAILS),
      assigneeName: clampText(input.assigneeName, FIELD_LIMITS.ASSIGNEE_NAME),
      division: input.division,
      dueDate: clampText(input.dueDate, FIELD_LIMITS.DUE_DATE),
      priority: input.priority,
      status: input.status,
      progress,
      visibility: 'club',
      ownerId: input.ownerId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMemberTaskStatus(
  taskId: string,
  status: TaskStatus,
  progress: number
): Promise<void> {
  const path = `memberTasks/${taskId}`;
  const boundedProgress = Math.max(0, Math.min(100, Math.round(progress)));
  try {
    await updateDoc(doc(db, 'memberTasks', taskId), {
      status,
      progress: boundedProgress,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface UpdateTaskFullInput {
  title: string;
  details: string;
  assigneeName: string;
  division: ClubDivision;
  dueDate: string;
  priority: TaskPriority;
  status: TaskStatus;
  progress: number;
}

export async function updateMemberTaskFull(
  taskId: string,
  input: UpdateTaskFullInput
): Promise<void> {
  const path = `memberTasks/${taskId}`;
  const boundedProgress = Math.max(0, Math.min(100, Math.round(input.progress)));
  try {
    await updateDoc(doc(db, 'memberTasks', taskId), {
      title: clampText(input.title, FIELD_LIMITS.TASK_TITLE),
      details: clampText(input.details, FIELD_LIMITS.TASK_DETAILS),
      assigneeName: clampText(input.assigneeName, FIELD_LIMITS.ASSIGNEE_NAME),
      division: input.division,
      dueDate: clampText(input.dueDate, FIELD_LIMITS.DUE_DATE),
      priority: input.priority,
      status: input.status,
      progress: boundedProgress,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMemberTask(taskId: string): Promise<void> {
  const path = `memberTasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'memberTasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ── Announcement Mutations ──

export interface CreateAnnouncementInput {
  title: string;
  content: string;
  category: AnnouncementCategory;
  isPinned: boolean;
  authorId: string;
  authorName: string;
}

export async function createAnnouncement(
  input: CreateAnnouncementInput
): Promise<void> {
  const path = 'announcements';
  try {
    await addDoc(collection(db, path), {
      title: clampText(input.title, FIELD_LIMITS.ANNOUNCEMENT_TITLE),
      content: clampText(input.content, FIELD_LIMITS.ANNOUNCEMENT_CONTENT),
      category: input.category,
      isPinned: Boolean(input.isPinned),
      isPublished: true,
      authorId: input.authorId,
      authorName: clampText(input.authorName, FIELD_LIMITS.AUTHOR_NAME),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteAnnouncement(id: string): Promise<void> {
  const path = `announcements/${id}`;
  try {
    await deleteDoc(doc(db, 'announcements', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ── Activity Mutations ──

export interface CreateActivityInput {
  title: string;
  description: string;
  scheduleText: string;
  location: string;
  activityType: ActivityType;
  status: ActivityStatus;
  imageKey: ImageKey;
  registrationUrl: string;
  authorId: string;
}

export async function createActivity(input: CreateActivityInput): Promise<void> {
  const path = 'activities';
  try {
    await addDoc(collection(db, path), {
      title: clampText(input.title, FIELD_LIMITS.ACTIVITY_TITLE),
      description: clampText(input.description, FIELD_LIMITS.ACTIVITY_DESCRIPTION),
      scheduleText: clampText(input.scheduleText, FIELD_LIMITS.ACTIVITY_SCHEDULE),
      location: clampText(input.location, FIELD_LIMITS.ACTIVITY_LOCATION),
      activityType: input.activityType,
      status: input.status,
      imageKey: input.imageKey,
      registrationUrl: clampUrl(input.registrationUrl),
      isPublished: true,
      authorId: input.authorId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteActivity(id: string): Promise<void> {
  const path = `activities/${id}`;
  try {
    await deleteDoc(doc(db, 'activities', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ── Project Mutations ──

export interface CreateProjectInput {
  title: string;
  tagline: string;
  description: string;
  category: ProjectCategory;
  teamName: string;
  academicYear: string;
  imageKey: ImageKey;
  demoUrl: string;
  authorId: string;
}

export async function createProject(input: CreateProjectInput): Promise<void> {
  const path = 'projects';
  try {
    await addDoc(collection(db, path), {
      title: clampText(input.title, FIELD_LIMITS.PROJECT_TITLE),
      tagline: clampText(input.tagline, FIELD_LIMITS.PROJECT_TAGLINE),
      description: clampText(input.description, FIELD_LIMITS.PROJECT_DESCRIPTION),
      category: input.category,
      teamName: clampText(input.teamName, FIELD_LIMITS.TEAM_NAME),
      academicYear: clampText(input.academicYear, FIELD_LIMITS.ACADEMIC_YEAR),
      imageKey: input.imageKey,
      demoUrl: clampUrl(input.demoUrl),
      isPublished: true,
      authorId: input.authorId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteProject(id: string): Promise<void> {
  const path = `projects/${id}`;
  try {
    await deleteDoc(doc(db, 'projects', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ── Club Settings Mutation (Admin Only) ──

export async function saveClubSettings(
  settings: ClubSettings,
  uid: string
): Promise<void> {
  const path = 'clubSettings/public';
  try {
    await setDoc(doc(db, 'clubSettings', 'public'), {
      googleFormUrl: clampUrl(settings.googleFormUrl),
      instagramHandle: clampText(
        settings.instagramHandle || '@kkustartup.official',
        FIELD_LIMITS.HANDLE_MAX
      ),
      instagramUrl: clampUrl(settings.instagramUrl),
      lineId: clampText(settings.lineId || '@kkustartup', FIELD_LIMITS.HANDLE_MAX),
      lineUrl: clampUrl(settings.lineUrl),
      recruitmentOpen: Boolean(settings.recruitmentOpen),
      recruitmentTerm: clampText(
        settings.recruitmentTerm || 'ภาคการศึกษา 2569',
        FIELD_LIMITS.HANDLE_MAX
      ),
      isPublished: true,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
