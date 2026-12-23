import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Archive,
  Check,
  Edit3,
  LogIn,
  LogOut,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  CLUB_DIVISIONS,
  FIELD_LIMITS,
  TASK_PRIORITY_META,
  TASK_STATUS_META,
  type ClubDivision,
  type MemberTaskItem,
  type TaskPriority,
  type TaskStatus,
} from '../types';

interface WorkTrackerSectionProps {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  tasks: MemberTaskItem[];
  loadingTasks: boolean;
  isSampleMode: boolean;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onCreateTask: (input: {
    title: string;
    details: string;
    assigneeName: string;
    division: ClubDivision;
    dueDate: string;
    priority: TaskPriority;
    status: Exclude<TaskStatus, 'archived'>;
    progress: number;
  }) => Promise<void>;
  onQuickStatusChange: (
    taskId: string,
    status: TaskStatus,
    progress: number
  ) => Promise<void>;
  onUpdateTaskFull: (
    taskId: string,
    input: {
      title: string;
      details: string;
      assigneeName: string;
      division: ClubDivision;
      dueDate: string;
      priority: TaskPriority;
      status: TaskStatus;
      progress: number;
    }
  ) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onSeedStarterTasks: () => Promise<void>;
}

type ViewMode = 'by_member' | 'board' | 'table';

const ACTIVE_STATUS_ORDER: Exclude<TaskStatus, 'archived'>[] = [
  'todo',
  'in_progress',
  'review',
  'done',
];

function defaultProgressForStatus(status: TaskStatus): number {
  switch (status) {
    case 'todo':
      return 0;
    case 'in_progress':
      return 50;
    case 'review':
      return 85;
    case 'done':
    case 'archived':
      return 100;
  }
}

export function WorkTrackerSection({
  user,
  authReady,
  isAdmin,
  tasks,
  loadingTasks,
  isSampleMode,
  onSignIn,
  onSignOut,
  onCreateTask,
  onQuickStatusChange,
  onUpdateTaskFull,
  onDeleteTask,
  onSeedStarterTasks,
}: WorkTrackerSectionProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('by_member');
  const [selectedDivision, setSelectedDivision] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<MemberTaskItem | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Form state
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [assigneeName, setAssigneeName] = useState('');
  const [division, setDivision] = useState<ClubDivision>('Tech & Dev');
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [progress, setProgress] = useState<number>(0);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((t) => {
      if (!showArchived && t.status === 'archived') return false;
      if (selectedDivision !== 'ALL' && t.division !== selectedDivision) {
        return false;
      }
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.assigneeName.toLowerCase().includes(q) ||
        t.division.toLowerCase().includes(q) ||
        t.details.toLowerCase().includes(q)
      );
    });
  }, [tasks, selectedDivision, searchQuery, showArchived]);

  const tasksByMember = useMemo(() => {
    const groups = new Map<string, MemberTaskItem[]>();
    for (const item of filteredTasks) {
      const key = item.assigneeName.trim() || 'ไม่ระบุผู้รับผิดชอบ';
      const existing = groups.get(key) ?? [];
      existing.push(item);
      groups.set(key, existing);
    }
    return Array.from(groups.entries()).sort((a, b) => b[1].length - a[1].length);
  }, [filteredTasks]);

  const summaryStats = useMemo(() => {
    const active = tasks.filter((t) => t.status !== 'archived');
    const inProgress = active.filter((t) => t.status === 'in_progress').length;
    const done = active.filter((t) => t.status === 'done').length;
    const members = new Set(active.map((t) => t.assigneeName.trim())).size;
    return { total: active.length, inProgress, done, members };
  }, [tasks]);

  const openCreateModal = () => {
    setEditingTask(null);
    setTitle('');
    setDetails('');
    setAssigneeName(user?.displayName || '');
    setDivision('Tech & Dev');
    setDueDate('รอประกาศ / สิ้นเดือนนี้');
    setPriority('medium');
    setStatus('todo');
    setProgress(0);
    setModalOpen(true);
  };

  const openEditModal = (task: MemberTaskItem) => {
    setEditingTask(task);
    setTitle(task.title);
    setDetails(task.details);
    setAssigneeName(task.assigneeName);
    setDivision(task.division);
    setDueDate(task.dueDate);
    setPriority(task.priority);
    setStatus(task.status);
    setProgress(task.progress);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !assigneeName.trim() || !dueDate.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      if (editingTask && !editingTask.isSample) {
        await onUpdateTaskFull(editingTask.id, {
          title,
          details,
          assigneeName,
          division,
          dueDate,
          priority,
          status,
          progress,
        });
        setFeedback('บันทึกการแก้ไขตารางงานเรียบร้อยแล้ว');
      } else {
        await onCreateTask({
          title,
          details,
          assigneeName,
          division,
          dueDate,
          priority,
          status: status === 'archived' ? 'done' : status,
          progress,
        });
        setFeedback('เพิ่มรายการงานเข้าสู่ระบบชุมนุมแล้ว');
      }
      setModalOpen(false);
    } catch {
      setFeedback('ไม่สามารถบันทึกข้อมูลได้ กรุณาตรวจสอบการเชื่อมต่อและสิทธิ์บัญชี');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusSelect = async (task: MemberTaskItem, nextStatus: TaskStatus) => {
    if (!user || task.isSample) return;
    const nextProgress =
      nextStatus === 'done' || nextStatus === 'archived'
        ? 100
        : nextStatus === 'todo'
        ? 0
        : task.progress === 0 || task.progress === 100
        ? defaultProgressForStatus(nextStatus)
        : task.progress;
    try {
      await onQuickStatusChange(task.id, nextStatus, nextProgress);
    } catch {
      setFeedback('ไม่สามารถอัปเดตสถานะงานนี้ได้');
    }
  };

  const handleSeedClick = async () => {
    setSeeding(true);
    setFeedback(null);
    try {
      await onSeedStarterTasks();
      setFeedback('สร้างตารางงานเริ่มต้นเข้าสู่ฐานข้อมูลแล้ว');
    } catch {
      setFeedback('ไม่สามารถสร้างข้อมูลเริ่มต้นได้');
    } finally {
      setSeeding(false);
    }
  };

  const canFullEdit = (task: MemberTaskItem) => {
    if (!user || task.isSample) return false;
    if (task.status === 'archived') return isAdmin;
    return task.ownerId === user.uid || isAdmin;
  };

  return (
    <section
      id="workspace"
      className="py-20 lg:py-24 bg-[#FAF7F7] border-b border-[#EFE8E8]"
    >
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8">
        {/* Section Header + Member Sign-In Control */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-[#E8DFDF]">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-semibold text-[#B91C26]">
              ตารางงานของแต่ละคน · ระบบติดตามการทำงานในชุมนุม
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1A1617] text-balance">
              ติดตามความคืบหน้าและตารางงานของสมาชิก KKU Startup
            </h2>
            <p className="text-sm text-[#524A4C] leading-relaxed">
              ดูภาพรวมว่าเพื่อนแต่ละคนและแต่ละฝ่ายกำลังรับผิดชอบงานส่วนไหน กำหนดส่งเมื่อไร
              พร้อมอัปเดตสถานะงานแบบเรียลไทม์ร่วมกันทั้งชุมนุม
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {!authReady ? (
              <span className="text-xs text-[#625A5C]">กำลังตรวจสอบสถานะสมาชิก...</span>
            ) : user ? (
              <>
                <div className="text-right mr-1">
                  <p className="text-xs font-semibold text-[#1A1617]">
                    {user.displayName || 'สมาชิก KKU Startup'}
                  </p>
                  <p className="text-[11px] text-[#625A5C]">
                    {isAdmin ? 'ผู้ดูแลชุมนุม' : 'สมาชิกชุมนุม'} · ซิงก์ข้อมูลสด
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#B91C26] hover:bg-[#99151E] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>เพิ่มงานใหม่</span>
                </button>
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium text-[#524A4C] bg-white hover:bg-[#F3ECEC] border border-[#E5DCDC] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>ออกจากระบบ</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void onSignIn()}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#B91C26] hover:bg-[#99151E] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>เข้าสู่ระบบสมาชิกด้วย Google</span>
              </button>
            )}
          </div>
        </div>

        {/* Auth Prompt Banner when signed out (preview mode) */}
        {!user && authReady && (
          <div className="mt-6 bg-white border border-[#EAE0E0] rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-sm text-[#524A4C]">
              <span className="font-semibold text-[#1A1617]">
                กำลังแสดงตัวอย่างตารางงานของชุมนุม
              </span>
              <span className="mx-2 text-[#C8B9BA]" aria-hidden="true">
                ·
              </span>
              <span>
                เข้าสู่ระบบด้วยบัญชี Google เพื่อดูตารางงานจริงของทีม เพิ่มงานใหม่ และอัปเดตสถานะความคืบหน้า
              </span>
            </div>
            <button
              type="button"
              onClick={() => void onSignIn()}
              className="text-sm font-semibold text-[#B91C26] hover:text-[#8F131B] whitespace-nowrap shrink-0 cursor-pointer"
            >
              เข้าสู่ระบบเลย →
            </button>
          </div>
        )}

        {/* Live Metrics Strip (Tabular Numerals) */}
        <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-[#EAE2E2] rounded-xl px-5 py-4">
            <p className="text-xs text-[#625A5C]">งานที่กำลังติดตาม</p>
            <p className="font-mono-num text-2xl font-semibold text-[#1A1617] mt-1">
              {summaryStats.total}
            </p>
          </div>
          <div className="bg-white border border-[#EAE2E2] rounded-xl px-5 py-4">
            <p className="text-xs text-[#625A5C]">กำลังดำเนินการ</p>
            <p className="font-mono-num text-2xl font-semibold text-[#B91C26] mt-1">
              {summaryStats.inProgress}
            </p>
          </div>
          <div className="bg-white border border-[#EAE2E2] rounded-xl px-5 py-4">
            <p className="text-xs text-[#625A5C]">เสร็จสมบูรณ์แล้ว</p>
            <p className="font-mono-num text-2xl font-semibold text-emerald-700 mt-1">
              {summaryStats.done}
            </p>
          </div>
          <div className="bg-white border border-[#EAE2E2] rounded-xl px-5 py-4">
            <p className="text-xs text-[#625A5C]">สมาชิกที่มีตารางงาน</p>
            <p className="font-mono-num text-2xl font-semibold text-[#1A1617] mt-1">
              {summaryStats.members}
            </p>
          </div>
        </div>

        {/* Workspace Toolbar: View Switcher + Division Filters + Search */}
        <div className="mt-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Segmented View Controls */}
          <div className="inline-flex items-center p-1 bg-[#EFE9E9] rounded-lg self-start">
            {(
              [
                { id: 'by_member', label: 'รายบุคคล' },
                { id: 'board', label: 'บอร์ดสถานะ' },
                { id: 'table', label: 'ตารางสรุป' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewMode(tab.id)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === tab.id
                    ? 'bg-white text-[#1A1617] shadow-xs'
                    : 'text-[#625A5C] hover:text-[#1A1617]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search & Archive Toggle */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 sm:flex-none sm:w-64">
              <Search className="w-4 h-4 text-[#7D7375] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาชื่อสมาชิกหรือหัวข้องาน..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E5DCDC] rounded-lg text-[#1A1617] placeholder:text-[#8E8486] focus:outline-none focus:border-[#B91C26]"
              />
            </div>

            {user && (
              <button
                type="button"
                onClick={() => setShowArchived((v) => !v)}
                className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showArchived
                    ? 'bg-[#1A1617] text-white border-[#1A1617]'
                    : 'bg-white text-[#524A4C] border-[#E5DCDC] hover:bg-[#F3ECEC]'
                }`}
              >
                {showArchived ? 'ซ่อนงานที่ปิดแล้ว' : 'แสดงงานที่ปิดแล้ว'}
              </button>
            )}
          </div>
        </div>

        {/* Division Filter Tabs */}
        <div className="mt-4 flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedDivision('ALL')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedDivision === 'ALL'
                ? 'bg-[#B91C26] text-white'
                : 'bg-white text-[#524A4C] border border-[#E6DDDD] hover:text-[#1A1617]'
            }`}
          >
            ทุกฝ่าย
          </button>
          {CLUB_DIVISIONS.map((div) => (
            <button
              key={div}
              type="button"
              onClick={() => setSelectedDivision(div)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedDivision === div
                  ? 'bg-[#B91C26] text-white'
                  : 'bg-white text-[#524A4C] border border-[#E6DDDD] hover:text-[#1A1617]'
              }`}
            >
              {div}
            </button>
          ))}
        </div>

        {feedback && (
          <div className="mt-4 px-4 py-2.5 bg-white border border-[#E6DDDD] rounded-lg text-xs font-medium text-[#1A1617] flex items-center justify-between">
            <span>{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="ปิดข้อความแจ้งเตือน"
              className="text-[#625A5C] hover:text-[#1A1617] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Loading or Empty State */}
        {loadingTasks ? (
          <div className="mt-8 bg-white border border-[#EAE2E2] rounded-xl p-10 text-center text-sm text-[#625A5C]">
            กำลังโหลดตารางงานของสมาชิกจากฐานข้อมูล...
          </div>
        ) : user && !isSampleMode && tasks.length === 0 ? (
          <div className="mt-8 bg-white border border-[#EAE2E2] rounded-xl p-10 text-center space-y-4">
            <h3 className="font-display text-lg font-semibold text-[#1A1617]">
              ยังไม่มีรายการงานในฐานข้อมูลของชุมนุม
            </h3>
            <p className="text-sm text-[#625A5C] max-w-md mx-auto">
              เริ่มต้นเพิ่มตารางงานชิ้นแรกของทีม หรือกดสร้างข้อมูลตัวอย่าง 4 รายการเพื่อทดลองใช้งานได้ทันที
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#B91C26] hover:bg-[#99151E] rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>เพิ่มงานชิ้นแรก</span>
              </button>
              <button
                type="button"
                disabled={seeding}
                onClick={() => void handleSeedClick()}
                className="px-4 py-2.5 text-sm font-medium text-[#1A1617] bg-[#FAF7F7] hover:bg-[#EFE8E8] border border-[#E2D8D8] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                {seeding ? 'กำลังสร้างตัวอย่าง...' : 'สร้างตารางงานตัวอย่างเริ่มต้น'}
              </button>
            </div>
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className="mt-8 bg-white border border-[#EAE2E2] rounded-xl p-10 text-center text-sm text-[#625A5C]">
            ไม่พบรายการงานที่ตรงกับเงื่อนไขการค้นหา
          </div>
        ) : viewMode === 'by_member' ? (
          /* VIEW 1: Grouped By Member (ตารางงานของแต่ละคน) */
          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
            {tasksByMember.map(([memberName, memberTasks]) => {
              const avgProgress = Math.round(
                memberTasks.reduce((sum, item) => sum + item.progress, 0) /
                  memberTasks.length
              );
              return (
                <div
                  key={memberName}
                  className="bg-white border border-[#EAE2E2] rounded-xl p-6 flex flex-col"
                >
                  <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#F1EAEA]">
                    <div>
                      <h3 className="font-display text-lg font-semibold text-[#1A1617]">
                        {memberName}
                      </h3>
                      <p className="text-xs text-[#625A5C] mt-0.5">
                        {memberTasks[0]?.division}{' '}
                        <span aria-hidden="true">·</span>{' '}
                        <span className="font-mono-num">{memberTasks.length}</span> งานที่รับผิดชอบ
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono-num text-sm font-semibold text-[#B91C26]">
                        {avgProgress}%
                      </p>
                      <p className="text-[11px] text-[#625A5C]">ความคืบหน้าเฉลี่ย</p>
                    </div>
                  </div>

                  <div className="divide-y divide-[#F3ECEC] mt-1">
                    {memberTasks.map((task) => {
                      const statusMeta = TASK_STATUS_META[task.status];
                      const priorityMeta = TASK_PRIORITY_META[task.priority];
                      return (
                        <div key={task.id} className="py-4 space-y-2.5">
                          <div className="flex items-start justify-between gap-3">
                            <div className="space-y-1">
                              <p className="text-sm font-semibold text-[#1A1617] leading-snug">
                                {task.title}
                              </p>
                              {task.details && (
                                <p className="text-xs text-[#625A5C] leading-relaxed">
                                  {task.details}
                                </p>
                              )}
                            </div>
                            {canFullEdit(task) && (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => openEditModal(task)}
                                  aria-label="แก้ไขงาน"
                                  className="p-1.5 text-[#625A5C] hover:text-[#1A1617] rounded-md hover:bg-[#F5EFEF] cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void onDeleteTask(task.id)}
                                  aria-label="ลบงาน"
                                  className="p-1.5 text-[#625A5C] hover:text-[#B91C26] rounded-md hover:bg-[#FDF2F2] cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                            <div className="flex items-center gap-2 text-[#625A5C]">
                              <span className={`font-semibold ${priorityMeta.textColor}`}>
                                {priorityMeta.label}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-num">กำหนดส่ง {task.dueDate}</span>
                            </div>

                            {user && !task.isSample && task.status !== 'archived' ? (
                              <select
                                aria-label={`เปลี่ยนสถานะงาน ${task.title}`}
                                value={task.status}
                                onChange={(e) =>
                                  void handleStatusSelect(
                                    task,
                                    e.target.value as TaskStatus
                                  )
                                }
                                className="text-xs font-medium bg-[#FAF7F7] border border-[#E5DCDC] rounded-md px-2 py-1 text-[#1A1617] focus:outline-none focus:border-[#B91C26] cursor-pointer"
                              >
                                {ACTIVE_STATUS_ORDER.map((st) => (
                                  <option key={st} value={st}>
                                    {TASK_STATUS_META[st].label}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className={`font-semibold ${statusMeta.textColor}`}>
                                {statusMeta.label}
                              </span>
                            )}
                          </div>

                          {/* Slim Progress Bar */}
                          <div className="flex items-center gap-3">
                            <div className="flex-1 h-1.5 bg-[#F0E9E9] rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#B91C26] rounded-full transition-all duration-200"
                                style={{ width: `${task.progress}%` }}
                              />
                            </div>
                            <span className="font-mono-num text-[11px] font-medium text-[#524A4C] w-8 text-right">
                              {task.progress}%
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        ) : viewMode === 'board' ? (
          /* VIEW 2: Status Board */
          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {ACTIVE_STATUS_ORDER.map((colStatus) => {
              const colTasks = filteredTasks.filter((t) => t.status === colStatus);
              const meta = TASK_STATUS_META[colStatus];
              return (
                <div
                  key={colStatus}
                  className="bg-white border border-[#EAE2E2] rounded-xl p-4 flex flex-col"
                >
                  <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#F1EAEA]">
                    <h3 className={`text-sm font-semibold ${meta.textColor}`}>
                      {meta.label}
                    </h3>
                    <span className="font-mono-num text-xs text-[#625A5C]">
                      {colTasks.length}
                    </span>
                  </div>
                  <div className="space-y-3">
                    {colTasks.length === 0 ? (
                      <p className="text-xs text-[#8E8486] py-6 text-center">
                        ยังไม่มีงานในสถานะนี้
                      </p>
                    ) : (
                      colTasks.map((task) => (
                        <div
                          key={task.id}
                          className="p-3.5 rounded-lg bg-[#FAF7F7] border border-[#EDE5E5] space-y-2"
                        >
                          <p className="text-xs text-[#625A5C]">
                            {task.assigneeName} · {task.division}
                          </p>
                          <p className="text-sm font-semibold text-[#1A1617] leading-snug">
                            {task.title}
                          </p>
                          <div className="flex items-center justify-between pt-1 text-xs">
                            <span className="font-mono-num text-[#625A5C]">
                              {task.dueDate}
                            </span>
                            <span className="font-mono-num font-semibold text-[#B91C26]">
                              {task.progress}%
                            </span>
                          </div>
                          {user && !task.isSample && (
                            <div className="pt-2 border-t border-[#EAE1E1] flex items-center justify-between gap-2">
                              {colStatus !== 'done' ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextIdx = Math.min(
                                      ACTIVE_STATUS_ORDER.indexOf(colStatus) + 1,
                                      ACTIVE_STATUS_ORDER.length - 1
                                    );
                                    void handleStatusSelect(
                                      task,
                                      ACTIVE_STATUS_ORDER[nextIdx]
                                    );
                                  }}
                                  className="text-xs font-semibold text-[#B91C26] hover:text-[#8F131B] cursor-pointer"
                                >
                                  เลื่อนขั้นถัดไป →
                                </button>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                                  <Check className="w-3.5 h-3.5" /> เสร็จแล้ว
                                </span>
                              )}
                              {canFullEdit(task) && (
                                <button
                                  type="button"
                                  onClick={() => openEditModal(task)}
                                  className="text-xs text-[#625A5C] hover:text-[#1A1617] cursor-pointer"
                                >
                                  แก้ไข
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* VIEW 3: Compact Tabular Schedule */
          <div className="mt-8 bg-white border border-[#EAE2E2] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EFE8E8] bg-[#FCF9F9] text-xs font-semibold text-[#625A5C]">
                    <th className="py-3.5 px-5">ผู้รับผิดชอบ</th>
                    <th className="py-3.5 px-4">ฝ่าย</th>
                    <th className="py-3.5 px-4">รายการงาน</th>
                    <th className="py-3.5 px-4">กำหนดส่ง</th>
                    <th className="py-3.5 px-4">สถานะ</th>
                    <th className="py-3.5 px-5 text-right">ความคืบหน้า</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2ECEC] text-sm">
                  {filteredTasks.map((task) => (
                    <tr key={task.id} className="hover:bg-[#FCF9F9] transition-colors">
                      <td className="py-3.5 px-5 font-medium text-[#1A1617] whitespace-nowrap">
                        {task.assigneeName}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#625A5C] whitespace-nowrap">
                        {task.division}
                      </td>
                      <td className="py-3.5 px-4 text-[#1A1617] min-w-[220px]">
                        <p className="font-medium">{task.title}</p>
                        {task.details && (
                          <p className="text-xs text-[#625A5C] line-clamp-1 mt-0.5">
                            {task.details}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono-num text-xs text-[#524A4C] whitespace-nowrap">
                        {task.dueDate}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`text-xs font-semibold ${
                            TASK_STATUS_META[task.status].textColor
                          }`}
                        >
                          {TASK_STATUS_META[task.status].label}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-right font-mono-num text-xs font-semibold text-[#1A1617] whitespace-nowrap">
                        {task.progress}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Create / Edit Task Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#1A1617]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="task-modal-title"
        >
          <div className="bg-white border border-[#EAE2E2] rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 sm:p-7">
            <div className="flex items-center justify-between pb-4 border-b border-[#F0EAE9]">
              <h3
                id="task-modal-title"
                className="font-display text-lg font-bold text-[#1A1617]"
              >
                {editingTask ? 'แก้ไขรายการงาน' : 'เพิ่มงานใหม่เข้าตารางทีม'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="ปิดหน้าต่าง"
                className="p-2 text-[#625A5C] hover:text-[#1A1617] rounded-lg hover:bg-[#F5EFEF] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#1A1617] mb-1.5">
                  หัวข้องาน *
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.TASK_TITLE}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="เช่น ออกแบบสื่อประชาสัมพันธ์เปิดรับสมัคร"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E2D8D8] rounded-lg focus:outline-none focus:border-[#B91C26]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#1A1617] mb-1.5">
                    ชื่อผู้รับผิดชอบ (ชื่อเล่น / ชื่อ) *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.ASSIGNEE_NAME}
                    value={assigneeName}
                    onChange={(e) => setAssigneeName(e.target.value)}
                    placeholder="เช่น โบ๊ท / ทีม Tech"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#E2D8D8] rounded-lg focus:outline-none focus:border-[#B91C26]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1A1617] mb-1.5">
                    ฝ่ายที่รับผิดชอบ
                  </label>
                  <select
                    value={division}
                    onChange={(e) => setDivision(e.target.value as ClubDivision)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#E2D8D8] rounded-lg bg-white focus:outline-none focus:border-[#B91C26]"
                  >
                    {CLUB_DIVISIONS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#1A1617] mb-1.5">
                    กำหนดส่ง *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.DUE_DATE}
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    placeholder="เช่น 30 ธ.ค. 2569"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#E2D8D8] rounded-lg focus:outline-none focus:border-[#B91C26]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1A1617] mb-1.5">
                    ความสำคัญ
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TaskPriority)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#E2D8D8] rounded-lg bg-white focus:outline-none focus:border-[#B91C26]"
                  >
                    <option value="high">เร่งด่วน</option>
                    <option value="medium">ปกติ</option>
                    <option value="low">ทั่วไป</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1A1617] mb-1.5">
                    สถานะงาน
                  </label>
                  <select
                    value={status}
                    onChange={(e) => {
                      const next = e.target.value as TaskStatus;
                      setStatus(next);
                      setProgress(defaultProgressForStatus(next));
                    }}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#E2D8D8] rounded-lg bg-white focus:outline-none focus:border-[#B91C26]"
                  >
                    <option value="todo">รอดำเนินการ</option>
                    <option value="in_progress">กำลังทำ</option>
                    <option value="review">รอตรวจ</option>
                    <option value="done">เสร็จแล้ว</option>
                    {editingTask && <option value="archived">ปิดงานถาวร</option>}
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-[#1A1617]">
                    ความคืบหน้า
                  </label>
                  <span className="font-mono-num text-xs font-semibold text-[#B91C26]">
                    {progress}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={progress}
                  onChange={(e) => setProgress(Number(e.target.value))}
                  className="w-full accent-[#B91C26] cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1A1617] mb-1.5">
                  รายละเอียดเพิ่มเติม
                </label>
                <textarea
                  rows={3}
                  maxLength={FIELD_LIMITS.TASK_DETAILS}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="ระบุขอบเขตงาน ลิงก์อ้างอิง หรือสิ่งที่ต้องการความช่วยเหลือจากเพื่อนร่วมทีม"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E2D8D8] rounded-lg focus:outline-none focus:border-[#B91C26]"
                />
              </div>

              {editingTask && status === 'archived' && (
                <p className="text-xs text-[#625A5C] flex items-center gap-1.5">
                  <Archive className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    เมื่อตั้งสถานะเป็น “ปิดงานถาวร” งานจะถูกล็อกไม่ให้แก้ไขเพิ่มเติม (ยกเว้นผู้ดูแลชุมนุม)
                  </span>
                </p>
              )}

              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 text-sm font-medium text-[#524A4C] hover:text-[#1A1617] rounded-lg cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-[#B91C26] hover:bg-[#99151E] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'กำลังบันทึก...' : 'บันทึกตารางงาน'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
