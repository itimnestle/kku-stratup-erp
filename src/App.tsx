import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AboutSection } from './components/AboutSection';
import { ActivitiesSection } from './components/ActivitiesSection';
import { AnnouncementsSection } from './components/AnnouncementsSection';
import { ApplyContactSection } from './components/ApplyContactSection';
import { HeroSection } from './components/HeroSection';
import { ShowcaseSection } from './components/ShowcaseSection';
import { TopBar } from './components/TopBar';
import { WorkTrackerSection } from './components/WorkTrackerSection';
import {
  DEFAULT_CLUB_SETTINGS,
  SAMPLE_ACTIVITIES,
  SAMPLE_ANNOUNCEMENTS,
  SAMPLE_MEMBER_TASKS,
  SAMPLE_PROJECTS,
} from './data/clubAssets';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  signInWithGoogle,
  signOutUser,
} from './firebase';
import {
  checkIsAdminRecord,
  createActivity,
  createAnnouncement,
  createMemberTask,
  createProject,
  deleteActivity,
  deleteAnnouncement,
  deleteMemberTask,
  deleteProject,
  fetchPublicClubSettings,
  fetchPublishedActivities,
  fetchPublishedAnnouncements,
  fetchPublishedProjects,
  saveClubSettings,
  subscribeClubTasks,
  updateMemberTaskFull,
  updateMemberTaskStatus,
} from './services/clubFirestore';
import type {
  ActivityItem,
  ActivityStatus,
  ActivityType,
  AnnouncementCategory,
  AnnouncementItem,
  ClubDivision,
  ClubSettings,
  ImageKey,
  MemberTaskItem,
  ProjectCategory,
  ProjectItem,
  TaskPriority,
  TaskStatus,
} from './types';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  const [liveAnnouncements, setLiveAnnouncements] = useState<AnnouncementItem[]>([]);
  const [liveActivities, setLiveActivities] = useState<ActivityItem[]>([]);
  const [liveProjects, setLiveProjects] = useState<ProjectItem[]>([]);
  const [clubSettings, setClubSettings] = useState<ClubSettings>(
    DEFAULT_CLUB_SETTINGS
  );

  const [liveTasks, setLiveTasks] = useState<MemberTaskItem[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [fatalError, setFatalError] = useState<Error | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  // 1. Auth Readiness Gate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);

      if (!currentUser) {
        setIsAdmin(false);
        setLiveTasks([]);
        return;
      }

      const isBootstrapped =
        Boolean(currentUser.emailVerified) &&
        currentUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;

      if (isBootstrapped) {
        setIsAdmin(true);
      } else {
        void checkIsAdminRecord(currentUser.uid).then(setIsAdmin);
      }
    });
    return unsubscribe;
  }, []);

  // 2. Public One-Time Catalog Reads (Announcements, Activities, Projects, Settings)
  const refreshPublicCatalog = useCallback(async () => {
    try {
      const [anns, acts, projs, settings] = await Promise.all([
        fetchPublishedAnnouncements(),
        fetchPublishedActivities(),
        fetchPublishedProjects(),
        fetchPublicClubSettings(),
      ]);
      setLiveAnnouncements(anns);
      setLiveActivities(acts);
      setLiveProjects(projs);
      if (settings) {
        setClubSettings(settings);
      }
    } catch (error) {
      console.error('Public catalog load notice:', error);
    }
  }, []);

  useEffect(() => {
    void refreshPublicCatalog();
  }, [refreshPublicCatalog]);

  // 3. Real-Time Member Tasks Listener (Strictly Gated on authReady && user?.uid)
  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!authReady || !uid) {
      setLoadingTasks(false);
      return;
    }

    setLoadingTasks(true);
    const unsubscribe = subscribeClubTasks(
      (tasks) => {
        setLiveTasks(tasks);
        setLoadingTasks(false);
      },
      (err) => {
        setLoadingTasks(false);
        setFatalError(err);
      }
    );
    return unsubscribe;
  }, [authReady, uid]);

  // Auth Actions
  const handleSignIn = async () => {
    setAuthNotice(null);
    try {
      await signInWithGoogle();
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (!message.includes('popup-closed-by-user')) {
        setAuthNotice('ไม่สามารถเข้าสู่ระบบด้วย Google ได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง');
      }
    }
  };

  const handleSignOut = async () => {
    setAuthNotice(null);
    await signOutUser();
  };

  // Member Task Handlers
  const handleCreateTask = async (input: {
    title: string;
    details: string;
    assigneeName: string;
    division: ClubDivision;
    dueDate: string;
    priority: TaskPriority;
    status: Exclude<TaskStatus, 'archived'>;
    progress: number;
  }) => {
    if (!user) return;
    await createMemberTask({ ...input, ownerId: user.uid });
  };

  const handleQuickStatusChange = async (
    taskId: string,
    status: TaskStatus,
    progress: number
  ) => {
    if (!user) return;
    await updateMemberTaskStatus(taskId, status, progress);
  };

  const handleUpdateTaskFull = async (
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
  ) => {
    if (!user) return;
    await updateMemberTaskFull(taskId, input);
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!user) return;
    await deleteMemberTask(taskId);
  };

  // Explicit user-triggered starter task seeding (never auto-seeded on mount)
  const handleSeedStarterTasks = async () => {
    if (!user) return;
    for (const sample of SAMPLE_MEMBER_TASKS) {
      await createMemberTask({
        title: sample.title,
        details: sample.details,
        assigneeName: sample.assigneeName,
        division: sample.division,
        dueDate: sample.dueDate,
        priority: sample.priority,
        status: sample.status === 'archived' ? 'done' : sample.status,
        progress: sample.progress,
        ownerId: user.uid,
      });
    }
  };

  // Announcement Handlers
  const handleCreateAnnouncement = async (input: {
    title: string;
    content: string;
    category: AnnouncementCategory;
    isPinned: boolean;
  }) => {
    if (!user) return;
    await createAnnouncement({
      ...input,
      authorId: user.uid,
      authorName: user.displayName || 'สมาชิก KKU Startup',
    });
    const updated = await fetchPublishedAnnouncements();
    setLiveAnnouncements(updated);
  };

  const handleDeleteAnnouncement = async (id: string) => {
    if (!user) return;
    await deleteAnnouncement(id);
    const updated = await fetchPublishedAnnouncements();
    setLiveAnnouncements(updated);
  };

  // Activity Handlers
  const handleCreateActivity = async (input: {
    title: string;
    description: string;
    scheduleText: string;
    location: string;
    activityType: ActivityType;
    status: ActivityStatus;
    imageKey: ImageKey;
    registrationUrl: string;
  }) => {
    if (!user) return;
    await createActivity({ ...input, authorId: user.uid });
    const updated = await fetchPublishedActivities();
    setLiveActivities(updated);
  };

  const handleDeleteActivity = async (id: string) => {
    if (!user) return;
    await deleteActivity(id);
    const updated = await fetchPublishedActivities();
    setLiveActivities(updated);
  };

  // Project Handlers
  const handleCreateProject = async (input: {
    title: string;
    tagline: string;
    description: string;
    category: ProjectCategory;
    teamName: string;
    academicYear: string;
    imageKey: ImageKey;
    demoUrl: string;
  }) => {
    if (!user) return;
    await createProject({ ...input, authorId: user.uid });
    const updated = await fetchPublishedProjects();
    setLiveProjects(updated);
  };

  const handleDeleteProject = async (id: string) => {
    if (!user) return;
    await deleteProject(id);
    const updated = await fetchPublishedProjects();
    setLiveProjects(updated);
  };

  // Settings Handler (Admin only)
  const handleSaveSettings = async (next: ClubSettings) => {
    if (!user || !isAdmin) return;
    await saveClubSettings(next, user.uid);
    setClubSettings(next);
  };

  const displayedAnnouncements =
    liveAnnouncements.length > 0 ? liveAnnouncements : SAMPLE_ANNOUNCEMENTS;
  const displayedActivities =
    liveActivities.length > 0 ? liveActivities : SAMPLE_ACTIVITIES;
  const displayedProjects =
    liveProjects.length > 0 ? liveProjects : SAMPLE_PROJECTS;
  const displayedTasks = user ? liveTasks : SAMPLE_MEMBER_TASKS;

  return (
    <div className="min-h-screen bg-white text-[#1A1617]">
      <TopBar />

      {authNotice && (
        <div className="bg-[#FFF4F4] border-b border-[#F2D4D4] px-5 py-2.5 text-center text-xs font-medium text-[#9F121D]">
          {authNotice}
        </div>
      )}

      <main>
        <HeroSection
          activityCount={displayedActivities.length}
          projectCount={displayedProjects.length}
          announcementCount={displayedAnnouncements.length}
          recruitmentTerm={clubSettings.recruitmentTerm}
        />

        <AboutSection />

        <WorkTrackerSection
          user={user}
          authReady={authReady}
          isAdmin={isAdmin}
          tasks={displayedTasks}
          loadingTasks={loadingTasks}
          isSampleMode={!user}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          onCreateTask={handleCreateTask}
          onQuickStatusChange={handleQuickStatusChange}
          onUpdateTaskFull={handleUpdateTaskFull}
          onDeleteTask={handleDeleteTask}
          onSeedStarterTasks={handleSeedStarterTasks}
        />

        <ActivitiesSection
          user={user}
          isAdmin={isAdmin}
          activities={displayedActivities}
          googleFormUrl={clubSettings.googleFormUrl}
          onCreateActivity={handleCreateActivity}
          onDeleteActivity={handleDeleteActivity}
        />

        <ShowcaseSection
          user={user}
          isAdmin={isAdmin}
          projects={displayedProjects}
          onCreateProject={handleCreateProject}
          onDeleteProject={handleDeleteProject}
        />

        <AnnouncementsSection
          user={user}
          isAdmin={isAdmin}
          announcements={displayedAnnouncements}
          onCreateAnnouncement={handleCreateAnnouncement}
          onDeleteAnnouncement={handleDeleteAnnouncement}
        />

        <ApplyContactSection
          settings={clubSettings}
          isAdmin={isAdmin}
          onSaveSettings={handleSaveSettings}
        />
      </main>
    </div>
  );
}
