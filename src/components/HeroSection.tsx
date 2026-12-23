import { ArrowRight } from 'lucide-react';
import { ClubImage } from './ClubImage';

interface HeroSectionProps {
  activityCount: number;
  projectCount: number;
  announcementCount: number;
  recruitmentTerm: string;
}

export function HeroSection({
  activityCount,
  projectCount,
  announcementCount,
  recruitmentTerm,
}: HeroSectionProps) {
  return (
    <section
      id="top"
      className="relative overflow-hidden bg-gradient-to-br from-[#FFF9F9] via-white to-[#FCF1F1] border-b border-[#EFE8E8]"
    >
      {/* Subtle architectural ambient gradient accent inspired by reference layout */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 w-[460px] h-[460px] rounded-full bg-gradient-to-br from-[#E11D2E]/12 via-[#F97373]/10 to-transparent blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 -left-20 w-[340px] h-[340px] rounded-full bg-[#B91C26]/5 blur-3xl"
      />

      {/* Minimalist red geometric line-art accents echoing reference aesthetic */}
      <svg
        aria-hidden="true"
        className="pointer-events-none hidden lg:block absolute top-14 left-12 w-7 h-7 text-[#D62839]/40"
        viewBox="0 0 28 28"
        fill="none"
      >
        <circle cx="14" cy="14" r="11" stroke="currentColor" strokeWidth="1.75" />
      </svg>
      <svg
        aria-hidden="true"
        className="pointer-events-none hidden lg:block absolute bottom-16 left-[34%] w-12 h-5 text-[#B91C26]/35"
        viewBox="0 0 48 16"
        fill="none"
      >
        <path
          d="M2 12L9 4L16 12L23 4L30 12L37 4L44 12"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      <div className="relative max-w-[1200px] mx-auto px-5 sm:px-8 pt-14 pb-20 lg:pt-20 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          {/* Left Column: Crisp Editorial Proposition */}
          <div className="lg:col-span-5 space-y-6">
            <p className="text-xs sm:text-sm font-medium text-[#625A5C] tracking-normal">
              มหาวิทยาลัยขอนแก่น <span aria-hidden="true" className="mx-1.5 text-[#C8B9BA]">·</span> ชุมนุมนักศึกษาผู้สร้างนวัตกรรม
            </p>

            <h1 className="font-display text-[clamp(2.25rem,4.1vw,3.5rem)] font-bold leading-[1.16] tracking-tight text-[#1A1617] text-balance">
              เปลี่ยนไอเดียในรั้ว มข.
              <br />
              ให้เป็น{' '}
              <span className="relative inline-block text-[#B91C26]">
                สตาร์ทอัพจริง
                <svg
                  aria-hidden="true"
                  className="absolute -bottom-2 left-0 w-full h-3.5 text-[#D62839]"
                  viewBox="0 0 220 14"
                  fill="none"
                  preserveAspectRatio="none"
                >
                  <path
                    d="M3 10.5C42 4.5 96 2.8 148 5.2C176 6.5 198 8.2 217 6.8"
                    stroke="currentColor"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h1>

            <p className="text-base text-[#524A4C] leading-[1.7] max-w-[46ch]">
              พื้นที่ของนักศึกษามหาวิทยาลัยขอนแก่นที่อยากลงมือสร้างผลิตภัณฑ์ ทดลองโมเดลธุรกิจ
              ร่วมกิจกรรมแข่งขัน และติดตามความคืบหน้างานของสมาชิกในทีมได้อย่างเป็นระบบ
            </p>

            {/* Primary CTA + Underlined Text Link (inspired by reference pair) */}
            <div className="flex flex-wrap items-center gap-6 pt-2">
              <a
                href="#apply"
                className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold text-white bg-[#B91C26] hover:bg-[#99151E] rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B91C26]"
              >
                <span>สมัครเข้าชุมนุม</span>
                <ArrowRight className="w-4 h-4" />
              </a>

              <a
                href="#workspace"
                className="text-sm font-semibold text-[#1A1617] border-b-2 border-[#1A1617]/25 hover:border-[#B91C26] hover:text-[#B91C26] pb-1 transition-colors duration-150 whitespace-nowrap shrink-0"
              >
                ดูตารางงานของสมาชิก
              </a>
            </div>

            <div className="pt-4 text-xs text-[#625A5C] flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>เปิดรับสมัคร {recruitmentTerm}</span>
              <span aria-hidden="true">·</span>
              <span>รับทุกคณะ ทุกชั้นปี</span>
              <span aria-hidden="true">·</span>
              <span>สมัครผ่าน Google Form</span>
            </div>
          </div>

          {/* Right Column: Layered Modern Studio Showcase Collage */}
          <div className="lg:col-span-7 relative">
            <div className="relative pl-0 sm:pl-6 pb-8 sm:pb-12">
              {/* Main Large Showcase Image */}
              <div className="rounded-2xl overflow-hidden bg-white p-2 border border-[#EAE1E1] shadow-[0_20px_50px_-24px_rgba(185,28,38,0.18)]">
                <div className="aspect-[16/10] rounded-xl overflow-hidden bg-[#FAF7F7]">
                  <ClubImage
                    imageKey="workspace"
                    fallbackTitle="ห้องแล็บนวัตกรรม KKU Startup"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>

              {/* Overlapping Secondary Editorial Card (Bottom-Left) */}
              <div className="hidden sm:block absolute -bottom-1 left-0 w-[44%] max-w-[270px] rounded-xl overflow-hidden bg-white p-1.5 border border-[#EAE1E1] shadow-[0_14px_32px_-16px_rgba(26,22,23,0.22)]">
                <div className="aspect-[16/10] rounded-lg overflow-hidden bg-[#FAF7F7]">
                  <ClubImage
                    imageKey="pitch"
                    fallbackTitle="Demo Day Pitching"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="px-2.5 py-2 flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#1A1617]">Demo Day & Pitch</span>
                  <span className="text-[#625A5C]">มข.</span>
                </div>
              </div>

              {/* Compact Crisp Info Card (Bottom-Right) */}
              <div className="mt-4 sm:mt-0 sm:absolute sm:bottom-2 sm:right-4 bg-white rounded-xl border border-[#EAE1E1] shadow-[0_12px_28px_-14px_rgba(26,22,23,0.16)] px-5 py-4">
                <div className="grid grid-cols-3 gap-5 text-center sm:text-left">
                  <div>
                    <p className="font-mono-num text-xl font-semibold text-[#B91C26]">
                      {activityCount}
                    </p>
                    <p className="text-xs text-[#625A5C] whitespace-nowrap">กิจกรรม</p>
                  </div>
                  <div className="border-l border-[#EFE8E8] pl-5">
                    <p className="font-mono-num text-xl font-semibold text-[#1A1617]">
                      {projectCount}
                    </p>
                    <p className="text-xs text-[#625A5C] whitespace-nowrap">ผลงาน</p>
                  </div>
                  <div className="border-l border-[#EFE8E8] pl-5">
                    <p className="font-mono-num text-xl font-semibold text-[#1A1617]">
                      {announcementCount}
                    </p>
                    <p className="text-xs text-[#625A5C] whitespace-nowrap">ข่าวล่าสุด</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
