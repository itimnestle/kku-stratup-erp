# การพัฒนาและการจัดการ Branch

## Branch

| Branch | หน้าที่ | ใครแก้ได้ |
|---|---|---|
| `main` | โค้ดที่ใช้งานจริง (production) | รับโค้ดผ่าน PR จาก `test` เท่านั้น |
| `test` | รวมงานของทุกคนเพื่อทดสอบก่อนขึ้นจริง | รับโค้ดผ่าน PR จาก branch ของ dev เท่านั้น |
| `nest` | branch งานของ Nest | Nest push ได้ตรง |
| `boat` | branch งานของ Boat | Boat push ได้ตรง |
| `bank` | branch งานของ Bank | Bank push ได้ตรง |

```
nest ─┐
boat ─┼──(PR + CI ผ่าน)──▶ test ──(PR + CI ผ่าน)──▶ main
bank ─┘
```

- ห้าม push ตรงเข้า `test` และ `main` ต้องเปิด Pull Request เสมอ
- PR ทุกอันต้องผ่าน CI (`lint-and-build`: `npm run lint` + `npm run build`) ก่อน merge
- `test` → `main` ทำเมื่อทดสอบบน `test` แล้วพร้อมขึ้นจริง

## รอบการทำงานของ dev

```bash
# 1. เริ่มงาน: ดึงของล่าสุดจาก test เข้า branch ตัวเอง
git switch nest            # หรือ boat / bank
git fetch origin
git merge origin/test      # หรือ git rebase origin/test ถ้าถนัด

# 2. ทำงาน แล้ว commit
npm run lint && npm run build
git add <ไฟล์ที่แก้>
git commit -m "feat(finance): เพิ่มตัวกรองตามงบ"
git push origin nest

# 3. เปิด PR เข้า test
gh pr create --base test --head nest --fill
```

หลัง PR ของคนอื่น merge เข้า `test` แล้ว ให้ทุกคนทำข้อ 1 ซ้ำ เพื่อลดการชนกันของโค้ด

### ถ้าโค้ดชนกัน (conflict)

แก้ใน branch ของตัวเอง (`git merge origin/test` แล้วแก้ไฟล์ที่ชน) จากนั้น push ใหม่ PR จะอัปเดตเอง ห้ามแก้ conflict โดย push ตรงเข้า `test`

## ชื่อ commit

ใช้รูปแบบ `ประเภท(ส่วน): ข้อความ` เช่น

- `feat(events): เช็คชื่อด้วยรหัสนักศึกษา`
- `fix(assets): คืนของแล้วสถานะไม่อัปเดต`
- `db: เพิ่มตาราง sponsors` (มี migration ใหม่)
- `docs: อัปเดตขั้นตอนติดตั้ง`

## ฐานข้อมูล (migration)

- เพิ่มไฟล์ใหม่ใน `server/migrations/` เป็นลำดับถัดไป เช่น `004_xxx.sql` ห้ามแก้ไฟล์ที่ merge ไปแล้ว
- ถ้า 2 คนสร้างเลขซ้ำกัน คนที่ merge ทีหลังเปลี่ยนเลขของตัวเองก่อน merge
- รัน `npm run db:migrate` กับฐานข้อมูลทดสอบก่อนเปิด PR

## ความลับ

`.env` ไม่ขึ้น git (ดู `.env.example`) ห้ามใส่คีย์ Supabase หรือรหัสฐานข้อมูลลงในโค้ด PR หรือ issue

## แผนที่โค้ด (Graphify)

โปรเจกต์นี้มี knowledge graph ของโค้ดอยู่ใน `graphify-out/`

- `graphify-out/GRAPH_REPORT.md`: สรุปโครงสร้าง กลุ่มโมดูล และจุดเชื่อมสำคัญ
- `graphify-out/graph.html`: เปิดในเบราว์เซอร์เพื่อดูกราฟแบบโต้ตอบ
- อัปเดตกราฟหลังแก้โค้ด: `graphify update .` (ติดตั้งด้วย `uv tool install "graphifyy[sql]"`)
- ถามคำถามจากกราฟ: `graphify query "การอนุมัติใบเบิกทำงานยังไง"`

ดูแผนพัฒนาและการแบ่งงานที่ [ROADMAP.md](ROADMAP.md)
