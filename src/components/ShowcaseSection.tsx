import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { ArrowUpRight, Plus, Trash2, X } from 'lucide-react';
import {
  FIELD_LIMITS,
  PROJECT_CATEGORIES,
  type ImageKey,
  type ProjectCategory,
  type ProjectItem,
} from '../types';
import { ClubImage } from './ClubImage';

interface ShowcaseSectionProps {
  user: User | null;
  isAdmin: boolean;
  projects: ProjectItem[];
  onCreateProject: (input: {
    title: string;
    tagline: string;
    description: string;
    category: ProjectCategory;
    teamName: string;
    academicYear: string;
    imageKey: ImageKey;
    demoUrl: string;
  }) => Promise<void>;
  onDeleteProject: (id: string) => Promise<void>;
}

export function ShowcaseSection({
  user,
  isAdmin,
  projects,
  onCreateProject,
  onDeleteProject,
}: ShowcaseSectionProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [activeProject, setActiveProject] = useState<ProjectItem | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [title, setTitle] = useState('');
  const [tagline, setTagline] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ProjectCategory>('Campus App');
  const [teamName, setTeamName] = useState('');
  const [academicYear, setAcademicYear] = useState('2569');
  const [imageKey, setImageKey] = useState<ImageKey>('campus');
  const [demoUrl, setDemoUrl] = useState('');

  const filtered = useMemo(() => {
    if (selectedCategory === 'ALL') return projects;
    return projects.filter((p) => p.category === selectedCategory);
  }, [projects, selectedCategory]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !tagline.trim() || !description.trim() || !teamName.trim()) {
      return;
    }
    setSubmitting(true);
    try {
      await onCreateProject({
        title,
        tagline,
        description,
        category,
        teamName,
        academicYear,
        imageKey,
        demoUrl,
      });
      setTitle('');
      setTagline('');
      setDescription('');
      setTeamName('');
      setDemoUrl('');
      setCreateOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="showcase"
      className="py-20 lg:py-24 bg-[#FAF7F7] border-b border-[#EFE8E8]"
    >
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-semibold text-[#B91C26]">
              ผลงานและรูปภาพ · Student Showcase
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1A1617] text-balance">
              ต้นแบบโปรเจกต์และผลงานจากทีมนักศึกษา มข.
            </h2>
            <p className="text-sm text-[#524A4C] leading-relaxed">
              พื้นที่จัดแสดงไอเดีย ต้นแบบผลิตภัณฑ์ และบรรยากาศการทำงานของสมาชิก
              เข้าสู่ระบบเพื่ออัปเดตผลงานจริงของทีมคุณขึ้นหน้าเว็บได้ตลอดเวลา
            </p>
          </div>

          {user && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#B91C26] hover:bg-[#99151E] rounded-lg transition-colors whitespace-nowrap shrink-0 self-start md:self-auto cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>เพิ่มผลงานใหม่</span>
            </button>
          )}
        </div>

        {/* Filter Controls */}
        <div className="mt-8 flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedCategory('ALL')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedCategory === 'ALL'
                ? 'bg-[#B91C26] text-white'
                : 'bg-white text-[#524A4C] border border-[#E6DDDD] hover:text-[#1A1617]'
            }`}
          >
            ทุกหมวดหมู่
          </button>
          {PROJECT_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-[#B91C26] text-white'
                  : 'bg-white text-[#524A4C] border border-[#E6DDDD] hover:text-[#1A1617]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Asymmetric Showcase Grid */}
        {filtered.length === 0 ? (
          <div className="mt-8 bg-white border border-[#EAE2E2] rounded-xl p-10 text-center text-sm text-[#625A5C]">
            ยังไม่มีผลงานในหมวดหมู่นี้
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-7">
            {filtered.map((project, index) => {
              const isFeatured = index === 0 && filtered.length >= 3;
              const canDelete =
                Boolean(user) &&
                !project.isSample &&
                (project.authorId === user?.uid || isAdmin);

              return (
                <article
                  key={project.id}
                  className={`${
                    isFeatured ? 'lg:col-span-7' : 'lg:col-span-5'
                  } bg-white border border-[#EAE2E2] rounded-xl overflow-hidden flex flex-col`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveProject(project)}
                    className="block w-full text-left group cursor-pointer focus-visible:outline-2 focus-visible:outline-[#B91C26]"
                  >
                    <div
                      className={`${
                        isFeatured ? 'aspect-[16/10]' : 'aspect-[4/3]'
                      } bg-[#FAF7F7] overflow-hidden`}
                    >
                      <ClubImage
                        imageKey={project.imageKey}
                        fallbackTitle={project.title}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    </div>
                  </button>

                  <div className="p-6 flex-1 flex flex-col">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#625A5C]">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#B91C26]">
                          {project.category}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{project.teamName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">ปี {project.academicYear}</span>
                      </div>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => void onDeleteProject(project.id)}
                          aria-label="ลบผลงาน"
                          className="p-1 text-[#7D7375] hover:text-[#B91C26] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <h3 className="font-display text-xl font-semibold text-[#1A1617] mt-2 leading-snug">
                      {project.title}
                    </h3>
                    <p className="text-sm text-[#524A4C] leading-relaxed mt-2 flex-1">
                      {project.tagline}
                    </p>

                    <div className="mt-5 pt-4 border-t border-[#F2ECEC] flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => setActiveProject(project)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#1A1617] hover:text-[#B91C26] transition-colors cursor-pointer"
                      >
                        <span>อ่านรายละเอียดผลงาน</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>

                      {project.demoUrl && (
                        <a
                          href={project.demoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-medium text-[#625A5C] hover:text-[#B91C26]"
                        >
                          ดูลิงก์ตัวอย่าง
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Project Detail Lightbox Modal */}
      {activeProject && (
        <div
          className="fixed inset-0 z-50 bg-[#1A1617]/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[#EAE2E2] rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="aspect-[16/9] bg-[#FAF7F7] relative">
              <ClubImage
                imageKey={activeProject.imageKey}
                fallbackTitle={activeProject.title}
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => setActiveProject(null)}
                aria-label="ปิดหน้าต่าง"
                className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/95 text-[#1A1617] flex items-center justify-center hover:bg-white shadow-sm cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 sm:p-8 space-y-4">
              <p className="text-xs text-[#625A5C]">
                <span className="font-semibold text-[#B91C26]">
                  {activeProject.category}
                </span>{' '}
                · {activeProject.teamName} · ปีการศึกษา {activeProject.academicYear}
              </p>
              <h3 className="font-display text-2xl font-bold text-[#1A1617]">
                {activeProject.title}
              </h3>
              <p className="text-base font-medium text-[#3D3638]">
                {activeProject.tagline}
              </p>
              <p className="text-sm text-[#524A4C] leading-[1.75] whitespace-pre-line">
                {activeProject.description}
              </p>
              {activeProject.demoUrl && (
                <div className="pt-2">
                  <a
                    href={activeProject.demoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-[#B91C26] hover:bg-[#99151E] rounded-lg transition-colors"
                  >
                    <span>เปิดดูผลงาน / ลิงก์สาธิต</span>
                    <ArrowUpRight className="w-4 h-4" />
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create Project Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#1A1617]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[#EAE2E2] rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 sm:p-7">
            <div className="flex items-center justify-between pb-4 border-b border-[#F0EAE9]">
              <h3 className="font-display text-lg font-bold text-[#1A1617]">
                เพิ่มผลงานนักศึกษาขึ้น Showcase
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="ปิดหน้าต่าง"
                className="p-2 text-[#625A5C] hover:text-[#1A1617] rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#1A1617] mb-1.5">
                  ชื่อผลงาน / โปรเจกต์ *
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.PROJECT_TITLE}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="เช่น Smart Dorm KKU"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E2D8D8] rounded-lg focus:outline-none focus:border-[#B91C26]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1A1617] mb-1.5">
                  คำโปรยสั้น ๆ *
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.PROJECT_TAGLINE}
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  placeholder="สรุปจุดเด่นของผลงานใน 1-2 บรรทัด"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E2D8D8] rounded-lg focus:outline-none focus:border-[#B91C26]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#1A1617] mb-1.5">
                    หมวดหมู่
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ProjectCategory)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#E2D8D8] rounded-lg bg-white focus:outline-none focus:border-[#B91C26]"
                  >
                    {PROJECT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1A1617] mb-1.5">
                    ภาพปกผลงาน
                  </label>
                  <select
                    value={imageKey}
                    onChange={(e) => setImageKey(e.target.value as ImageKey)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#E2D8D8] rounded-lg bg-white focus:outline-none focus:border-[#B91C26]"
                  >
                    <option value="campus">แพลตฟอร์มเว็บและแอป</option>
                    <option value="agritech">AgriTech & IoT</option>
                    <option value="pitch">เวที Pitching</option>
                    <option value="workspace">การทำงานในแล็บ</option>
                    <option value="hackathon">เวิร์กชอป Hackathon</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#1A1617] mb-1.5">
                    ชื่อทีม / ผู้จัดทำ *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.TEAM_NAME}
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="เช่น ทีม BrickLabs KKU"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#E2D8D8] rounded-lg focus:outline-none focus:border-[#B91C26]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1A1617] mb-1.5">
                    ปีการศึกษา *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.ACADEMIC_YEAR}
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#E2D8D8] rounded-lg focus:outline-none focus:border-[#B91C26]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1A1617] mb-1.5">
                  รายละเอียดผลงาน *
                </label>
                <textarea
                  rows={3}
                  required
                  maxLength={FIELD_LIMITS.PROJECT_DESCRIPTION}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="เล่าปัญหาที่แก้ไข แนวคิด และผลลัพธ์ของโปรเจกต์"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E2D8D8] rounded-lg focus:outline-none focus:border-[#B91C26]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1A1617] mb-1.5">
                  ลิงก์ผลงาน / Demo (ถ้ามี)
                </label>
                <input
                  type="url"
                  maxLength={FIELD_LIMITS.URL_MAX}
                  value={demoUrl}
                  onChange={(e) => setDemoUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E2D8D8] rounded-lg focus:outline-none focus:border-[#B91C26]"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2.5 text-sm font-medium text-[#524A4C] rounded-lg cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-[#B91C26] hover:bg-[#99151E] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'กำลังบันทึก...' : 'เผยแพร่ผลงาน'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
