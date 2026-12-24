import { CircleAlert, Clock3, Link2Off } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Spinner } from '../../../ui/primitives';
import { Notice } from '../card/PublicCardPage';
import { BRAND_MARK } from '../../seasonal/season';
import { thaiDate } from '../../ui';
import { ChartBody, ChartPublicProvider } from './ChartSection';
import type { OrgChart } from './orgTypes';

/**
 * /o/<token> — the org chart through a time-limited share link (024). No sign-in.
 * The server enforces the expiry and returns names, positions and departments only.
 */

type SharedChart = OrgChart & { expiresAt: string };
type Load = { kind: 'loading' } | { kind: 'ok'; chart: SharedChart } | { kind: 'gone' } | { kind: 'error'; message: string };

const until = (iso: string) =>
  new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(
    // shown as the last minute the link works
    new Date(new Date(iso).getTime() - 60_000)
  );

export function PublicOrgPage({ token }: { token: string }) {
  const [load, setLoad] = useState<Load>({ kind: 'loading' });

  useEffect(() => {
    let alive = true;
    fetch(`/api/v1/public/org/${encodeURIComponent(token)}`, { cache: 'no-store' })
      .then(async (res) => {
        if (!alive) return;
        if (res.status === 404) return setLoad({ kind: 'gone' });
        if (res.status === 429) return setLoad({ kind: 'error', message: 'มีการเปิดบ่อยเกินไป รอสักครู่แล้วลองใหม่' });
        if (!res.ok) return setLoad({ kind: 'error', message: 'โหลดโครงสร้างไม่สำเร็จ ลองใหม่อีกครั้ง' });
        const body = (await res.json()) as { data: SharedChart };
        setLoad({ kind: 'ok', chart: body.data });
      })
      .catch(() => alive && setLoad({ kind: 'error', message: 'เชื่อมต่อไม่ได้ ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่' }));
    return () => {
      alive = false;
    };
  }, [token]);

  useEffect(() => {
    document.title = 'โครงสร้างองค์กร · KKU STARTUP';
  }, []);

  const photo = (appointmentId: string) => `/api/v1/public/org/${encodeURIComponent(token)}/photo/${appointmentId}`;
  const chart = load.kind === 'ok' ? load.chart : null;

  return (
    <main className="min-h-dvh bg-ground px-4 pt-[max(20px,env(safe-area-inset-top))] pb-[max(28px,env(safe-area-inset-bottom))] sm:px-6 lg:px-10">
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-5">
        <header className="flex flex-wrap items-center gap-x-4 gap-y-3 px-1 pt-1">
          <span className="flex min-w-0 flex-1 items-center gap-2.5">
            <img src={BRAND_MARK} alt="" className="size-9" />
            <span className="text-[15px] leading-tight">
              <span className="block font-bold tracking-[0.02em]">KKU STARTUP</span>
              <span className="block text-[13px] text-ink-3">โครงสร้างองค์กร</span>
            </span>
          </span>
          {chart && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-paper px-3 py-1.5 text-[13px] text-ink-2 shadow-[inset_0_0_0_1.5px_var(--color-rule-soft)]">
              <Clock3 className="size-3.5" aria-hidden />
              ลิงก์นี้ใช้ได้ถึง <span className="num font-semibold text-ink">{until(chart.expiresAt)} น.</span>
            </span>
          )}
        </header>

        {chart && (
          <div className="px-1">
            <h1 className="text-[26px] leading-tight font-bold sm:text-[30px]">โครงสร้างองค์กร</h1>
            <p className="mt-1 text-[15px] text-ink-3">
              {chart.term ? `${chart.term.nameTh} · ข้อมูล ณ ${thaiDate(chart.asOf)}` : 'ยังไม่มีวาระปัจจุบัน'}
            </p>
          </div>
        )}

        {load.kind === 'loading' && (
          <div className="grid min-h-[60dvh] place-items-center">
            <Spinner label="กำลังโหลดโครงสร้าง" />
          </div>
        )}
        {load.kind === 'gone' && (
          <div className="mx-auto w-full max-w-[440px]">
            <Notice
              tone="brand"
              icon={<Link2Off />}
              title="ลิงก์นี้หมดอายุแล้ว"
              body="ลิงก์ดูโครงสร้างองค์กรนี้หมดอายุหรือถูกยกเลิกแล้ว ขอลิงก์ใหม่จากผู้ดูแลชมรม หรือเข้าสู่ระบบเพื่อดูในแอป"
            />
          </div>
        )}
        {load.kind === 'error' && (
          <div className="mx-auto w-full max-w-[440px]">
            <Notice tone="neutral" icon={<CircleAlert />} title="ยังเปิดไม่ได้" body={load.message} />
          </div>
        )}
        {chart?.term && (
          <ChartPublicProvider value={{ photo }}>
            <ChartBody data={chart} />
          </ChartPublicProvider>
        )}

        <p className="px-2 pt-2 text-center text-[13px] leading-relaxed text-ink-3">
          ชมรมสตาร์ทอัพ มหาวิทยาลัยขอนแก่น · ลิงก์แชร์ชั่วคราว แสดงเฉพาะชื่อ ตำแหน่ง และฝ่าย
        </p>
      </div>
    </main>
  );
}
