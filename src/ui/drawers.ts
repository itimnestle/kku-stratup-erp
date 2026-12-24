import {
  CalendarDays,
  FolderOpen,
  House,
  ListChecks,
  Megaphone,
  Package,
  Rocket,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

import type { DrawerCounts } from '../shared/erp';

/** A destination in the app: its pictogram, label, and the waiting-count it carries. */
export interface Drawer {
  path: string;
  label: string;
  memberLabel?: string;
  icon: LucideIcon;
  group: 'top' | 'daily' | 'resources' | 'people';
  /** Key in DrawerCounts shown beside this destination. */
  count?: keyof DrawerCounts;
}

export const DRAWERS: Drawer[] = [
  { path: '/', label: 'ภาพรวม', icon: House, group: 'top' },
  { path: '/tasks', label: 'งาน', icon: ListChecks, group: 'daily', count: 'tasks' },
  { path: '/events', label: 'กิจกรรม', icon: CalendarDays, group: 'daily' },
  { path: '/announcements', label: 'ประกาศ', icon: Megaphone, group: 'daily' },
  { path: '/finance', label: 'การเงิน', memberLabel: 'ใบเบิกของฉัน', icon: Wallet, group: 'resources', count: 'finance' },
  { path: '/assets', label: 'ครุภัณฑ์', icon: Package, group: 'resources', count: 'assets' },
  { path: '/documents', label: 'เอกสาร', icon: FolderOpen, group: 'resources' },
  { path: '/members', label: 'สมาชิก', icon: Users, group: 'people', count: 'members' },
  { path: '/teams', label: 'ทีมสตาร์ทอัพ', icon: Rocket, group: 'people' },
];

export function drawerFor(path: string): Drawer {
  if (path === '/') return DRAWERS[0];
  return DRAWERS.find((d) => d.path !== '/' && path.startsWith(d.path)) ?? DRAWERS[0];
}
