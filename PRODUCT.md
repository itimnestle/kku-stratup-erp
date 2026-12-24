# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Everyone in the KKU Startup student club at Khon Kaen University (มหาวิทยาลัยขอนแก่น) logs in with Google, with three permission levels:

- **ผู้ดูแลระบบ (admin):** manages roles, settings, and has full access.
- **กรรมการบริหาร (committee):** runs the club day to day. They approve applicants, record income and expenses, create activities and take attendance, manage equipment loans, assign work, and publish announcements.
- **สมาชิก (member):** checks announcements and their own tasks, registers for activities, borrows equipment, and follows their startup team.

Users are university students who use the system between classes, on laptops in meetings and on phones at events (for example, attendance at the door).

## Product Purpose

An internal ERP for running the club in one place, replacing scattered Google Forms, spreadsheets, and LINE messages. Success means the committee can answer "who is a member, what money do we have, what is happening, who is doing what, where is our equipment" without digging through chats.

## Positioning

Built for one specific student club and its real workflows (recruitment terms, divisions, startup incubation, faculty-based membership), not a generic ERP. Thai-first.

## Operating Context

- The academic year and term cycle (ภาคการศึกษา) drive recruitment, budgets, and activities.
- The core team (คณะทำงานหลัก) has two boards: the Advisory Board (Club Advisor, Senior Advisor) and the Executive Board (President, Vice President, Executive Secretary, Treasurer).
- There are six departments (ฝ่าย): Marketing, Learning, Technology, Partnerships, People & Community, and Club Coordination. Each department has a Head, a Deputy Head, Senior Associates, and Associates.
- Positions (ตำแหน่ง) are separate from system roles (admin / committee / member). A position describes the person's place in the club; a role describes what they can do in the ERP.
- Activity types are เวิร์กชอป, แฮกกาธอน, Pitching, and มีตติ้ง.
- The four tracks are Ideation & Business Model, Product & Tech Prototyping, Design & Brand Storytelling, and Pitching & Startup Competitions.
- Startup teams the club incubates move through stages and enter competitions.

## Capabilities and Constraints

Modules (all confirmed):

1. **ทะเบียนสมาชิก:** member registry (faculty, year, division, position, status) and applicant review.
2. **การเงิน / งบประมาณ:** income and expense ledger, budget per project or activity, balance.
3. **กิจกรรม + เช็คชื่อ:** create activities, registration, attendance.
4. **ครุภัณฑ์ / ยืม-คืน:** equipment inventory and loan records.
5. **งาน / โปรเจกต์:** task board with assignee, division, due date, priority, and progress (carried over from the previous site).
6. **ประกาศ:** internal announcements.
7. **ทีมสตาร์ทอัพ / ผลงาน:** incubated teams, their stage, and showcase work.
8. **คลังเอกสาร:** document and form links.

Technical constraints:

- ERP only. There is no public website, and every route requires login.
- Stack: React 19 + Vite + Tailwind 4 frontend; Express API on one port (8080); Supabase Postgres through the server only (RLS locks out the Data API); Supabase Auth with Google.
- The server enforces all permissions.

## Brand Commitments

- Name: "KKU Startup", the student club of มหาวิทยาลัยขอนแก่น.
- Thai language UI.
- Logo: the club-supplied KKU Startup logo (`public/brand/kku-startup-logo.webp`, club icon (the K mark): `kku-startup-mark.webp`, `icon-192.png`, `apple-touch-icon.png`, `public/favicon.png`). Use them as supplied; do not redraw them.
- Brand colour: the logo's brick red `#c0361a`, reserved for actions, attention, and waiting counts.
- Phone first: most members use the app on a phone.

## Evidence on Hand

- `src/assets/images/` holds AI-generated placeholder images from the old site. They are not real club photos, are not used by the ERP, and must not be presented as real.
- Track descriptions and sample content in `src/data/clubAssets.ts` are placeholder copy, not real records.
- There is no real member, finance, or inventory data yet, so the app must not invent figures presented as real.

## Product Principles

1. **One source of truth.** Every club record lives here, not in chats or sheets.
2. **The role decides what you see.** Members are not shown committee tools they cannot use.
3. **Fast at the moment of use.** Attendance, loans, and expense entry take seconds, on a phone.
4. **Traceable.** Money, equipment, and approvals record who did what and when.
