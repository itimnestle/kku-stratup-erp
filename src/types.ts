import type { Timestamp } from 'firebase/firestore';

export type AnnouncementCategory = 'ทั่วไป' | 'รับสมัคร' | 'กิจกรรม' | 'ด่วน';
export type ActivityType = 'เวิร์กชอป' | 'แฮกกาธอน' | 'Pitching' | 'มีตติ้ง';
export type ActivityStatus = 'เปิดลงทะเบียน' | 'เร็วๆ นี้' | 'เสร็จสิ้น';
export type ProjectCategory =
  | 'AgriTech'
  | 'EdTech'
  | 'Campus App'
  | 'HealthTech'
  | 'Business Model'
  | 'อื่น ๆ';
export type ImageKey =
  | 'workspace'
  | 'pitch'
  | 'agritech'
  | 'campus'
  | 'hackathon'
  | 'none';
export type ClubDivision =
  | 'Tech & Dev'
  | 'Design & Creative'
  | 'Marketing & PR'
  | 'Business & Pitch'
  | 'Operations';
export type TaskPriority = 'high' | 'medium' | 'low';
export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'done' | 'archived';

// Validation constants synchronized verbatim with firebase-blueprint.json & firestore.rules
export const FIELD_LIMITS = {
  ANNOUNCEMENT_TITLE: 140,
  ANNOUNCEMENT_CONTENT: 2000,
  AUTHOR_NAME: 80,
  ACTIVITY_TITLE: 140,
  ACTIVITY_DESCRIPTION: 1200,
  ACTIVITY_SCHEDULE: 120,
  ACTIVITY_LOCATION: 120,
  URL_MAX: 500,
  PROJECT_TITLE: 120,
  PROJECT_TAGLINE: 220,
  PROJECT_DESCRIPTION: 1500,
  TEAM_NAME: 80,
  ACADEMIC_YEAR: 20,
  TASK_TITLE: 140,
  TASK_DETAILS: 1000,
  ASSIGNEE_NAME: 80,
  DUE_DATE: 40,
  HANDLE_MAX: 80,
} as const;

export const ANNOUNCEMENT_CATEGORIES: AnnouncementCategory[] = [
  'ทั่วไป',
  'รับสมัคร',
  'กิจกรรม',
  'ด่วน',
];

export const ACTIVITY_TYPES: ActivityType[] = [
  'เวิร์กชอป',
  'แฮกกาธอน',
  'Pitching',
  'มีตติ้ง',
];

export const ACTIVITY_STATUSES: ActivityStatus[] = [
  'เปิดลงทะเบียน',
  'เร็วๆ นี้',
  'เสร็จสิ้น',
];

export const PROJECT_CATEGORIES: ProjectCategory[] = [
  'AgriTech',
  'Campus App',
  'EdTech',
  'HealthTech',
  'Business Model',
  'อื่น ๆ',
];

export const CLUB_DIVISIONS: ClubDivision[] = [
  'Tech & Dev',
  'Design & Creative',
  'Marketing & PR',
  'Business & Pitch',
  'Operations',
];

export const TASK_STATUS_META: Record<
  TaskStatus,
  { label: string; shortLabel: string; dotColor: string; textColor: string }
> = {
  todo: {
    label: 'รอดำเนินการ',
    shortLabel: 'รอเริ่ม',
    dotColor: 'bg-neutral-400',
    textColor: 'text-neutral-600',
  },
  in_progress: {
    label: 'กำลังทำ',
    shortLabel: 'กำลังทำ',
    dotColor: 'bg-[#B91C26]',
    textColor: 'text-[#B91C26]',
  },
  review: {
    label: 'รอตรวจ',
    shortLabel: 'รอตรวจ',
    dotColor: 'bg-amber-600',
    textColor: 'text-amber-700',
  },
  done: {
    label: 'เสร็จแล้ว',
    shortLabel: 'เสร็จแล้ว',
    dotColor: 'bg-emerald-600',
    textColor: 'text-emerald-700',
  },
  archived: {
    label: 'ปิดงานแล้ว',
    shortLabel: 'ปิดงาน',
    dotColor: 'bg-neutral-500',
    textColor: 'text-neutral-500',
  },
};

export const TASK_PRIORITY_META: Record<
  TaskPriority,
  { label: string; textColor: string }
> = {
  high: { label: 'เร่งด่วน', textColor: 'text-[#B91C26]' },
  medium: { label: 'ปกติ', textColor: 'text-[#1A1617]' },
  low: { label: 'ทั่วไป', textColor: 'text-[#625A5C]' },
};

export interface AnnouncementItem {
  id: string;
  title: string;
  content: string;
  category: AnnouncementCategory;
  isPinned: boolean;
  isPublished: boolean;
  authorId: string;
  authorName: string;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
  isSample?: boolean;
}

export interface ActivityItem {
  id: string;
  title: string;
  description: string;
  scheduleText: string;
  location: string;
  activityType: ActivityType;
  status: ActivityStatus;
  imageKey: ImageKey;
  registrationUrl: string;
  isPublished: boolean;
  authorId: string;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
  isSample?: boolean;
}

export interface ProjectItem {
  id: string;
  title: string;
  tagline: string;
  description: string;
  category: ProjectCategory;
  teamName: string;
  academicYear: string;
  imageKey: ImageKey;
  demoUrl: string;
  isPublished: boolean;
  authorId: string;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
  isSample?: boolean;
}

export interface MemberTaskItem {
  id: string;
  title: string;
  details: string;
  assigneeName: string;
  division: ClubDivision;
  dueDate: string;
  priority: TaskPriority;
  status: TaskStatus;
  progress: number;
  visibility: 'club';
  ownerId: string;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
  isSample?: boolean;
}

export interface ClubSettings {
  googleFormUrl: string;
  instagramHandle: string;
  instagramUrl: string;
  lineId: string;
  lineUrl: string;
  recruitmentOpen: boolean;
  recruitmentTerm: string;
  isPublished: boolean;
}
