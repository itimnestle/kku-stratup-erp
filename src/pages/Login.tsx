import { useState } from 'react';
import { errorMessage } from '../lib/api';
import { signInWithGoogle } from '../lib/supabase';
import { Button } from '../ui/primitives';
import { LocalLoginPanel, localAuthEnabled } from '../p1/pages/LocalLogin';

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-[18px]" aria-hidden>
      <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.8-5.5 3.8-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.2 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z" />
      <path fill="#34A853" d="M3.3 7.4l3.2 2.4C7.4 7.6 9.5 6 12 6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.2 14.6 2.2 12 2.2 8.2 2.2 5 4.3 3.3 7.4z" opacity=".9" />
      <path fill="#FBBC05" d="M12 21.8c2.5 0 4.7-.8 6.3-2.3l-2.9-2.4c-.8.6-1.9 1-3.4 1-3.9 0-5.3-2.6-5.5-3.8l-3.2 2.5c1.6 3.1 4.9 5 8.7 5z" opacity=".9" />
      <path fill="#4285F4" d="M21.4 12.2c0-.6-.1-1.1-.2-1.6H12v3.9h5.5c-.3 1.2-1 2.2-2.1 2.9l2.9 2.4c1.9-1.7 3.1-4.3 3.1-7.6z" />
    </svg>
  );
}

export function LoginPage({ notice }: { notice?: string | null }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(notice ?? null);

  const signIn = async () => {
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-[440px]">
        <section className="card animate-rise px-6 pt-8 pb-7 text-center sm:px-9" aria-labelledby="login-title">
          <img src="/brand/kku-startup-logo.webp" alt="KKU Startup" width={640} height={607} className="mx-auto h-auto w-[148px]" />
          <h1 id="login-title" className="mt-5 text-[26px] leading-tight font-bold">
            ระบบบริหารชมรม
          </h1>
          <p className="mt-1.5 text-[16px] text-ink-3">ชมรมสตาร์ทอัพ มหาวิทยาลัยขอนแก่น</p>

          <Button
            variant="primary"
            size="lg"
            className="mt-8 w-full"
            busy={busy}
            icon={
              <span className="grid size-7 place-items-center rounded-full bg-white">
                <GoogleMark />
              </span>
            }
            onClick={signIn}
          >
            ลงชื่อเข้าใช้ด้วย Google
          </Button>
          {error && (
            <p role="alert" className="mt-3 text-[15px] font-medium text-brand-ink">
              {error}
            </p>
          )}
        </section>

        <p className="mt-5 px-2 text-center text-[14px] text-ink-3">ข้อมูลในระบบใช้ภายในชมรมเท่านั้น หากเข้าไม่ได้ ติดต่อผู้ดูแลทะเบียนสมาชิก</p>
        {localAuthEnabled && <LocalLoginPanel />}
      </div>
    </main>
  );
}
