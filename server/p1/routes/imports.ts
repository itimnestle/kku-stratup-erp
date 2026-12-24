import { createHash } from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import * as XLSX from 'xlsx';
import { escapeCell, LABEL } from '../../../src/shared/p1';
import { ApiError, h, ok, rateLimit, withActor, type Tx, jb } from '../core';
import {
  buildRow,
  IMPORT_COLUMNS,
  IMPORT_MAX_BYTES,
  IMPORT_MAX_ROWS,
  mapHeaders,
  readSheet,
  type ImportKey,
  type ImportMode,
  type Lookups,
  type RowError,
} from '../import-parse';
import { isUuid, uuidParam } from '../input';
import { memberRows, readFilters } from './members';

/** Thai labels for every field an import error can name (template columns + row-level keys). */
const COLUMN_LABELS: Record<string, string> = {
  ...Object.fromEntries(IMPORT_COLUMNS.map((c) => [c.key, c.th])),
  row: 'ทั้งแถว',
  contacts: 'ช่องทางติดต่อ',
};

export const imports = Router();

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: IMPORT_MAX_BYTES, files: 1, fields: 4 } });

async function need(tx: Tx, code: string) {
  const [{ allowed }] = await tx`select app.has_perm(${code}) as allowed`;
  if (!allowed) throw new ApiError(403, 'FORBIDDEN', 'คุณไม่มีสิทธิ์ทำรายการนี้');
}

function sendSheet(res: import('express').Response, rows: unknown[][], name: string, format: 'csv' | 'xlsx') {
  const safe = rows.map((r) => r.map(escapeCell));
  if (format === 'xlsx') {
    const ws = XLSX.utils.aoa_to_sheet(safe);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'data');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${name}.xlsx"`);
    res.send(buf);
    return;
  }
  const csv = safe.map((r) => r.map((c) => (/[",\r\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${name}.csv"`);
  res.send('﻿' + csv);
}

// ── Template ──
imports.get(
  '/imports/template',
  h(async (req, res) => {
    await withActor(req, (tx) => need(tx, 'imports.manage'));
    const format = req.query.format === 'xlsx' ? 'xlsx' : 'csv';
    sendSheet(
      res,
      [
        IMPORT_COLUMNS.map((c) => c.key),
        IMPORT_COLUMNS.map((c) => ('note' in c ? `${c.th} — ${c.note}` : c.th)),
      ],
      'kku-startup-member-import-template',
      format
    );
  })
);

// ── Jobs (own) ──
imports.get(
  '/imports',
  h(async (req, res) => {
    const rows = await withActor(req, async (tx) => {
      await need(tx, 'imports.manage');
      return tx`
        select id, mode, status, row_count, valid_count, error_count, summary, created_at, committed_at, expires_at
        from public.import_jobs order by created_at desc limit 50`;
    });
    ok(res, rows);
  })
);

// ── Preview (validate + stage; nothing is written to member tables) ──
imports.post(
  '/imports/preview',
  rateLimit('import', 20, 60_000),
  upload.single('file'),
  h(async (req, res) => {
    const file = req.file;
    if (!file) throw new ApiError(400, 'VALIDATION', 'กรุณาเลือกไฟล์', { file: 'กรุณาเลือกไฟล์' });
    const mode: ImportMode = req.body?.mode === 'UPDATE' ? 'UPDATE' : 'CREATE_ONLY';
    const key = String(req.body?.idempotencyKey ?? '');
    if (!isUuid(key)) throw new ApiError(400, 'VALIDATION', 'idempotencyKey ไม่ถูกต้อง');
    const sha = createHash('sha256').update(file.buffer).digest('hex');

    const sheet = readSheet(file.buffer, file.originalname || 'upload');
    if (sheet.length < 2) throw new ApiError(400, 'VALIDATION', 'ไม่พบแถวข้อมูล (แถวแรกต้องเป็นหัวคอลัมน์)');
    const { map, unknown } = mapHeaders(sheet[0]);
    // The template's second row holds Thai descriptions; skip it if present.
    let body = sheet.slice(1);
    if (body[0] && body[0].some((c, i) => map[i] && IMPORT_COLUMNS.some((col) => 'note' in col && c.startsWith(`${col.th} — `)))) {
      body = body.slice(1);
    }
    if (body.length === 0) throw new ApiError(400, 'VALIDATION', 'ไม่พบแถวข้อมูล');
    if (body.length > IMPORT_MAX_ROWS) throw new ApiError(400, 'VALIDATION', `นำเข้าได้ครั้งละไม่เกิน ${IMPORT_MAX_ROWS} แถว`);

    const result = await withActor(req, async (tx) => {
      await need(tx, 'imports.manage');
      const faculties = await tx`select id, code from public.faculties where is_active`;
      const majors = await tx`select m.id, m.code, f.code as faculty_code, m.faculty_id from public.majors m
                              join public.faculties f on f.id = m.faculty_id where m.is_active`;
      const lookups: Lookups = {
        faculties: new Map(faculties.map((f) => [f.code as string, f.id as string])),
        majors: new Map(majors.map((m) => [`${m.facultyCode}/${m.code}`, { id: m.id as string, facultyId: m.facultyId as string }])),
      };

      const errors: RowError[] = [];
      const payloads: Record<string, unknown>[] = [];
      const studentIds = new Map<string, number>();
      const memberCodes = new Map<string, number>();
      const names = new Map<string, number>();
      const warnings: RowError[] = [];

      body.forEach((cells, i) => {
        const rowNo = i + 2;
        const record: Partial<Record<ImportKey, string>> = {};
        map.forEach((k, idx) => {
          if (k) record[k] = cells[idx] ?? '';
        });
        const built = buildRow(record, rowNo, mode, lookups);
        errors.push(...built.errors);
        const sid = record.student_id?.trim().toUpperCase();
        if (sid) {
          if (studentIds.has(sid)) errors.push({ row: rowNo, field: 'student_id', message: `รหัสนักศึกษาซ้ำกับแถว ${studentIds.get(sid)}` });
          else studentIds.set(sid, rowNo);
        }
        const code = record.member_code?.trim();
        if (mode === 'UPDATE' && code) {
          if (memberCodes.has(code)) errors.push({ row: rowNo, field: 'member_code', message: `รหัสสมาชิกซ้ำกับแถว ${memberCodes.get(code)}` });
          else memberCodes.set(code, rowNo);
        }
        const name = `${record.first_name_th ?? ''} ${record.last_name_th ?? ''}`.trim().toLowerCase();
        if (mode === 'CREATE_ONLY' && name) {
          if (names.has(name)) warnings.push({ row: rowNo, field: 'first_name_th', message: `ชื่อซ้ำกับแถว ${names.get(name)} — ตรวจสอบว่าไม่ใช่คนเดียวกัน` });
          else names.set(name, rowNo);
        }
        if (built.payload) payloads.push(built.payload);
      });

      // Database duplicate checks (visible rows only; the RPC re-checks under constraints).
      if (studentIds.size) {
        const ids = [...studentIds.keys()];
        const existing = await tx`
          select upper(p.student_id) as sid, m.member_code from public.member_private p join public.members m on m.id = p.member_id
          where upper(p.student_id) = any(${ids})`;
        for (const e of existing) {
          const row = studentIds.get(e.sid as string)!;
          const updatingSame = mode === 'UPDATE' && body[row - 2] && map.includes('member_code') &&
            body[row - 2][map.indexOf('member_code')] === e.memberCode;
          if (!updatingSame) errors.push({ row, field: 'student_id', message: 'รหัสนักศึกษานี้มีในทะเบียนแล้ว' });
        }
      }
      if (mode === 'CREATE_ONLY' && names.size) {
        const existing = await tx`
          select lower(first_name_th || ' ' || last_name_th) as name from public.members
          where lower(first_name_th || ' ' || last_name_th) = any(${[...names.keys()]})`;
        for (const e of existing) {
          warnings.push({ row: names.get(e.name as string)!, field: 'first_name_th', message: 'มีสมาชิกชื่อนี้ในทะเบียนแล้ว — ตรวจสอบก่อนยืนยัน' });
        }
      }
      if (mode === 'UPDATE' && memberCodes.size) {
        const existing = await tx`select member_code, version from public.members where member_code = any(${[...memberCodes.keys()]})`;
        const found = new Map(existing.map((e) => [e.memberCode as string, Number(e.version)]));
        for (const [code, row] of memberCodes) {
          const version = Number(body[row - 2][map.indexOf('expected_version')]);
          if (!found.has(code)) errors.push({ row, field: 'member_code', message: 'ไม่พบรหัสสมาชิกนี้ หรือไม่มีสิทธิ์แก้ไข' });
          else if (found.get(code) !== version) errors.push({ row, field: 'expected_version', message: 'ข้อมูลถูกแก้ไขหลังส่งออก กรุณาส่งออกไฟล์ใหม่' });
        }
      }

      errors.sort((a, b) => a.row - b.row);
      const errorRows = new Set(errors.map((e) => e.row)).size;
      const summary = {
        unknown_columns: unknown.slice(0, 20),
        errors: errors.slice(0, 300),
        warnings: warnings.slice(0, 100),
      };
      const [{ staged }] = await tx`
        select app.stage_import(${jb({
          idempotency_key: key,
          file_sha256: sha,
          mode,
          row_count: body.length,
          valid_count: body.length - errorRows,
          error_count: errors.length,
          summary,
          rows: errors.length ? [] : payloads,
        })}::jsonb) as staged`;
      return {
        job: staged,
        mode,
        rowCount: body.length,
        validCount: body.length - errorRows,
        errorCount: errors.length,
        errors: summary.errors,
        warnings: summary.warnings,
        unknownColumns: summary.unknown_columns,
        columnLabels: COLUMN_LABELS,
        sample: errors.length ? [] : payloads.slice(0, 5),
      };
    });
    ok(res, result);
  })
);

// ── Commit ──
imports.post(
  '/imports/:id/commit',
  rateLimit('import', 20, 60_000),
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    try {
      const result = await withActor(req, async (tx) => (await tx`select app.commit_import(${id}) as r`)[0].r);
      ok(res, result);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? 'UNKNOWN';
      // The failed transaction rolled back completely; record the failure separately.
      if (!['KK404', '42501'].includes(code)) {
        try {
          await withActor(req, (tx) => tx`select app.fail_import(${id}, ${code})`);
        } catch {
          /* the original error is what matters */
        }
      }
      throw err;
    }
  })
);

// ── Export ──
const BASIC_FIELDS = {
  member_code: 'รหัสสมาชิก',
  version: 'เวอร์ชัน',
  honorific: 'คำนำหน้า',
  first_name_th: 'ชื่อ (ไทย)',
  last_name_th: 'นามสกุล (ไทย)',
  first_name_en: 'ชื่อ (อังกฤษ)',
  last_name_en: 'นามสกุล (อังกฤษ)',
  nickname: 'ชื่อเล่น',
  member_type: 'ประเภทสมาชิก',
  status: 'สถานะ',
  joined_on: 'วันที่เข้าร่วม',
  faculty: 'คณะ',
  major: 'สาขา',
  year_of_study: 'ชั้นปี',
  department: 'ฝ่าย',
  position: 'ตำแหน่ง',
} as const;
const SENSITIVE_FIELDS = {
  student_id: { label: 'รหัสนักศึกษา', perm: 'members.private.read' },
  kku_email: { label: 'อีเมล KKU', perm: 'contacts.private.read' },
  personal_email: { label: 'อีเมลส่วนตัว', perm: 'contacts.private.read' },
  phone: { label: 'เบอร์โทร', perm: 'contacts.private.read' },
  line: { label: 'LINE ID', perm: 'contacts.private.read' },
} as const;
type ExportField = keyof typeof BASIC_FIELDS | keyof typeof SENSITIVE_FIELDS;

imports.post(
  '/members/export',
  rateLimit('export', 10, 60_000),
  h(async (req, res) => {
    const body = (req.body ?? {}) as { format?: unknown; fields?: unknown; filters?: unknown };
    const format = body.format === 'xlsx' ? 'xlsx' : 'csv';
    const requested = Array.isArray(body.fields) ? body.fields.filter((f): f is string => typeof f === 'string') : [];
    const fields = requested.filter((f): f is ExportField => f in BASIC_FIELDS || f in SENSITIVE_FIELDS);
    if (!fields.length || fields.length !== requested.length) {
      throw new ApiError(400, 'VALIDATION', 'เลือกคอลัมน์ที่ต้องการส่งออก', { fields: 'มีคอลัมน์ที่ไม่อนุญาต หรือยังไม่ได้เลือก' });
    }
    const sensitive = fields.filter((f) => f in SENSITIVE_FIELDS) as (keyof typeof SENSITIVE_FIELDS)[];
    const filters = readFilters(body.filters && typeof body.filters === 'object' ? (body.filters as Record<string, unknown>) : {});

    const rows = await withActor(req, async (tx) => {
      await need(tx, 'exports.basic');
      if (sensitive.length) {
        await need(tx, 'exports.sensitive');
        for (const f of sensitive) await need(tx, SENSITIVE_FIELDS[f].perm);
      }
      const data = await tx`
        select m.member_code, m.version, m.honorific, m.first_name_th, m.last_name_th, m.first_name_en, m.last_name_en,
               m.nickname, m.member_type, m.status, m.joined_on, fa.name_th as faculty, mj.name_th as major, ma.year_of_study,
               pa.department_th as department, pa.position_th as position
               ${sensitive.includes('student_id') ? tx`, (select student_id from public.member_private x where x.member_id = m.id) as student_id` : tx``}
               ${sensitive.includes('kku_email') ? tx`, (select value from public.member_contacts c where c.member_id = m.id and c.kind = 'KKU_EMAIL') as kku_email` : tx``}
               ${sensitive.includes('personal_email') ? tx`, (select value from public.member_contacts c where c.member_id = m.id and c.kind = 'PERSONAL_EMAIL') as personal_email` : tx``}
               ${sensitive.includes('phone') ? tx`, (select value from public.member_contacts c where c.member_id = m.id and c.kind = 'PHONE') as phone` : tx``}
               ${sensitive.includes('line') ? tx`, (select value from public.member_contacts c where c.member_id = m.id and c.kind = 'LINE') as line` : tx``}
        ${memberRows(tx, filters)}
        order by m.member_code
        limit 5000`;
      await tx`select app.log_access(${sensitive.length ? 'export.sensitive' : 'export.basic'}, 'member', null,
                                     ${jb({ fields, count: data.length, format })}::jsonb)`;
      return data;
    });

    const header = fields.map((f) => (f in BASIC_FIELDS ? BASIC_FIELDS[f as keyof typeof BASIC_FIELDS] : SENSITIVE_FIELDS[f as keyof typeof SENSITIVE_FIELDS].label));
    const out = rows.map((r) =>
      fields.map((f) => {
        const camelKey = f.replace(/_([a-z])/g, (_m, c: string) => c.toUpperCase());
        const value = r[camelKey];
        if (f === 'member_type') return LABEL.memberType[value as keyof typeof LABEL.memberType] ?? value;
        if (f === 'status') return LABEL.memberStatus[value as keyof typeof LABEL.memberStatus] ?? value;
        return value ?? '';
      })
    );
    // Club-local date (Asia/Bangkok), so an export made after 17:00 UTC carries the right day.
    const stamp = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
    sendSheet(res, [header, ...out], `kku-startup-members-${stamp}`, format);
  })
);
