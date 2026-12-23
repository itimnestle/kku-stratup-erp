import { useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  Instagram,
  MessageCircle,
  Settings,
  X,
} from 'lucide-react';
import { FIELD_LIMITS, type ClubSettings } from '../types';

interface ApplyContactSectionProps {
  settings: ClubSettings;
  isAdmin: boolean;
  onSaveSettings: (next: ClubSettings) => Promise<void>;
}

const APPLY_STEPS = [
  {
    step: '01',
    title: 'กรอกใบสมัครผ่าน Google Form',
    desc: 'กรอกข้อมูลพื้นฐาน คณะ ชั้นปี และฝ่ายที่สนใจร่วมงานกับ KKU Startup ใช้เวลาไม่เกิน 3 นาที',
  },
  {
    step: '02',
    title: 'ติดตามประกาศผลผ่าน IG และ Line',
    desc: 'ทีมงานจะประกาศรายชื่อและส่งลิงก์เชิญเข้ากลุ่ม Line ของชุมนุมหลังปิดรอบรับสมัคร',
  },
  {
    step: '03',
    title: 'เข้าร่วม First Meet & เริ่มโปรเจกต์',
    desc: 'พบปะเพื่อนต่างคณะ จับกลุ่มไอเดีย และเริ่มติดตามตารางงานร่วมกันผ่านเว็บไซต์นี้',
  },
];

export function ApplyContactSection({
  settings,
  isAdmin,
  onSaveSettings,
}: ApplyContactSectionProps) {
  const [copiedKey, setCopiedKey] = useState<'ig' | 'line' | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<ClubSettings>(settings);

  const handleCopy = async (text: string, key: 'ig' | 'line') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard fallback ignored quietly
    }
  };

  const openEditor = () => {
    setDraft(settings);
    setEditOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveSettings(draft);
      setEditOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {/* How to Apply Section */}
      <section
        id="apply"
        className="py-20 lg:py-24 bg-[#FAF7F7] border-b border-[#EFE8E8]"
      >
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            {/* Left Recruitment CTA Panel */}
            <div className="lg:col-span-5 bg-[#B91C26] text-white rounded-2xl p-8 sm:p-10 space-y-6">
              <p className="text-xs font-medium text-white/80">
                วิธีสมัครสมาชิก · {settings.recruitmentTerm}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold leading-snug text-balance">
                พร้อมเริ่มต้นสร้างโปรเจกต์ไปกับ KKU Startup แล้วหรือยัง?
              </h2>
              <p className="text-sm text-white/85 leading-[1.75]">
                เปิดรับนักศึกษามหาวิทยาลัยขอนแก่นทุกคณะ ทุกชั้นปี ไม่จำเป็นต้องมีพื้นฐานด้านธุรกิจหรือการเขียนโค้ดมาก่อน
                ขอแค่มีความตั้งใจอยากเรียนรู้และลงมือทำจริง
              </p>

              <div className="pt-2 space-y-3">
                <a
                  href={settings.googleFormUrl || 'https://forms.google.com'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-6 py-3.5 text-sm font-semibold text-[#B91C26] bg-white hover:bg-[#FFF3F3] rounded-lg transition-colors whitespace-nowrap"
                >
                  <span>กรอกใบสมัครผ่าน Google Form</span>
                  <ArrowUpRight className="w-4 h-4" />
                </a>
                <p className="text-xs text-white/75">
                  สถานะการรับสมัคร:{' '}
                  {settings.recruitmentOpen
                    ? 'เปิดรับสมัครผ่าน Google Form'
                    : 'ปิดรับสมัครชั่วคราว (ติดตามรอบถัดไปทาง IG / Line)'}
                </p>
              </div>
            </div>

            {/* Right 3-Step Editorial Process */}
            <div className="lg:col-span-7 divide-y divide-[#E9E0E0] border-t border-b border-[#E9E0E0]">
              {APPLY_STEPS.map((item) => (
                <div
                  key={item.step}
                  className="py-7 grid grid-cols-1 sm:grid-cols-12 gap-3 sm:gap-6 items-baseline"
                >
                  <div className="sm:col-span-5">
                    <span className="font-mono-num text-xs font-semibold text-[#B91C26]">
                      ขั้นตอนที่ {item.step}
                    </span>
                    <h3 className="font-display text-lg font-semibold text-[#1A1617] mt-1">
                      {item.title}
                    </h3>
                  </div>
                  <p className="sm:col-span-7 text-sm text-[#524A4C] leading-[1.75]">
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Contact Channels (Instagram & Line) */}
      <section id="contact" className="py-20 bg-white border-b border-[#F0EAE9]">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#B91C26]">
                ช่องทางติดต่อ · Contact KKU Startup
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1A1617]">
                สอบถามข้อมูลหรือติดตามข่าวสารได้ทาง IG และ Line
              </h2>
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={openEditor}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#1A1617] bg-[#FAF7F7] hover:bg-[#EFE8E8] border border-[#E2D8D8] rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>แก้ไขลิงก์ฟอร์ม / IG / Line</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Instagram Card */}
            <div className="border border-[#EAE2E2] rounded-xl p-7 flex flex-col justify-between gap-6 bg-white">
              <div className="space-y-2">
                <div className="flex items-center gap-2.5 text-[#B91C26]">
                  <Instagram className="w-5 h-5" />
                  <span className="text-xs font-semibold">Instagram</span>
                </div>
                <h3 className="font-display text-xl font-bold text-[#1A1617]">
                  {settings.instagramHandle}
                </h3>
                <p className="text-sm text-[#524A4C] leading-relaxed">
                  ติดตามโปสเตอร์กิจกรรม บรรยากาศเวิร์กชอป และประกาศรับสมัครสมาชิกใหม่ล่าสุด
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <a
                  href={settings.instagramUrl || 'https://instagram.com'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#B91C26] hover:bg-[#99151E] rounded-lg transition-colors"
                >
                  <span>เปิด Instagram</span>
                  <ArrowUpRight className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopy(settings.instagramHandle, 'ig')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-[#1A1617] bg-[#FAF7F7] hover:bg-[#F0E8E8] border border-[#E5DCDC] rounded-lg transition-colors cursor-pointer"
                >
                  {copiedKey === 'ig' ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-700" />
                      <span>คัดลอกแล้ว</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>คัดลอกชื่อไอจี</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Line Card */}
            <div className="border border-[#EAE2E2] rounded-xl p-7 flex flex-col justify-between gap-6 bg-white">
              <div className="space-y-2">
                <div className="flex items-center gap-2.5 text-[#B91C26]">
                  <MessageCircle className="w-5 h-5" />
                  <span className="text-xs font-semibold">Line Official / กลุ่มชุมนุม</span>
                </div>
                <h3 className="font-display text-xl font-bold text-[#1A1617]">
                  {settings.lineId}
                </h3>
                <p className="text-sm text-[#524A4C] leading-relaxed">
                  ช่องทางหลักสำหรับแจ้งนัดหมายวัน-เวลาและสถานที่ทำกิจกรรม รวมถึงสอบถามรายละเอียดการสมัคร
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <a
                  href={settings.lineUrl || 'https://line.me'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#1A1617] hover:bg-[#332C2E] rounded-lg transition-colors"
                >
                  <span>ติดต่อผ่าน Line</span>
                  <ArrowUpRight className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopy(settings.lineId, 'line')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-[#1A1617] bg-[#FAF7F7] hover:bg-[#F0E8E8] border border-[#E5DCDC] rounded-lg transition-colors cursor-pointer"
                >
                  {copiedKey === 'line' ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-700" />
                      <span>คัดลอกแล้ว</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>คัดลอก Line ID</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Editorial Footer */}
      <footer className="bg-[#FAF7F7] py-12">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <p className="font-display text-lg font-bold text-[#B91C26]">
              KKU Startup.
            </p>
            <p className="text-xs text-[#625A5C] mt-1">
              ชุมนุมนักศึกษา KKU Startup · มหาวิทยาลัยขอนแก่น
            </p>
          </div>

          <nav
            aria-label="ลิงก์ท้ายหน้า"
            className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-[#524A4C]"
          >
            <a href="#about" className="hover:text-[#B91C26]">
              แนะนำชุมนุม
            </a>
            <a href="#activities" className="hover:text-[#B91C26]">
              กิจกรรม
            </a>
            <a href="#workspace" className="hover:text-[#B91C26]">
              ตารางงานทีม
            </a>
            <a href="#showcase" className="hover:text-[#B91C26]">
              ผลงาน
            </a>
            <a href="#news" className="hover:text-[#B91C26]">
              ข่าวประกาศ
            </a>
            <a href="#apply" className="hover:text-[#B91C26]">
              วิธีสมัคร
            </a>
            <a href="#contact" className="hover:text-[#B91C26]">
              ติดต่อเรา
            </a>
          </nav>

          <p className="text-xs text-[#7D7375]">
            © {new Date().getFullYear()} KKU Startup
          </p>
        </div>
      </footer>

      {/* Admin Club Links Editor Modal */}
      {editOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#1A1617]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[#EAE2E2] rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 sm:p-7">
            <div className="flex items-center justify-between pb-4 border-b border-[#F0EAE9]">
              <h3 className="font-display text-lg font-bold text-[#1A1617]">
                ตั้งค่าลิงก์สมัครและช่องทางติดต่อชุมนุม
              </h3>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                aria-label="ปิดหน้าต่าง"
                className="p-2 text-[#625A5C] hover:text-[#1A1617] rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSave(e)} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#1A1617] mb-1.5">
                  ลิงก์ Google Form รับสมัครสมาชิก
                </label>
                <input
                  type="url"
                  maxLength={FIELD_LIMITS.URL_MAX}
                  value={draft.googleFormUrl}
                  onChange={(e) =>
                    setDraft({ ...draft, googleFormUrl: e.target.value })
                  }
                  placeholder="https://forms.gle/..."
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E2D8D8] rounded-lg focus:outline-none focus:border-[#B91C26]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#1A1617] mb-1.5">
                    ชื่อบัญชี Instagram *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.HANDLE_MAX}
                    value={draft.instagramHandle}
                    onChange={(e) =>
                      setDraft({ ...draft, instagramHandle: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 text-sm border border-[#E2D8D8] rounded-lg focus:outline-none focus:border-[#B91C26]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1A1617] mb-1.5">
                    ลิงก์ Instagram
                  </label>
                  <input
                    type="url"
                    maxLength={FIELD_LIMITS.URL_MAX}
                    value={draft.instagramUrl}
                    onChange={(e) =>
                      setDraft({ ...draft, instagramUrl: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 text-sm border border-[#E2D8D8] rounded-lg focus:outline-none focus:border-[#B91C26]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#1A1617] mb-1.5">
                    Line ID / ชื่อกลุ่ม Line *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.HANDLE_MAX}
                    value={draft.lineId}
                    onChange={(e) =>
                      setDraft({ ...draft, lineId: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 text-sm border border-[#E2D8D8] rounded-lg focus:outline-none focus:border-[#B91C26]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1A1617] mb-1.5">
                    ลิงก์เชิญ Line / OpenChat
                  </label>
                  <input
                    type="url"
                    maxLength={FIELD_LIMITS.URL_MAX}
                    value={draft.lineUrl}
                    onChange={(e) =>
                      setDraft({ ...draft, lineUrl: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 text-sm border border-[#E2D8D8] rounded-lg focus:outline-none focus:border-[#B91C26]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <div>
                  <label className="block text-xs font-semibold text-[#1A1617] mb-1.5">
                    รอบการรับสมัคร *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.HANDLE_MAX}
                    value={draft.recruitmentTerm}
                    onChange={(e) =>
                      setDraft({ ...draft, recruitmentTerm: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 text-sm border border-[#E2D8D8] rounded-lg focus:outline-none focus:border-[#B91C26]"
                  />
                </div>
                <label className="flex items-center gap-2 pt-5 text-sm text-[#1A1617] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.recruitmentOpen}
                    onChange={(e) =>
                      setDraft({ ...draft, recruitmentOpen: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#B91C26]"
                  />
                  <span>กำลังเปิดรับสมัครสมาชิก</span>
                </label>
              </div>

              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="px-4 py-2.5 text-sm font-medium text-[#524A4C] rounded-lg cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-[#B91C26] hover:bg-[#99151E] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่า'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
