import type {
  ActivityItem,
  AnnouncementItem,
  ClubSettings,
  ImageKey,
  MemberTaskItem,
  ProjectItem,
} from '../types';

export const CLUB_IMAGES: Record<Exclude<ImageKey, 'none'>, { src: string; alt: string; label: string }> = {
  workspace: {
    src: '/src/assets/images/hero_startup_workspace_1798049234733.jpg',
    alt: 'นักศึกษาชุมนุม KKU Startup ร่วมกันระดมความคิดและออกแบบต้นแบบผลิตภัณฑ์ในห้องปฏิบัติการนวัตกรรม',
    label: 'ห้องแล็บนวัตกรรม',
  },
  pitch: {
    src: '/src/assets/images/hero_pitch_stage_1798049235037.jpg',
    alt: 'นักศึกษานำเสนอแผนธุรกิจบนเวที Demo Day ของชุมนุม KKU Startup มหาวิทยาลัยขอนแก่น',
    label: 'เวที Pitching',
  },
  agritech: {
    src: '/src/assets/images/showcase_agritech_1798049233197.jpg',
    alt: 'ต้นแบบอุปกรณ์ IoT เกษตรอัจฉริยะและแดชบอร์ดติดตามสภาพดินจากทีมนักศึกษา มข.',
    label: 'ผลงาน AgriTech IoT',
  },
  campus: {
    src: '/src/assets/images/showcase_campus_app_1798049252424.jpg',
    alt: 'แอปพลิเคชันและเว็บแพลตฟอร์มสำหรับนักศึกษามหาวิทยาลัยขอนแก่น',
    label: 'แพลตฟอร์มเว็บและแอป',
  },
  hackathon: {
    src: '/src/assets/images/activity_hackathon_1798049236958.jpg',
    alt: 'ทีมนักศึกษาเขียนแผนโมเดลธุรกิจและเส้นทางผู้ใช้บนบอร์ดกระจกระหว่างกิจกรรม Hackathon',
    label: 'เวิร์กชอป Hackathon',
  },
};

export const DEFAULT_CLUB_SETTINGS: ClubSettings = {
  googleFormUrl: 'https://forms.google.com',
  instagramHandle: '@kkustartup.official',
  instagramUrl: 'https://instagram.com',
  lineId: '@kkustartup',
  lineUrl: 'https://line.me',
  recruitmentOpen: true,
  recruitmentTerm: 'ภาคการศึกษา 2569',
  isPublished: true,
};

export const CLUB_TRACKS = [
  {
    number: '01',
    title: 'Ideation & Business Model',
    subtitle: 'ปั้นไอเดียให้ตอบโจทย์ตลาดจริง',
    description:
      'ฝึกวิเคราะห์ปัญหาใกล้ตัว ออกแบบ Business Model Canvas และทดสอบสมมติฐานกับผู้ใช้จริงร่วมกับเพื่อนต่างคณะ',
  },
  {
    number: '02',
    title: 'Product & Tech Prototyping',
    subtitle: 'ลงมือสร้างต้นแบบที่ใช้ได้จริง',
    description:
      'พัฒนาเว็บ แอปพลิเคชัน และฮาร์ดแวร์ต้นแบบ (MVP) แบบรวดเร็ว เปิดพื้นที่ให้นักศึกษาสายเทคและสายธุรกิจทำงานร่วมกัน',
  },
  {
    number: '03',
    title: 'Design & Brand Storytelling',
    subtitle: 'ออกแบบประสบการณ์และการสื่อสาร',
    description:
      'สร้าง UI/UX ที่ใช้งานง่าย วางอัตลักษณ์แบรนด์ และผลิตสื่อประชาสัมพันธ์ให้ผลิตภัณฑ์โดดเด่นตั้งแต่รอบแรก',
  },
  {
    number: '04',
    title: 'Pitching & Startup Competitions',
    subtitle: 'เตรียมความพร้อมสู่เวทีระดับประเทศ',
    description:
      'ติวเข้มการทำ Pitch Deck การเล่าเรื่อง และการตอบคำถามกรรมการ เพื่อส่งทีมนักศึกษา มข. ลงสนามแข่งขันและขอทุนสนับสนุน',
  },
];

export const SAMPLE_ANNOUNCEMENTS: AnnouncementItem[] = [
  {
    id: 'sample-ann-1',
    title: 'เปิดรับสมัครสมาชิกใหม่ KKU Startup ประจำปีการศึกษา 2569',
    content:
      'เปิดรับนักศึกษามหาวิทยาลัยขอนแก่นทุกคณะ ทุกชั้นปี ที่สนใจด้านธุรกิจ เทคโนโลยี การออกแบบ หรือการตลาด ไม่จำเป็นต้องมีพื้นฐานมาก่อน กรอกใบสมัครผ่าน Google Form แล้วรอการติดต่อกลับทาง Instagram และ Line กลุ่มชุมนุม',
    category: 'รับสมัคร',
    isPinned: true,
    isPublished: true,
    authorId: 'sample',
    authorName: 'ทีมบริหาร KKU Startup',
    createdAt: '23 ธ.ค. 2569',
    isSample: true,
  },
  {
    id: 'sample-ann-2',
    title: 'แจ้งแนวทางการนัดหมายวัน เวลา และสถานที่ทำกิจกรรมของชุมนุม',
    content:
      'ตารางนัดหมายเวิร์กชอปและมีตติ้งของชุมนุมจะประกาศแจ้งล่วงหน้าตามความเหมาะสมในแต่ละรอบกิจกรรม สมาชิกสามารถติดตามประกาศล่าสุดได้ที่หน้าเว็บไซต์นี้ หรือทางกลุ่ม Line ของชุมนุมโดยตรง',
    category: 'ทั่วไป',
    isPinned: false,
    isPublished: true,
    authorId: 'sample',
    authorName: 'ฝ่ายประสานงานชุมนุม',
    createdAt: '20 ธ.ค. 2569',
    isSample: true,
  },
  {
    id: 'sample-ann-3',
    title: 'เปิดพื้นที่ส่งผลงานโปรเจกต์นักศึกษาขึ้นหน้า Showcase',
    content:
      'ทีมสมาชิกที่มีโปรเจกต์ต้นแบบ แอปพลิเคชัน หรือแผนธุรกิจที่พร้อมนำเสนอ สามารถเข้าสู่ระบบสมาชิกเพื่อเพิ่มผลงานและรูปภาพขึ้นบนหน้าเว็บไซต์ชุมนุมได้ทันที',
    category: 'กิจกรรม',
    isPinned: false,
    isPublished: true,
    authorId: 'sample',
    authorName: 'ฝ่ายสื่อสารและประชาสัมพันธ์',
    createdAt: '16 ธ.ค. 2569',
    isSample: true,
  },
];

export const SAMPLE_ACTIVITIES: ActivityItem[] = [
  {
    id: 'sample-act-1',
    title: 'KKU Startup Ideation & Hackathon Workshop',
    description:
      'กิจกรรมระดมสมองจับกลุ่มข้ามคณะ ทดลองตั้งโจทย์จริงในรั้ว มข. และปั้นต้นแบบผลิตภัณฑ์ภายในสุดสัปดาห์ พร้อมคำแนะนำจากรุ่นพี่ในชุมนุม',
    scheduleText: 'รอประกาศวันเวลา (แจ้งทาง Line & IG)',
    location: 'แจ้งสถานที่เมื่อยืนยันรอบกิจกรรม',
    activityType: 'แฮกกาธอน',
    status: 'เร็วๆ นี้',
    imageKey: 'hackathon',
    registrationUrl: '',
    isPublished: true,
    authorId: 'sample',
    isSample: true,
  },
  {
    id: 'sample-act-2',
    title: 'Demo Day & Pitching Clinic',
    description:
      'ฝึกซ้อมการนำเสนอไอเดียธุรกิจภายใน 3 นาที เรียนรู้โครงสร้าง Pitch Deck และการสื่อสารให้ชัดเจนน่านำไปต่อยอดแข่งขันระดับประเทศ',
    scheduleText: 'รอประกาศวันเวลา (แจ้งล่วงหน้า 7 วัน)',
    location: 'ห้องประชุม / อุทยานวิทยาศาสตร์ มข. (รอสรุป)',
    activityType: 'Pitching',
    status: 'เปิดลงทะเบียน',
    imageKey: 'pitch',
    registrationUrl: '',
    isPublished: true,
    authorId: 'sample',
    isSample: true,
  },
  {
    id: 'sample-act-3',
    title: 'First Meet & Team Matching',
    description:
      'กิจกรรมปฐมนิเทศสมาชิกใหม่ ทำความรู้จักเพื่อนร่วมชุมนุมจากทุกคณะ เลือกฝ่ายที่สนใจ และวางแผนตารางงานร่วมกันตลอดภาคการศึกษา',
    scheduleText: 'หลังปิดรับสมัครสมาชิก (แล้วแต่จะประกาศ)',
    location: 'มหาวิทยาลัยขอนแก่น (แจ้งผ่าน Line กลุ่ม)',
    activityType: 'มีตติ้ง',
    status: 'เร็วๆ นี้',
    imageKey: 'workspace',
    registrationUrl: '',
    isPublished: true,
    authorId: 'sample',
    isSample: true,
  },
];

export const SAMPLE_PROJECTS: ProjectItem[] = [
  {
    id: 'sample-proj-1',
    title: 'AgriSense Isan',
    tagline: 'ระบบเซนเซอร์ IoT วิเคราะห์ความชื้นและธาตุอาหารในดินสำหรับเกษตรกรภาคอีสาน',
    description:
      'ตัวอย่างโปรเจกต์ต้นแบบของนักศึกษาสายวิศวกรรมและธุรกิจที่นำเซนเซอร์ราคาประหยัดมาเชื่อมต่อกับแดชบอร์ดบนแท็บเล็ต เพื่อช่วยวางแผนการให้น้ำและปุ๋ยอย่างแม่นยำ พร้อมพื้นที่ให้สมาชิกเพิ่มผลงานจริงของทีมตนเองได้ตลอดเวลา',
    category: 'AgriTech',
    teamName: 'ทีมตัวอย่าง · KKU Innovators',
    academicYear: '2569',
    imageKey: 'agritech',
    demoUrl: '',
    isPublished: true,
    authorId: 'sample',
    isSample: true,
  },
  {
    id: 'sample-proj-2',
    title: 'KKU Campus Connect',
    tagline: 'เว็บแพลตฟอร์มรวมกิจกรรม ค้นหาทีมแข่ง และจับคู่ทักษะนักศึกษาข้ามคณะ',
    description:
      'ต้นแบบแพลตฟอร์มดิจิทัลสำหรับนักศึกษามหาวิทยาลัยขอนแก่น ช่วยค้นหาเพื่อนร่วมทีมลงแข่งขัน Hackathon และแลกเปลี่ยนความรู้ด้านสตาร์ทอัพอย่างเป็นระบบ',
    category: 'Campus App',
    teamName: 'ทีมตัวอย่าง · Red Brick Lab',
    academicYear: '2569',
    imageKey: 'campus',
    demoUrl: '',
    isPublished: true,
    authorId: 'sample',
    isSample: true,
  },
  {
    id: 'sample-proj-3',
    title: 'Zenith Bio Packaging',
    tagline: 'บรรจุภัณฑ์ชีวภาพจากเศษวัสดุการเกษตรในท้องถิ่นสำหรับร้านอาหารรอบรั้ว มข.',
    description:
      'แนวคิดธุรกิจเพื่อความยั่งยืนที่นำวัสดุเหลือใช้ทางการเกษตรในจังหวัดขอนแก่นมาแปรรูปเป็นบรรจุภัณฑ์ย่อยสลายได้ ทดสอบตลาดนำร่องในกลุ่มร้านค้าและคาเฟ่ใกล้มหาวิทยาลัย',
    category: 'Business Model',
    teamName: 'ทีมตัวอย่าง · Green Spark KKU',
    academicYear: '2569',
    imageKey: 'pitch',
    demoUrl: '',
    isPublished: true,
    authorId: 'sample',
    isSample: true,
  },
];

export const SAMPLE_MEMBER_TASKS: MemberTaskItem[] = [
  {
    id: 'sample-task-1',
    title: 'จัดทำฟอร์มรับสมัครสมาชิกใหม่ผ่าน Google Form และตรวจสอบลิงก์',
    details: 'ตั้งค่าคำถามพื้นฐาน คณะ ชั้นปี ฝ่ายที่สนใจ และเชื่อมลิงก์เข้ากับหน้าเว็บไซต์ชุมนุม',
    assigneeName: 'ตัวแทนฝ่าย Operations',
    division: 'Operations',
    dueDate: '28 ธ.ค. 2569',
    priority: 'high',
    status: 'in_progress',
    progress: 70,
    visibility: 'club',
    ownerId: 'sample',
    isSample: true,
  },
  {
    id: 'sample-task-2',
    title: 'ออกแบบโปสเตอร์โปรโมตเปิดรับสมัครลง Instagram',
    details: 'คุมโทนสีแดง-ขาวให้เข้ากับอัตลักษณ์ชุมนุม KKU Startup ขนาด 4:5 และ Story',
    assigneeName: 'ตัวแทนฝ่าย Design',
    division: 'Design & Creative',
    dueDate: '30 ธ.ค. 2569',
    priority: 'high',
    status: 'review',
    progress: 90,
    visibility: 'club',
    ownerId: 'sample',
    isSample: true,
  },
  {
    id: 'sample-task-3',
    title: 'เตรียมโครงสร้างเนื้อหาเวิร์กชอป Ideation รอบเปิดเทอม',
    details: 'สรุปหัวข้อกิจกรรม ใบงาน Business Model Canvas และประสานงานวิทยากรรุ่นพี่',
    assigneeName: 'ตัวแทนฝ่าย Business',
    division: 'Business & Pitch',
    dueDate: '5 ม.ค. 2570',
    priority: 'medium',
    status: 'todo',
    progress: 20,
    visibility: 'club',
    ownerId: 'sample',
    isSample: true,
  },
  {
    id: 'sample-task-4',
    title: 'อัปเดตหน้าแสดงผลงานนักศึกษาและตรวจสอบการแสดงผลบนมือถือ',
    details: 'ทดสอบการใช้งานระบบติดตามงานและหน้าเว็บชุมนุมทุกขนาดหน้าจอ',
    assigneeName: 'ตัวแทนฝ่าย Tech',
    division: 'Tech & Dev',
    dueDate: '27 ธ.ค. 2569',
    priority: 'medium',
    status: 'done',
    progress: 100,
    visibility: 'club',
    ownerId: 'sample',
    isSample: true,
  },
];
