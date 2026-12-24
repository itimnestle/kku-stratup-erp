import { FlaskConical } from 'lucide-react';
import { useEffect, useState } from 'react';
import { authStorageKey } from '../../lib/supabase';
import { Button } from '../../ui/primitives';

/**
 * LOCAL DEVELOPMENT ONLY (VITE_LOCAL_AUTH=1 via `npm run dev:local`). Signs in as a synthetic
 * demo identity from server/seeds/demo.sql. The server refuses /dev/login unless it runs
 * against a localhost database outside production.
 */
interface DemoUser {
  id: string;
  email: string;
  status: string | null;
  firstNameTh: string | null;
  lastNameTh: string | null;
  nickname: string | null;
}

export const localAuthEnabled = import.meta.env.VITE_LOCAL_AUTH === '1';

export function LocalLoginPanel() {
  const [users, setUsers] = useState<DemoUser[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetch('/api/v1/dev/users')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((j: { data: DemoUser[] }) => setUsers(j.data))
      .catch(() => setError('เซิร์ฟเวอร์ไม่ได้เปิดโหมดทดสอบในเครื่อง (KKU_LOCAL_AUTH)'));
  }, []);

  const signIn = async (email: string) => {
    setBusy(email);
    try {
      const r = await fetch('/api/v1/dev/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const { data } = (await r.json()) as { data: unknown };
      localStorage.setItem(authStorageKey, JSON.stringify(data));
      window.location.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'เข้าสู่ระบบไม่สำเร็จ');
      setBusy(null);
    }
  };

  return (
    <section className="card mt-5 px-5 py-5 text-left" aria-labelledby="local-login">
      <h2 id="local-login" className="flex items-center gap-2 text-[17px] font-bold">
        <FlaskConical className="size-5 text-brand" aria-hidden />
        โหมดทดสอบในเครื่อง (ข้อมูลสมมติ)
      </h2>
      <p className="mt-1 text-[14.5px] text-ink-3">เลือกบัญชีตัวอย่างเพื่อทดลองสิทธิ์แต่ละบทบาท ใช้ได้เฉพาะฐานข้อมูลในเครื่องเท่านั้น</p>
      {error && <p className="mt-3 text-[14.5px] font-medium text-brand-ink">{error}</p>}
      <ul className="mt-3 grid gap-2">
        {users.map((u) => (
          <li key={u.id}>
            <Button
              size="sm"
              className="h-auto w-full justify-between py-2.5 text-left"
              busy={busy === u.email}
              onClick={() => void signIn(u.email)}
              data-testid={`local-login-${u.email.split('@')[0]}`}
            >
              <span className="min-w-0">
                <span className="block truncate">{u.email.split('@')[0]}</span>
                <span className="block truncate text-[13px] font-normal text-ink-3">
                  {u.firstNameTh ? `${u.firstNameTh} ${u.lastNameTh ?? ''}` : 'ยังไม่เชื่อมทะเบียน'} · {u.status ?? 'ยังไม่มีบัญชี'}
                </span>
              </span>
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
