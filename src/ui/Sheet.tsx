import { X } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { errorMessage } from '../lib/api';
import { Button, cx, IconButton } from './primitives';

/**
 * Swipe a phone sheet down to close it, like a native bottom sheet. Attach `handle` to the grab
 * area (handle + header); the panel follows the finger with transforms only (no re-renders).
 * Mouse and desktop widths are ignored, so the side sheet keeps its click-to-close behaviour.
 */
export function useDragDismiss(onClose: () => void) {
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; t: number; id: number } | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    const p = panel.current;
    if (!p || e.pointerType === 'mouse' || window.matchMedia('(min-width: 768px)').matches) return;
    if ((e.target as HTMLElement).closest('button, a, input, select, textarea')) return;
    drag.current = { y: e.clientY, t: performance.now(), id: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
    p.style.animation = 'none'; // the entry animation would otherwise pin the transform
    p.style.transition = 'none';
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const d = drag.current;
    const p = panel.current;
    if (!d || !p || e.pointerId !== d.id) return;
    const dy = e.clientY - d.y;
    // Above the start point the sheet resists, so it never detaches from the bottom edge.
    p.style.transform = `translate3d(0, ${dy > 0 ? dy : dy / 6}px, 0)`;
  };
  const end = (e: ReactPointerEvent<HTMLElement>) => {
    const d = drag.current;
    const p = panel.current;
    if (!d || !p || e.pointerId !== d.id) return;
    drag.current = null;
    const dy = e.clientY - d.y;
    const speed = dy / Math.max(1, performance.now() - d.t);
    p.style.transition = 'transform 240ms var(--ease-out-expo)';
    if (dy > 120 || (dy > 36 && speed > 0.55)) {
      p.style.transform = 'translate3d(0, 105%, 0)';
      window.setTimeout(() => closeRef.current(), 170);
    } else {
      p.style.transform = '';
    }
  };
  const handle = {
    onPointerDown,
    onPointerMove,
    onPointerUp: end,
    onPointerCancel: end,
    style: { touchAction: 'none' } as CSSProperties,
  };
  return { panel, handle };
}

/**
 * A panel that rises from the bottom on phones (a rounded sheet) and slides in from the right on
 * larger screens. The page behind dims so focus stays on the task in hand.
 */
export function Sheet({
  open,
  onClose,
  title,
  docNo,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  docNo?: string | null;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const { panel, handle } = useDragDismiss(onClose);
  const restore = useRef<HTMLElement | null>(null);
  // Callers often pass an inline onClose; keep the latest in a ref so re-renders while the sheet
  // is open don't re-run the effect (which would steal focus back to the first field).
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    restore.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusFirst = window.setTimeout(() => {
      const el = panel.current?.querySelector<HTMLElement>('input, textarea, select, button[data-autofocus]');
      (el ?? panel.current)?.focus();
    }, 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current();
      if (e.key === 'Tab' && panel.current) {
        const items = panel.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(focusFirst);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      restore.current?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-end md:items-stretch">
      <div className="absolute inset-0 bg-[#1c1d21]/45" onClick={onClose} aria-hidden />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={cx(
          'animate-sheet relative flex max-h-[94dvh] w-full flex-col rounded-t-[24px] bg-paper shadow-[var(--shadow-sheet)] outline-none',
          'md:h-full md:max-h-none md:rounded-none md:rounded-l-[24px]',
          wide ? 'md:max-w-[680px]' : 'md:max-w-[540px]'
        )}
      >
        <div {...handle} className="shrink-0 md:contents">
          <div aria-hidden className="mx-auto mt-2.5 h-1.5 w-12 rounded-full bg-rule md:hidden" />
        <header className="flex shrink-0 items-start justify-between gap-3 px-5 pt-4 pb-3 md:px-7 md:pt-7">
          <div className="min-w-0">
            <h2 className="text-[22px] leading-tight font-bold text-ink">{title}</h2>
            {docNo && <p className="docno mt-1 text-[14px]">{docNo}</p>}
          </div>
          <IconButton label="ปิด" onClick={onClose} className="-mt-1 -mr-2 bg-ground">
            <X />
          </IconButton>
        </header>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-2 pb-6 md:px-7">{children}</div>
        {footer && (
          <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2.5 border-t border-rule-soft px-5 py-3.5 pb-[max(0.9rem,env(safe-area-inset-bottom))] md:px-7">
            {footer}
          </footer>
        )}
      </div>
    </div>,
    document.body
  );
}

/** Form wrapper used inside sheets: handles submit, busy and error message. */
export function SheetForm({
  onSubmit,
  onCancel,
  submitLabel = 'บันทึก',
  children,
  danger,
}: {
  onSubmit: () => Promise<unknown>;
  onCancel: () => void;
  submitLabel?: string;
  children: ReactNode;
  danger?: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSubmit();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      {children}
      {error && (
        <p role="alert" className="rounded-[14px] bg-brand-soft px-4 py-3 text-[15px] font-medium text-brand-ink">
          {error}
        </p>
      )}
      <div className="sticky bottom-0 -mx-5 -mb-6 mt-1 flex flex-wrap items-center gap-2.5 border-t border-rule-soft bg-paper px-5 py-3.5 pb-[max(0.9rem,env(safe-area-inset-bottom))] md:-mx-7 md:px-7">
        {danger && <div className="mr-auto">{danger}</div>}
        <div className="ml-auto flex w-full gap-2.5 sm:w-auto">
          <Button variant="secondary" onClick={onCancel} className="flex-1 sm:flex-none">
            ยกเลิก
          </Button>
          <Button type="submit" variant="primary" busy={busy} className="flex-[2] sm:flex-none">
            {submitLabel}
          </Button>
        </div>
      </div>
    </form>
  );
}

// ── Toast: a short confirmation above the bottom bar ──

interface ToastItem {
  id: number;
  text: string;
  tone: 'ok' | 'error';
}

const ToastContext = createContext<(text: string, tone?: 'ok' | 'error') => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((text: string, tone: 'ok' | 'error' = 'ok') => {
    const id = Date.now() + Math.random();
    setItems((list) => [...list.slice(-2), { id, text, tone }]);
    window.setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), tone === 'error' ? 6000 : 3200);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(88px+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6"
      >
        {items.map((t) => (
          <div
            key={t.id}
            className={cx(
              'animate-rise pointer-events-auto max-w-md rounded-[16px] px-5 py-3.5 text-[15.5px] font-semibold shadow-[var(--shadow-lift)]',
              t.tone === 'error' ? 'bg-brand text-white' : 'bg-ink text-white'
            )}
          >
            {t.text}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

// ── Confirm: a quiet inline confirmation for destructive actions ──

export function useConfirm() {
  return useCallback((message: string) => window.confirm(message), []);
}
