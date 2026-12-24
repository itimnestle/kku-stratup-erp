# KKU STARTUP ERP — แผนพัฒนา (Roadmap)

อัปเดต 2026-12-24 · ลำดับเดิมมาจาก master prompt §1 (Phase 2 Projects/Tasks, Phase 3 Events/QR Attendance, …)
เจ้าของขอให้ทำ **เช็คชื่อด้วย QR + GPS ก่อน** จึงแยกเป็น Phase 2A และเลื่อนงานอื่นตามลำดับ

| Phase | ขอบเขต | สถานะ |
|---|---|---|
| 1 | ทะเบียนสมาชิก, โครงสร้างองค์กร/วาระ/ตำแหน่ง, RBAC + RLS, สมุดรายชื่อ, โปรไฟล์, admin, import/export, audit | เสร็จบน local — **รอเจ้าของตรวจรับ** (OWNER-xx ใน [phase-1/HANDOVER.md](phase-1/HANDOVER.md)) และยังไม่ commit |
| 1.1 | PWA + แจ้งเตือน (020), app shell มือถือ | เสร็จบน local |
| 1.2 | ปรับ UX ตามเจ้าของ (ธ.ค. 2569): หน้าแรก (Home) แบบปุ่มบริการสำหรับทุกคน, แดชบอร์ดเฉพาะแอดมิน, บัตรสมาชิก (ID badge), ศิษย์เก่าในสมุดรายชื่อ (021), ผังองค์กรสองภาษา, เอาหน้าทักษะออกจากเมนู | เสร็จบน local — 021 ยังไม่ได้รันบนฐานจริง |
| **2A** | **Attendance: กิจกรรมเช็คชื่อ, QR หมุนบนบัตร, สแกน/ค้นหา, GPS geofence, ขอบเขตตามฝ่าย, รายงาน** — [attendance/ATTENDANCE_PLAN.md](attendance/ATTENDANCE_PLAN.md) | **แผนพร้อม รอเจ้าของตอบคำถาม A1–A10** |
| 2B | Projects, Tasks, Cross-department Requests, workflow อนุมัติ (Phase 2 เดิม) | ยังไม่เริ่ม |
| 3 | Events แบบลงทะเบียน (รับสมัคร/จำกัดที่นั่ง), Recruitment — ต่อยอดจาก 2A | ยังไม่เริ่ม |
| 4 | Finance, budget, expenses, assets | ยังไม่เริ่ม |
| 5 | Partnerships CRM, mentors | ยังไม่เริ่ม |
| 6 | Documents, meetings, knowledge base, handover | ยังไม่เริ่ม |
| 7 | Performance, executive KPI, startup portfolio | ยังไม่เริ่ม |

กติกาที่ใช้ทุก Phase (จาก master prompt §0): migration แบบ additive, ข้อมูลทดสอบ synthetic, ไม่ปิด RLS, ไม่ deploy/ไม่ commit โดยไม่ได้รับอนุญาต,
เช็ก [x] เมื่อมีหลักฐานเท่านั้น

โมดูลระบบเดิม (tasks/events/announcements/finance/assets/documents/teams) ยัง frozen ตาม ADR-003 และจะถูกแทนที่ทีละส่วนเมื่อ Phase ที่เกี่ยวข้องเสร็จ
