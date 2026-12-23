import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { ExternalLink, Plus, Trash2, X } from 'lucide-react';
import {
  ACTIVITY_STATUSES,
  ACTIVITY_TYPES,
  FIELD_LIMITS,
  type ActivityItem,
  type ActivityStatus,
  type ActivityType,
  type ImageKey,
} from '../types';
import { ClubImage } from './ClubImage';

interface ActivitiesSectionProps {
  user: User | null;
  isAdmin: boolean;
  activities: ActivityItem[];
  googleFormUrl: string;
  onCreateActivity: (input: {
    title: string;
    description: string;
    scheduleText: string;
    location: string;
    activityType: ActivityType;
    status: ActivityStatus;
    imageKey: ImageKey;
    registrationUrl: string;
  }) => Promise<void>;
  onDeleteActivity: (id: string) => Promise<void>;
}

export function ActivitiesSection({
  user,
  isAdmin,
  activities,
  googleFormUrl,
  onCreateActivity,
  onDeleteActivity,
}: ActivitiesSectionProps) {
  const [selectedType, setSelectedType] = useState<string>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [scheduleText, setScheduleText] = useState('รอประกาศวันเวลา (แจ้งทาง Line & IG)');
  const [location, setLocation] = useState('แจ้งสถานที่ตามประกาศ');
  const [activityType, setActivityType] = useState<ActivityType>('เวิร์กชอป');
  const [status, setStatus] = useState<ActivityStatus>('เร็วๆ นี้');
  const [imageKey, setImageKey] = useState<ImageKey>('hackathon');
  const [registrationUrl, setRegistrationUrl] = useState('');

  const filtered = useMemo(() => {
    if (selectedType === 'ALL') return activities;
    return activities.filter((item) => item.activityType === selectedType);
  }, [activities, selectedType]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;
    setSubmitting(true);
    try {
      await onCreateActivity({
        title,
        description,
        scheduleText,
        location,
        activityType,
        status,
        imageKey,
        registrationUrl,
      });
      setTitle('');
      setDescription('');
      setRegistrationUrl('');
      setModalOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="activities" className="py-20 lg:py-24 bg-white border-b border-[#F0EAE9]">
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-semibold text-[#B91C26]">
              กิจกรรมชุมนุม · Workshops & Events
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1A1617] text-balance">
              กิจกรรมที่เปิดพื้นที่ให้ลงมือสร้างจริง
            </h2>
            <p className="text-sm text-[#524A4C] leading-relaxed">
              วัน เวลา และสถานที่ทำกิจกรรมจะประกาศแจ้งล่วงหน้าตามแต่ละรอบกิจกรรม
              ติดตามอัปเดตได้จากหน้านี้หรือทาง IG และ Line ของชุมนุม
            </p>
          </div>

          {user && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#B91C26] hover:bg-[#99151E] rounded-lg transition-colors whitespace-nowrap shrink-0 self-start md:self-auto cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>เพิ่มกิจกรรม</span>
            </button>
          )}
        </div>

        {/* Category Filter Tabs */}
        <div className="mt-8 flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedType('ALL')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedType === 'ALL'
                ? 'bg-[#1A1617] text-white'
                : 'bg-[#FAF7F7] text-[#524A4C] hover:text-[#1A1617]'
            }`}
          >
            ทั้งหมด
          </button>
          {ACTIVITY_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setSelectedType(type)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedType === type
                  ? 'bg-[#1A1617] text-white'
                  : 'bg-[#FAF7F7] text-[#524A4C] hover:text-[#1A1617]'
              }`}
            >
              {type}
            </button>
          ))}
        </div>

        {/* Activities Grid */}
        <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-7">
          {filtered.map((item) => {
            const canDelete =
              Boolean(user) &&
              !item.isSample &&
              (item.authorId === user?.uid || isAdmin);
            const targetLink = item.registrationUrl || googleFormUrl;

            return (
              <article
                key={item.id}
                className="flex flex-col bg-white border border-[#EAE2E2] rounded-xl overflow-hidden"
              >
                <div className="aspect-[4/3] bg-[#FAF7F7] overflow-hidden">
                  <ClubImage
                    imageKey={item.imageKey}
                    fallbackTitle={item.title}
                    className="w-full h-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                  />
                </div>

                <div className="p-6 flex-1 flex flex-col">
                  {/* Quiet unboxed metadata line */}
                  <div className="flex items-center justify-between gap-2 text-xs text-[#625A5C]">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#B91C26]">
                        {item.activityType}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{item.status}</span>
                    </div>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => void onDeleteActivity(item.id)}
                        aria-label="ลบกิจกรรม"
                        className="p-1 text-[#7D7375] hover:text-[#B91C26] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <h3 className="font-display text-lg font-semibold text-[#1A1617] mt-2 leading-snug">
                    {item.title}
                  </h3>

                  <p className="text-sm text-[#524A4C] leading-relaxed mt-2 flex-1">
                    {item.description}
                  </p>

                  <div className="mt-5 pt-4 border-t border-[#F2ECEC] space-y-1.5 text-xs text-[#524A4C]">
                    <p>
                      <span className="text-[#7D7375]">กำหนดการ:</span>{' '}
                      <span className="font-medium text-[#1A1617]">
                        {item.scheduleText}
                      </span>
                    </p>
                    <p>
                      <span className="text-[#7D7375]">สถานที่:</span>{' '}
                      <span className="font-medium text-[#1A1617]">
                        {item.location}
                      </span>
                    </p>
                  </div>

                  {item.status === 'เปิดลงทะเบียน' && targetLink && (
                    <a
                      href={targetLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#B91C26] hover:text-[#8F131B]"
                    >
                      <span>ลงทะเบียนเข้าร่วมผ่านฟอร์ม</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Add Activity Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#1A1617]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[#EAE2E2] rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 sm:p-7">
            <div className="flex items-center justify-between pb-4 border-b border-[#F0EAE9]">
              <h3 className="font-display text-lg font-bold text-[#1A1617]">
                เพิ่มกิจกรรมชุมนุมใหม่
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="ปิดหน้าต่าง"
                className="p-2 text-[#625A5C] hover:text-[#1A1617] rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreate(e)} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#1A1617] mb-1.5">
                  ชื่อกิจกรรม *
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.ACTIVITY_TITLE}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="เช่น KKU Startup Pitch Night #1"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E2D8D8] rounded-lg focus:outline-none focus:border-[#B91C26]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#1A1617] mb-1.5">
                    ประเภทกิจกรรม
                  </label>
                  <select
                    value={activityType}
                    onChange={(e) => setActivityType(e.target.value as ActivityType)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#E2D8D8] rounded-lg bg-white focus:outline-none focus:border-[#B91C26]"
                  >
                    {ACTIVITY_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1A1617] mb-1.5">
                    สถานะกิจกรรม
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ActivityStatus)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#E2D8D8] rounded-lg bg-white focus:outline-none focus:border-[#B91C26]"
                  >
                    {ACTIVITY_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#1A1617] mb-1.5">
                    วันและเวลา *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.ACTIVITY_SCHEDULE}
                    value={scheduleText}
                    onChange={(e) => setScheduleText(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#E2D8D8] rounded-lg focus:outline-none focus:border-[#B91C26]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1A1617] mb-1.5">
                    สถานที่ *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.ACTIVITY_LOCATION}
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#E2D8D8] rounded-lg focus:outline-none focus:border-[#B91C26]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1A1617] mb-1.5">
                  ภาพประกอบ
                </label>
                <select
                  value={imageKey}
                  onChange={(e) => setImageKey(e.target.value as ImageKey)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E2D8D8] rounded-lg bg-white focus:outline-none focus:border-[#B91C26]"
                >
                  <option value="hackathon">เวิร์กชอป Hackathon</option>
                  <option value="pitch">เวที Pitching / Demo Day</option>
                  <option value="workspace">ห้องแล็บนวัตกรรม</option>
                  <option value="agritech">ต้นแบบฮาร์ดแวร์ AgriTech</option>
                  <option value="campus">แพลตฟอร์มเว็บและแอป</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1A1617] mb-1.5">
                  รายละเอียดกิจกรรม *
                </label>
                <textarea
                  rows={3}
                  required
                  maxLength={FIELD_LIMITS.ACTIVITY_DESCRIPTION}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="อธิบายรูปแบบกิจกรรมและสิ่งที่ผู้เข้าร่วมจะได้รับ"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E2D8D8] rounded-lg focus:outline-none focus:border-[#B91C26]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1A1617] mb-1.5">
                  ลิงก์ลงทะเบียน Google Form (ถ้ามี)
                </label>
                <input
                  type="url"
                  maxLength={FIELD_LIMITS.URL_MAX}
                  value={registrationUrl}
                  onChange={(e) => setRegistrationUrl(e.target.value)}
                  placeholder="https://forms.gle/..."
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E2D8D8] rounded-lg focus:outline-none focus:border-[#B91C26]"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 text-sm font-medium text-[#524A4C] rounded-lg cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-[#B91C26] hover:bg-[#99151E] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'กำลังเผยแพร่...' : 'เผยแพร่กิจกรรม'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
