import { Clock3, MailCheck, ShieldOff, UserX } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter } from '../../lib/router';
import { PendingPushPrompt } from '../notify/DeviceSetup';
import { signOutEverywhereOnDevice } from '../notify/push';
import { Button, Spinner } from '../../ui/primitives';
import { post, messageOf } from '../api';
import { useP1 } from '../session';
import { Logo } from '../Shell';

const PENDING_TOKEN = 'kku:pending-invite';

/** Single centred panel used by every pre-access state. */
function Panel({ icon, title, children, actions }: { icon: ReactNode; title: string; children: ReactNode; actions?: ReactNode }) {
  const { userEmail } = useP1();
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-[480px]">
        <div className="mb-6 flex justify-center">
          <Logo size="lg" />
        </div>
        <section className="card animate-rise px-6 pt-7 pb-6 sm:px-8" aria-labelledby="access-title">
          <span aria-hidden className="mb-4 grid size-14 place-items-center rounded-[16px] bg-ground [&_svg]:size-7 [&_svg]:stroke-[2.1]">
            {icon}
          </span>
          <h1 id="access-title" className="text-[24px] leading-tight font-bold">
            {title}
          </h1>
          <div className="mt-2 flex flex-col gap-3 text-[16px] text-ink-2">{children}</div>
          {userEmail && (
            <p className="mt-5 rounded-[14px] bg-ground px-4 py-3 text-[15px] text-ink-3">
              เข้าสู่ระบบด้วย <span className="font-semibold text-ink break-all">{userEmail}</span>
            </p>
          )}
          <div className="mt-6 flex flex-wrap gap-2.5 [&>*]:flex-1">
            {actions}
            <Button onClick={() => void signOutEverywhereOnDevice()}>ออกจากระบบ</Button>
          </div>
        </section>
      </div>
    </main>
  );
}

export function AccessPendingPage() {
  const { refresh, data } = useP1();
  const linked = Boolean(data?.access.account?.memberId);
  return (
    <Panel
      icon={<Clock3 />}
      title={linked ? 'รอการแต่งตั้งตำแหน่ง' : 'รอผู้ดูแลยืนยันบัญชี'}
      actions={<Button variant="primary" onClick={() => void refresh()}>ตรวจสอบอีกครั้ง</Button>}
    >
      {linked ? (
        <p>บัญชีของคุณเชื่อมกับทะเบียนสมาชิกแล้ว แต่ยังไม่มีตำแหน่งหรือสิทธิ์ที่มีผลในวาระปัจจุบัน เมื่อได้รับการแต่งตั้งแล้วจะใช้งานได้ทันที</p>
      ) : (
        <>
          <p>ระบบรับบัญชีของคุณไว้แล้ว แต่ยังไม่ได้เชื่อมกับทะเบียนสมาชิกของชมรม</p>
          <p>หากได้รับลิงก์คำเชิญทางอีเมลหรือแชต ให้เปิดลิงก์นั้นขณะเข้าสู่ระบบด้วยบัญชีนี้ หรือแจ้งผู้ดูแลทะเบียนสมาชิกให้เชื่อมบัญชีให้</p>
        </>
      )}
      <PendingPushPrompt />
    </Panel>
  );
}

export function AccessDeniedPage() {
  const { data } = useP1();
  const unverified = data?.account.reason === 'EMAIL_NOT_VERIFIED';
  return (
    <Panel icon={<UserX />} title="บัญชีนี้ยังไม่ได้รับเชิญ">
      {unverified ? (
        <p>อีเมลของบัญชีนี้ยังไม่ได้ยืนยันกับผู้ให้บริการ ลองเข้าสู่ระบบด้วยบัญชี Google ของมหาวิทยาลัยแทน</p>
      ) : (
        <>
          <p>ระบบนี้ใช้ภายในคณะทำงานชมรม KKU Startup เท่านั้น บัญชีนี้ไม่อยู่ในโดเมนที่อนุญาตและยังไม่มีคำเชิญที่ใช้ได้</p>
          <p>หากคุณเป็นสมาชิกคณะทำงาน ให้ขอลิงก์คำเชิญจากผู้ดูแลทะเบียน หรือเข้าสู่ระบบด้วยอีเมลที่ได้รับเชิญ</p>
        </>
      )}
    </Panel>
  );
}

export function AccessBlockedPage() {
  return (
    <Panel icon={<ShieldOff />} title="บัญชีนี้ถูกระงับการใช้งาน">
      <p>ผู้ดูแลระบบระงับหรือเพิกถอนสิทธิ์ของบัญชีนี้ หากคิดว่าเป็นความผิดพลาด ติดต่อผู้ดูแลระบบของชมรม</p>
    </Panel>
  );
}

export function SessionErrorPage() {
  const { refresh, error } = useP1();
  return (
    <Panel icon={<ShieldOff />} title="โหลดสถานะบัญชีไม่สำเร็จ" actions={<Button variant="primary" onClick={() => void refresh()}>ลองอีกครั้ง</Button>}>
      <p>{error ?? 'เกิดข้อผิดพลาด กรุณาลองใหม่'}</p>
    </Panel>
  );
}

/** Remembers an invitation token across the Google sign-in round trip. */
export function rememberInviteToken(): string | null {
  const token = new URLSearchParams(window.location.search).get('token');
  if (token && /^[0-9a-f]{64}$/.test(token)) {
    sessionStorage.setItem(PENDING_TOKEN, token);
    // Take the one-time token out of the address bar (and history) right away. Otherwise every
    // re-render on /accept-invite would store it again after acceptance removed it.
    window.history.replaceState(window.history.state, '', window.location.pathname);
    return token;
  }
  return sessionStorage.getItem(PENDING_TOKEN);
}

export function hasPendingInvite(): boolean {
  return Boolean(sessionStorage.getItem(PENDING_TOKEN));
}

/** Signed in with a pending invitation token: accept it once, then continue. */
export function AcceptInvitePage() {
  const { refresh } = useP1();
  const { navigate } = useRouter();
  const [state, setState] = useState<'working' | 'done' | 'error' | 'missing'>('working');
  const [message, setMessage] = useState('');
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    const token = rememberInviteToken();
    if (!token) {
      setState('missing');
      return;
    }
    void post('/auth/accept-invitation', { token })
      .then(async () => {
        sessionStorage.removeItem(PENDING_TOKEN);
        setState('done');
        await refresh();
      })
      .catch((e) => {
        sessionStorage.removeItem(PENDING_TOKEN);
        setMessage(messageOf(e));
        setState('error');
      });
  }, [refresh]);

  if (state === 'working') return <Spinner label="กำลังยืนยันคำเชิญ" />;
  if (state === 'done') {
    return (
      <Panel icon={<MailCheck />} title="ยืนยันคำเชิญเรียบร้อย" actions={<Button variant="primary" onClick={() => navigate('/my-profile', { replace: true })}>ไปที่โปรไฟล์ของฉัน</Button>}>
        <p>บัญชีของคุณเชื่อมกับทะเบียนสมาชิกแล้ว เริ่มจากเติมโปรไฟล์ให้ครบเพื่อให้เพื่อนในชมรมรู้จักคุณมากขึ้น</p>
      </Panel>
    );
  }
  return (
    <Panel icon={<UserX />} title={state === 'missing' ? 'ไม่พบลิงก์คำเชิญ' : 'ใช้คำเชิญนี้ไม่ได้'} actions={<Button variant="primary" onClick={() => navigate('/home', { replace: true })}>ไปหน้าแรก</Button>}>
      <p>{state === 'missing' ? 'เปิดลิงก์คำเชิญที่ได้รับอีกครั้ง ลิงก์ต้องมีรหัสคำเชิญอยู่ท้ายลิงก์' : message}</p>
      <p className="text-ink-3">คำเชิญใช้ได้ครั้งเดียวและมีอายุจำกัด หากหมดอายุ ให้ขอคำเชิญใหม่จากผู้ดูแลทะเบียน</p>
    </Panel>
  );
}
