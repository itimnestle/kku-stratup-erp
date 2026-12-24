import { BellOff, BellRing, Check, Download, PlusSquare, RefreshCw, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Button, cx } from '../../ui/primitives';
import { useToast } from '../../ui/Sheet';
import { messageOf, post } from '../api';
import { useNotifications } from './NotificationsProvider';
import { applyUpdate, promptInstall, useInstall } from './pwa';

const SNOOZE_KEY = 'kku.nudge.snoozed';
const SNOOZE_DAYS = 7;

function snoozed(kind: string): boolean {
  try {
    const all = JSON.parse(localStorage.getItem(SNOOZE_KEY) ?? '{}') as Record<string, number>;
    return Boolean(all[kind] && Date.now() < all[kind]);
  } catch {
    return false;
  }
}
function snooze(kind: string) {
  try {
    const all = JSON.parse(localStorage.getItem(SNOOZE_KEY) ?? '{}') as Record<string, number>;
    all[kind] = Date.now() + SNOOZE_DAYS * 86_400_000;
    localStorage.setItem(SNOOZE_KEY, JSON.stringify(all));
  } catch {
    /* private mode */
  }
}

function Shell({
  tone,
  icon,
  title,
  children,
  actions,
  onClose,
  testId,
  narrow,
}: {
  narrow?: boolean;
  tone: 'brand' | 'ink' | 'soft';
  icon: ReactNode;
  title: string;
  children: ReactNode;
  actions?: ReactNode;
  onClose?: () => void;
  testId?: string;
}) {
  return (
    <section
      data-testid={testId}
      className={cx(
        'relative flex flex-col gap-4 rounded-[22px] p-5',
        !narrow && 'sm:flex-row sm:items-center sm:gap-5 sm:p-6',
        !narrow && onClose && 'sm:pr-16',
        tone === 'brand' && 'bg-brand text-white',
        tone === 'ink' && 'bg-ink text-white',
        tone === 'soft' && 'card'
      )}
    >
      <span
        aria-hidden
        className={cx(
          'grid size-14 shrink-0 place-items-center rounded-[17px] [&_svg]:size-7 [&_svg]:stroke-[2.1]',
          narrow && 'size-12 rounded-[15px] [&_svg]:size-6',
          tone === 'soft' ? 'bg-brand-soft text-brand' : 'bg-white text-brand'
        )}
      >
        {icon}
      </span>
      <div className={cx('min-w-0 flex-1 pr-8', !narrow && 'sm:pr-0')}>
        <h2 className="text-[19px] leading-snug font-bold">{title}</h2>
        <div className={cx('mt-1 text-[15.5px] leading-relaxed', tone === 'soft' ? 'text-ink-3' : 'text-white/85')}>{children}</div>
      </div>
      {actions && <div className={cx('flex flex-wrap gap-2.5 [&>*]:flex-1', !narrow && 'sm:[&>*]:flex-none')}>{actions}</div>}
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="ซ่อนไว้ก่อน"
          className={cx(
            'absolute top-3 right-3 grid size-11 place-items-center rounded-[12px]',
            tone === 'soft' ? 'text-ink-3 hover:bg-ground' : 'text-white/80 hover:bg-white/10'
          )}
        >
          <X className="size-5" aria-hidden />
        </button>
      )}
    </section>
  );
}

/** Home-screen steps for iPhone/iPad (Safari has no install prompt). */
export function IosInstallSteps({ light }: { light?: boolean }) {
  const step = cx('flex items-center gap-2.5 rounded-[14px] px-3 py-2.5 text-[15px] font-medium', light ? 'bg-white/12' : 'bg-ground');
  return (
    <ol className="mt-3 grid gap-2 sm:grid-cols-3">
      <li className={step}>
        <span className="num font-bold">1</span> แตะ <Share className="size-5 shrink-0" aria-label="ปุ่มแชร์" /> ใน Safari
      </li>
      <li className={step}>
        <span className="num font-bold">2</span> เลือก <PlusSquare className="size-5 shrink-0" aria-hidden /> “เพิ่มไปยังหน้าจอโฮม”
      </li>
      <li className={step}>
        <span className="num font-bold">3</span> เปิดแอปจากหน้าจอโฮม แล้วเปิดการแจ้งเตือน
      </li>
    </ol>
  );
}

/** Push on this device: every state, with the next step for each. */
export function PushSetupCard({ onClose, prominent = true }: { onClose?: () => void; prominent?: boolean }) {
  const narrow = !prominent;
  const { device, serverPush, enableDevicePush, disableDevicePush } = useNotifications();
  const toast = useToast();
  const [busy, setBusy] = useState<'on' | 'off' | 'test' | null>(null);

  const enable = async () => {
    setBusy('on');
    try {
      const r = await enableDevicePush();
      if (r === 'granted') toast('เปิดการแจ้งเตือนบนอุปกรณ์นี้แล้ว');
      else if (r === 'denied') toast('เบราว์เซอร์บล็อกการแจ้งเตือนไว้ ดูวิธีเปิดด้านล่าง', 'error');
      else if (r === 'unavailable') toast('เซิร์ฟเวอร์ยังไม่ได้เปิดระบบแจ้งเตือนแบบพุช', 'error');
    } catch (e) {
      toast(messageOf(e), 'error');
    } finally {
      setBusy(null);
    }
  };
  const disable = async () => {
    setBusy('off');
    try {
      await disableDevicePush();
      toast('ปิดการแจ้งเตือนบนอุปกรณ์นี้แล้ว');
    } finally {
      setBusy(null);
    }
  };
  const test = async () => {
    setBusy('test');
    try {
      await post('/notifications/test');
      toast(device.subscribed ? 'ส่งแล้ว — ลองสลับไปแอปอื่นเพื่อดูการแจ้งเตือนของระบบ' : 'ส่งแล้ว');
    } catch (e) {
      toast(messageOf(e), 'error');
    } finally {
      setBusy(null);
    }
  };

  if (device.support === 'ios-needs-install') {
    return (
      <Shell tone={prominent ? 'ink' : 'soft'} icon={<Smartphone />} title="ติดตั้งแอปก่อน เพื่อรับการแจ้งเตือนบน iPhone" onClose={onClose} testId="push-card" narrow={narrow}>
        iPhone และ iPad รับการแจ้งเตือนได้เมื่อเพิ่มแอปไว้ที่หน้าจอโฮม (iOS 16.4 ขึ้นไป)
        <IosInstallSteps light={prominent} />
      </Shell>
    );
  }
  if (device.support === 'unsupported') {
    return (
      <Shell tone="soft" icon={<BellOff />} title="เบราว์เซอร์นี้ไม่รองรับการแจ้งเตือนแบบพุช" onClose={onClose} testId="push-card" narrow={narrow}>
        ยังเห็นการแจ้งเตือนในแอปได้ตามปกติ หากต้องการให้เด้งเตือนบนเครื่อง ให้เปิดด้วย Chrome, Edge, Firefox หรือ Safari รุ่นใหม่
      </Shell>
    );
  }
  if (!serverPush) {
    return (
      <Shell tone="soft" icon={<BellOff />} title="ระบบแจ้งเตือนแบบพุชยังไม่เปิดใช้" onClose={onClose} testId="push-card" narrow={narrow}>
        ผู้ดูแลระบบยังไม่ได้ตั้งค่าการส่งแจ้งเตือนไปยังอุปกรณ์ ระหว่างนี้การแจ้งเตือนจะแสดงในแอปเมื่อเปิดใช้งานอยู่
      </Shell>
    );
  }
  if (device.permission === 'denied') {
    return (
      <Shell tone="soft" icon={<BellOff />} title="การแจ้งเตือนถูกบล็อกบนอุปกรณ์นี้" onClose={onClose} testId="push-card" narrow={narrow}>
        แตะไอคอนแม่กุญแจหรือ “ⓘ” ข้างช่องที่อยู่เว็บ → การแจ้งเตือน → อนุญาต แล้วกลับมาหน้านี้อีกครั้ง
        (บนแอปที่ติดตั้งแล้ว: การตั้งค่าเครื่อง → การแจ้งเตือน → KKU STARTUP)
      </Shell>
    );
  }
  if (device.subscribed) {
    return (
      <Shell
        tone="soft"
        icon={<Check />}
        title="อุปกรณ์นี้รับการแจ้งเตือนแล้ว"
        onClose={onClose}
        testId="push-card" narrow={narrow}
        actions={
          <>
            <Button size="sm" icon={<BellRing />} busy={busy === 'test'} onClick={() => void test()}>
              ส่งทดสอบ
            </Button>
            <Button size="sm" variant="ghost" busy={busy === 'off'} onClick={() => void disable()}>
              ปิดบนอุปกรณ์นี้
            </Button>
          </>
        }
      >
        เรื่องสำคัญจะเด้งเตือนพร้อมเสียงและสั่น และค้างไว้จนกว่าคุณจะกดดู แม้ปิดแอปอยู่
      </Shell>
    );
  }
  return (
    <Shell
      tone={prominent ? 'brand' : 'soft'}
      icon={<BellRing />}
      title="เปิดการแจ้งเตือน ไม่พลาดเรื่องสำคัญ"
      onClose={onClose}
      testId="push-card" narrow={narrow}
      actions={
        <Button
          size="lg"
          variant={prominent ? 'secondary' : 'primary'}
          className={prominent ? 'text-brand-ink shadow-none' : undefined}
          icon={<BellRing />}
          busy={busy === 'on'}
          onClick={() => void enable()}
          data-testid="enable-push"
        >
          เปิดการแจ้งเตือน
        </Button>
      }
    >
      รับแจ้งทันทีเมื่อได้รับการแต่งตั้ง ได้รับสิทธิ์ใหม่ หรือมีประกาศจากชมรม แม้ไม่ได้เปิดแอปอยู่
    </Shell>
  );
}

/** Install as an app (Chrome/Edge/Android prompt, or iOS steps). */
export function InstallCard({ onClose, narrow }: { onClose?: () => void; narrow?: boolean }) {
  const { canPrompt, standalone, ios, installed } = useInstall();
  const toast = useToast();
  if (standalone || installed) return null;
  if (ios) {
    return (
      <Shell tone="soft" icon={<Download />} title="เพิ่ม KKU STARTUP ไว้ที่หน้าจอโฮม" onClose={onClose} testId="install-card" narrow={narrow}>
        เปิดได้ในแตะเดียวแบบเต็มจอเหมือนแอป และรับการแจ้งเตือนได้
        <IosInstallSteps />
      </Shell>
    );
  }
  if (!canPrompt) return null;
  return (
    <Shell
      tone="soft"
      icon={<Download />}
      title="ติดตั้งเป็นแอปบนเครื่องนี้"
      onClose={onClose}
      testId="install-card" narrow={narrow}
      actions={
        <Button
          variant="dark"
          icon={<Download />}
          onClick={() =>
            void promptInstall().then((ok) => ok && toast('ติดตั้งแล้ว — เปิดได้จากหน้าจอโฮมหรือเมนูแอป'))
          }
        >
          ติดตั้งแอป
        </Button>
      }
    >
      เปิดได้จากหน้าจอโฮมหรือแถบงาน แสดงเต็มจอ ไม่มีแถบเบราว์เซอร์ และมีตัวเลขแจ้งเตือนบนไอคอน
    </Shell>
  );
}

/** One-line prompt for the dashboard: icon, a few words, one button. */
function NudgeStrip({
  tone,
  icon,
  title,
  sub,
  action,
  busy,
  onAction,
  onClose,
  testId,
  actionTestId,
}: {
  tone: 'brand' | 'soft';
  icon: ReactNode;
  title: string;
  sub: string;
  action: string;
  busy?: boolean;
  onAction: () => void;
  onClose: () => void;
  testId: string;
  actionTestId?: string;
}) {
  const brand = tone === 'brand';
  return (
    <section
      data-testid={testId}
      className={cx('animate-rise flex items-center gap-3 rounded-[20px] py-2.5 pr-2 pl-2.5', brand ? 'bg-brand text-white' : 'card')}
    >
      <span
        aria-hidden
        className={cx(
          'grid size-11 shrink-0 place-items-center rounded-[14px] [&_svg]:size-[22px] [&_svg]:stroke-[2.2]',
          brand ? 'bg-white text-brand' : 'bg-brand-soft text-brand'
        )}
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1 leading-tight">
        <h2 className="truncate text-[16px] font-bold">{title}</h2>
        <p className={cx('truncate text-[13.5px]', brand ? 'text-white/80' : 'text-ink-3')}>{sub}</p>
      </div>
      <Button
        size="sm"
        variant={brand ? 'secondary' : 'dark'}
        className={cx('shrink-0', brand && 'text-brand-ink shadow-none')}
        busy={busy}
        onClick={onAction}
        data-testid={actionTestId}
      >
        {action}
      </Button>
      <button
        type="button"
        onClick={onClose}
        aria-label="ไว้ทีหลัง"
        className={cx('grid size-10 shrink-0 place-items-center rounded-full', brand ? 'text-white/80 hover:bg-white/10' : 'text-ink-3 hover:bg-ground')}
      >
        <X className="size-[18px]" aria-hidden />
      </button>
    </section>
  );
}

/** Dashboard nudge: push first (the bigger win), then install. Snoozes for a week. */
export function DeviceNudge() {
  const { device, serverPush, enabled, enableDevicePush } = useNotifications();
  const { canPrompt, standalone, ios, installed } = useInstall();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [, force] = useState(0);
  if (!enabled) return null;
  const wantsPush = serverPush && !device.subscribed && device.permission !== 'denied' && device.support !== 'unsupported';
  if (wantsPush && !snoozed('push')) {
    const close = () => (snooze('push'), force((n) => n + 1));
    // iPhone in a browser tab needs the install steps first: keep the full card for that.
    if (device.support === 'ios-needs-install') return <PushSetupCard onClose={close} />;
    return (
      <NudgeStrip
        tone="brand"
        icon={<BellRing />}
        title="เปิดการแจ้งเตือน"
        sub="ไม่พลาดเรื่องสำคัญจากชมรม"
        action="เปิด"
        busy={busy}
        testId="push-card"
        actionTestId="enable-push"
        onClose={close}
        onAction={() => {
          setBusy(true);
          void enableDevicePush()
            .then((r) => {
              if (r === 'granted') toast('เปิดการแจ้งเตือนบนอุปกรณ์นี้แล้ว');
              else if (r === 'denied') toast('เบราว์เซอร์บล็อกการแจ้งเตือนไว้ เปิดได้ที่หน้าการแจ้งเตือน', 'error');
              else if (r === 'unavailable') toast('เซิร์ฟเวอร์ยังไม่ได้เปิดระบบแจ้งเตือนแบบพุช', 'error');
            })
            .catch((e: unknown) => toast(messageOf(e), 'error'))
            .finally(() => setBusy(false));
        }}
      />
    );
  }
  const wantsInstall = !standalone && !installed && (canPrompt || ios);
  if (wantsInstall && !snoozed('install')) {
    const close = () => (snooze('install'), force((n) => n + 1));
    if (ios) return <InstallCard onClose={close} />;
    return (
      <NudgeStrip
        tone="soft"
        icon={<Download />}
        title="ติดตั้งเป็นแอป"
        sub="เปิดเร็ว เต็มจอ ในแตะเดียว"
        action="ติดตั้ง"
        testId="install-card"
        onClose={close}
        onAction={() => void promptInstall().then((ok) => ok && toast('ติดตั้งแล้ว'))}
      />
    );
  }
  return null;
}

/** App-wide strip: offline notice and "new version ready". */
export function AppStatusStrip() {
  const { updateReady } = useInstall();
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  if (online && !updateReady) return null;
  return (
    <div
      role="status"
      className="sticky top-0 z-30 flex items-center justify-center gap-3 bg-ink px-4 py-2.5 pt-[max(10px,env(safe-area-inset-top))] text-[15px] font-medium text-white"
    >
      {!online ? (
        <>
          <WifiOff className="size-[18px] shrink-0" aria-hidden />
          ออฟไลน์อยู่ — ข้อมูลจะอัปเดตเมื่อกลับมาเชื่อมต่อ
        </>
      ) : (
        <>
          <RefreshCw className="size-[18px] shrink-0" aria-hidden />
          มีเวอร์ชันใหม่ของแอป
          <button type="button" onClick={applyUpdate} className="h-9 rounded-[11px] bg-white px-3.5 font-semibold text-ink">
            อัปเดตเลย
          </button>
        </>
      )}
    </div>
  );
}

/** One line on the waiting screen: "tell me when my account is ready". */
export function PendingPushPrompt() {
  const { device, serverPush, enableDevicePush } = useNotifications();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!serverPush || device.support !== 'supported' || device.permission === 'denied') return null;
  if (device.subscribed) {
    return (
      <p className="flex items-center gap-2.5 rounded-[14px] bg-go-soft px-4 py-3 text-[15px] font-medium text-go">
        <Check className="size-5 shrink-0" aria-hidden />
        จะแจ้งเตือนบนอุปกรณ์นี้ทันทีเมื่อบัญชีพร้อมใช้งาน
      </p>
    );
  }
  return (
    <Button
      variant="dark"
      icon={<BellRing />}
      busy={busy}
      data-testid="enable-push"
      onClick={() => {
        setBusy(true);
        void enableDevicePush()
          .then((r) => r === 'granted' && toast('เปิดแล้ว — จะแจ้งเตือนเมื่อบัญชีพร้อม'))
          .catch((e) => toast(messageOf(e), 'error'))
          .finally(() => setBusy(false));
      }}
    >
      แจ้งเตือนฉันเมื่อบัญชีพร้อม
    </Button>
  );
}
