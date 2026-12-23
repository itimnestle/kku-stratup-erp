import { CLUB_TRACKS } from '../data/clubAssets';

export function AboutSection() {
  return (
    <section id="about" className="py-20 lg:py-24 bg-white border-b border-[#F0EAE9]">
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          {/* Left Editorial Overview */}
          <div className="lg:col-span-5 space-y-5">
            <p className="text-xs font-semibold text-[#B91C26]">
              แนะนำชุมนุม · KKU Startup
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1A1617] leading-snug text-balance">
              คอมมูนิตี้นักศึกษา มข. ที่เชื่อในการลงมือทำมากกว่าแค่ทฤษฎี
            </h2>
            <p className="text-[15px] text-[#524A4C] leading-[1.75]">
              KKU Startup คือพื้นที่รวมตัวของนักศึกษามหาวิทยาลัยขอนแก่นจากหลากหลายคณะ
              ทั้งวิศวกรรมศาสตร์ วิทยาการคอมพิวเตอร์ บริหารธุรกิจ สถาปัตยกรรมศาสตร์ และคณะอื่น ๆ
              เพื่อแลกเปลี่ยนไอเดีย ทดลองสร้างต้นแบบนวัตกรรม และเรียนรู้ทักษะการทำงานแบบสตาร์ทอัพร่วมกัน
            </p>
            <p className="text-[15px] text-[#524A4C] leading-[1.75]">
              ไม่ว่าคุณจะมีไอเดียในหัวอยู่แล้ว หรืออยากเข้ามาเรียนรู้การออกแบบ การเขียนโค้ด
              การตลาด และการนำเสนองานจากศูนย์ ก็สามารถเริ่มต้นร่วมทีมกับเพื่อน ๆ ในชุมนุมได้ทันที
            </p>

            <div className="pt-4 border-t border-[#EFE8E8] grid grid-cols-2 gap-6">
              <div>
                <p className="text-xs text-[#625A5C]">สถาบัน</p>
                <p className="text-sm font-semibold text-[#1A1617] mt-1">
                  มหาวิทยาลัยขอนแก่น
                </p>
              </div>
              <div>
                <p className="text-xs text-[#625A5C]">วันเวลาและสถานที่</p>
                <p className="text-sm font-semibold text-[#1A1617] mt-1">
                  ประกาศนัดหมายตามรอบกิจกรรม
                </p>
              </div>
            </div>
          </div>

          {/* Right Numbered Editorial Tracks (Hairline separated, zero card-in-card clutter) */}
          <div className="lg:col-span-7 divide-y divide-[#EFE8E8] border-t border-b border-[#EFE8E8]">
            {CLUB_TRACKS.map((track) => (
              <div
                key={track.number}
                className="py-6 grid grid-cols-1 sm:grid-cols-12 gap-3 sm:gap-6 items-baseline"
              >
                <div className="sm:col-span-5">
                  <span className="font-mono-num text-xs font-semibold text-[#B91C26]">
                    {track.number}.
                  </span>
                  <h3 className="font-display text-lg font-semibold text-[#1A1617] mt-1">
                    {track.title}
                  </h3>
                  <p className="text-xs font-medium text-[#625A5C] mt-0.5">
                    {track.subtitle}
                  </p>
                </div>
                <p className="sm:col-span-7 text-sm text-[#524A4C] leading-[1.7]">
                  {track.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
