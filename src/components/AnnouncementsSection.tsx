import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { ChevronRight, Plus, Trash2, X } from 'lucide-react';
import { formatThaiTimestamp } from '../services/clubFirestore';
import {
  ANNOUNCEMENT_CATEGORIES,
  FIELD_LIMITS,
  type AnnouncementCategory,
  type AnnouncementItem,
} from '../types';

interface AnnouncementsSectionProps {
  user: User | null;
  isAdmin: boolean;
  announcements: AnnouncementItem[];
  onCreateAnnouncement: (input: {
    title: string;
    content: string;
    category: AnnouncementCategory;
    isPinned: boolean;
  }) => Promise<void>;
  onDeleteAnnouncement: (id: string) => Promise<void>;
}

export function AnnouncementsSection({
  user,
  isAdmin,
  announcements,
  onCreateAnnouncement,
  onDeleteAnnouncement,
}: AnnouncementsSectionProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [readingItem, setReadingItem] = useState<AnnouncementItem | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<AnnouncementCategory>('ทั่วไป');
  const [isPinned, setIsPinned] = useState(false);

  const filtered = useMemo(() => {
    if (selectedCategory === 'ALL') return announcements;
    return announcements.filter((a) => a.category === selectedCategory);
  }, [announcements, selectedCategory]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setSubmitting(true);
    try {
      await onCreateAnnouncement({ title, content, category, isPinned });
      setTitle('');
      setContent('');
      setCategory('ทั่วไป');
      setIsPinned(false);
      setCreateOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="news" className="py-20 lg:py-24 bg-white border-b border-[#F0EAE9]">
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-semibold text-[#B91C26]">
              ข่าวประกาศ · Official Bulletin
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1A1617] text-balance">
              ประกาศและข่าวสารล่าสุดจาก KKU Startup
            </h2>
          </div>

          {user && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#B91C26] hover:bg-[#99151E] rounded-lg transition-colors whitespace-nowrap shrink-0 self-start md:self-auto cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>ลงประกาศใหม่</span>
            </button>
          )}
        </div>

        {/* Filter Tabs */}
        <div className="mt-7 flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedCategory('ALL')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedCategory === 'ALL'
                ? 'bg-[#1A1617] text-white'
                : 'bg-[#FAF7F7] text-[#524A4C] hover:text-[#1A1617]'
            }`}
          >
            ทั้งหมด
          </button>
          {ANNOUNCEMENT_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-[#1A1617] text-white'
                  : 'bg-[#FAF7F7] text-[#524A4C] hover:text-[#1A1617]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Clean Editorial Bulletin List */}
        <div className="mt-8 border-t border-b border-[#EFE8E8] divide-y divide-[#EFE8E8]">
          {filtered.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#625A5C]">
              ยังไม่มีประกาศในหมวดหมู่นี้
            </p>
          ) : (
            filtered.map((item) => {
              const canDelete =
                Boolean(user) &&
                !item.isSample &&
                (item.authorId === user?.uid || isAdmin);

              return (
                <div
                  key={item.id}
                  className="py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 group"
                >
                  <div className="space-y-1.5 max-w-3xl">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#625A5C]">
                      {item.isPinned && (
                        <>
                          <span className="font-semibold text-[#B91C26]">ปักหมุด</span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span
                        className={`font-semibold ${
                          item.category === 'ด่วน' || item.category === 'รับสมัคร'
                            ? 'text-[#B91C26]'
                            : 'text-[#1A1617]'
                        }`}
                      >
                        {item.category}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">
                        {formatThaiTimestamp(item.createdAt)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>โดย {item.authorName}</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setReadingItem(item)}
                      className="text-left block cursor-pointer"
                    >
                      <h3 className="font-display text-lg font-semibold text-[#1A1617] group-hover:text-[#B91C26] transition-colors leading-snug">
                        {item.title}
                      </h3>
                    </button>

                    <p className="text-sm text-[#524A4C] line-clamp-2 leading-relaxed">
                      {item.content}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => setReadingItem(item)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1A1617] hover:text-[#B91C26] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <span>อ่านประกาศ</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => void onDeleteAnnouncement(item.id)}
                        aria-label="ลบประกาศ"
                        className="p-2 text-[#7D7375] hover:text-[#B91C26] rounded-md hover:bg-[#FDF2F2] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Reading Modal */}
      {readingItem && (
        <div
          className="fixed inset-0 z-50 bg-[#1A1617]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[#EAE2E2] rounded-2xl max-w-xl w-full max-h-[88vh] overflow-y-auto p-6 sm:p-8">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#F0EAE9]">
              <div className="space-y-1">
                <p className="text-xs text-[#625A5C]">
                  <span className="font-semibold text-[#B91C26]">
                    {readingItem.category}
                  </span>{' '}
                  · {formatThaiTimestamp(readingItem.createdAt)} · โดย{' '}
                  {readingItem.authorName}
                </p>
                <h3 className="font-display text-xl font-bold text-[#1A1617] leading-snug">
                  {readingItem.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReadingItem(null)}
                aria-label="ปิดหน้าต่าง"
                className="p-1.5 text-[#625A5C] hover:text-[#1A1617] rounded-lg cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="mt-5 text-[15px] text-[#3D3638] leading-[1.8] whitespace-pre-line">
              {readingItem.content}
            </p>
          </div>
        </div>
      )}

      {/* Create Announcement Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#1A1617]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[#EAE2E2] rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 sm:p-7">
            <div className="flex items-center justify-between pb-4 border-b border-[#F0EAE9]">
              <h3 className="font-display text-lg font-bold text-[#1A1617]">
                ลงประกาศข่าวสารชุมนุม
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
                  หัวข้อประกาศ *
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.ANNOUNCEMENT_TITLE}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="เช่น นัดประชุมวางแผนกิจกรรมเดือนมกราคม"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E2D8D8] rounded-lg focus:outline-none focus:border-[#B91C26]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex-1 min-w-[180px]">
                  <label className="block text-xs font-semibold text-[#1A1617] mb-1.5">
                    หมวดหมู่ข่าว
                  </label>
                  <select
                    value={category}
                    onChange={(e) =>
                      setCategory(e.target.value as AnnouncementCategory)
                    }
                    className="w-full px-3.5 py-2.5 text-sm border border-[#E2D8D8] rounded-lg bg-white focus:outline-none focus:border-[#B91C26]"
                  >
                    {ANNOUNCEMENT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex items-center gap-2 pt-5 text-sm text-[#1A1617] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isPinned}
                    onChange={(e) => setIsPinned(e.target.checked)}
                    className="w-4 h-4 accent-[#B91C26]"
                  />
                  <span>ปักหมุดไว้บนสุด</span>
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1A1617] mb-1.5">
                  เนื้อหาประกาศ *
                </label>
                <textarea
                  rows={5}
                  required
                  maxLength={FIELD_LIMITS.ANNOUNCEMENT_CONTENT}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="ระบุรายละเอียด วัน เวลา สถานที่ หรือช่องทางติดต่อเพิ่มเติม"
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
                  {submitting ? 'กำลังประกาศ...' : 'เผยแพร่ประกาศ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
