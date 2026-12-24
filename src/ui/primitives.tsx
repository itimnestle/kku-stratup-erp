import { LoaderCircle } from 'lucide-react';
import {
  forwardRef,
  useId,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { twMerge } from 'tailwind-merge';
import { initials, money as fmtMoney } from '../lib/format';

/** Join class names; later utilities win over earlier ones, so caller overrides always apply. */
export function cx(...parts: (string | false | null | undefined)[]): string {
  return twMerge(parts.filter(Boolean).join(' '));
}

// ── Buttons ──
// One rule: brand red marks the single thing to do next; everything else is ink or outline.

type ButtonVariant = 'primary' | 'secondary' | 'dark' | 'ghost' | 'danger';

const BUTTON: Record<ButtonVariant, string> = {
  primary: 'bg-brand text-white hover:bg-brand-hover',
  secondary: 'bg-paper text-ink shadow-[inset_0_0_0_1.5px_var(--color-rule)] hover:shadow-[inset_0_0_0_1.5px_var(--color-ink-3)]',
  dark: 'bg-ink text-white hover:bg-[#33353b]',
  ghost: 'text-ink-2 hover:bg-ink/[0.06] hover:text-ink',
  danger: 'bg-paper text-brand-ink shadow-[inset_0_0_0_1.5px_var(--color-brand)] hover:bg-brand-soft',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  busy?: boolean;
  icon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', busy, icon, children, className, disabled, type = 'button', ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || busy}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-[14px] font-semibold whitespace-nowrap select-none',
        'transition-[background-color,box-shadow,color,transform] duration-150 active:scale-[0.98]',
        'disabled:pointer-events-none disabled:opacity-45',
        '[&_svg]:size-[19px] [&_svg]:shrink-0 [&_svg]:stroke-[2.25]',
        size === 'sm' && 'h-11 px-3.5 text-[15px]',
        size === 'md' && 'h-12 px-4.5 text-[16px]',
        size === 'lg' && 'h-[54px] px-6 text-[17px]',
        BUTTON[variant],
        className
      )}
      {...rest}
    >
      {busy ? <LoaderCircle className="animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
});

export function IconButton({
  label,
  children,
  className,
  ...rest
}: { label: string; children: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx(
        'inline-flex size-11 items-center justify-center rounded-[12px] text-ink-2 transition-colors hover:bg-ink/[0.06] hover:text-ink [&_svg]:size-5',
        className
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

// ── Form fields ──

interface FieldShellProps {
  label: string;
  hint?: string;
  error?: string | null;
  required?: boolean;
  className?: string;
  children: (id: string) => ReactNode;
}

export function FieldShell({ label, hint, error, required, className, children }: FieldShellProps) {
  const id = useId();
  return (
    <div className={cx('flex min-w-0 flex-col gap-1.5', className)}>
      <label htmlFor={id} className="field-label">
        {label}
        {required && <span className="ml-0.5 text-brand">*</span>}
      </label>
      {children(id)}
      {error ? (
        <p className="text-[14px] font-medium text-brand-ink">{error}</p>
      ) : hint ? (
        <p className="text-[14px] text-ink-3">{hint}</p>
      ) : null}
    </div>
  );
}

type Common = { label: string; hint?: string; error?: string | null; className?: string };

export function TextField({ label, hint, error, className, required, ...rest }: Common & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <FieldShell label={label} hint={hint} error={error} required={required} className={className}>
      {(id) => <input id={id} required={required} aria-invalid={Boolean(error)} className="input" {...rest} />}
    </FieldShell>
  );
}

export function TextArea({ label, hint, error, className, required, ...rest }: Common & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <FieldShell label={label} hint={hint} error={error} required={required} className={className}>
      {(id) => <textarea id={id} required={required} aria-invalid={Boolean(error)} className="input" {...rest} />}
    </FieldShell>
  );
}

export function SelectField({
  label,
  hint,
  error,
  className,
  required,
  options,
  placeholder,
  ...rest
}: Common & SelectHTMLAttributes<HTMLSelectElement> & {
  /** Either flat options, or `group` set on each to render <optgroup>s in order. */
  options: { value: string; label: string; group?: string }[];
  placeholder?: string;
}) {
  const groups: { label: string | undefined; items: typeof options }[] = [];
  for (const o of options) {
    const last = groups[groups.length - 1];
    if (last && last.label === o.group) last.items.push(o);
    else groups.push({ label: o.group, items: [o] });
  }
  const render = (items: typeof options) =>
    items.map((o) => (
      <option key={o.value} value={o.value}>
        {o.label}
      </option>
    ));
  return (
    <FieldShell label={label} hint={hint} error={error} required={required} className={className}>
      {(id) => (
        <select id={id} required={required} aria-invalid={Boolean(error)} className="input" {...rest}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {groups.map((g, i) =>
            g.label ? (
              <optgroup key={`${g.label}-${i}`} label={g.label}>
                {render(g.items)}
              </optgroup>
            ) : (
              render(g.items)
            )
          )}
        </select>
      )}
    </FieldShell>
  );
}

export function Checkbox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="inline-flex min-h-11 cursor-pointer items-center gap-3 text-[16px] text-ink select-none">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-5 shrink-0 rounded-[6px] accent-brand"
      />
      {label}
    </label>
  );
}

/** Read-only label and value. */
export function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cx('min-w-0', className)}>
      <div className="text-[14px] text-ink-3">{label}</div>
      <div className="value mt-0.5 min-h-[1.5em] text-[16px] break-words">{children || <span className="text-ink-3">—</span>}</div>
    </div>
  );
}

// ── Data atoms ──

export function Money({ value, className, sign }: { value: number; className?: string; sign?: '+' | '−' }) {
  return (
    <span className={cx('num whitespace-nowrap', className)}>
      {sign}
      {fmtMoney(value)}
    </span>
  );
}

export function Avatar({ name, size = 'md', className }: { name: string; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  return (
    <span
      aria-hidden
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-full bg-ink font-semibold text-white',
        size === 'sm' && 'size-7 text-[12.5px]',
        size === 'md' && 'size-10 text-[14px]',
        size === 'lg' && 'size-14 text-[19px]',
        className
      )}
    >
      {initials(name)}
    </span>
  );
}

export type Tone = 'neutral' | 'brand' | 'go' | 'dark';

const TONE: Record<Tone, string> = {
  neutral: 'bg-ground-2 text-ink-2',
  brand: 'bg-brand-soft text-brand-ink',
  go: 'bg-go-soft text-go',
  dark: 'bg-ink text-white',
};

export function Tag({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13.5px] font-semibold whitespace-nowrap [&_svg]:size-3.5 [&_svg]:stroke-[2.5]',
        TONE[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

/** Round count marker: brand red, the number of things waiting. */
export function Count({ n, className }: { n: number; className?: string }) {
  return (
    <span
      className={cx(
        'num inline-grid h-6 min-w-6 place-items-center rounded-full bg-brand px-1.5 text-[13px] leading-none font-bold text-white',
        className
      )}
    >
      {n > 99 ? '99+' : n}
    </span>
  );
}

/** Module mark: an ink tile with a white pictogram, like a wayfinding symbol. */
export function Picto({ children, tone = 'dark', className }: { children: ReactNode; tone?: 'dark' | 'brand' | 'soft'; className?: string }) {
  return (
    <span
      aria-hidden
      className={cx(
        'grid size-11 shrink-0 place-items-center rounded-[13px] [&_svg]:size-[22px] [&_svg]:stroke-[2.1]',
        tone === 'dark' && 'bg-ink text-white',
        tone === 'brand' && 'bg-brand text-white',
        tone === 'soft' && 'bg-ground text-ink',
        className
      )}
    >
      {children}
    </span>
  );
}

export function Spinner({ label = 'กำลังโหลด' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2.5 py-16 text-[16px] text-ink-3" role="status">
      <LoaderCircle className="size-5 animate-spin" aria-hidden />
      {label}
    </div>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="card flex flex-wrap items-center justify-between gap-3 px-5 py-4" role="alert">
      <p className="text-[16px] font-medium text-brand-ink">{message}</p>
      {onRetry && (
        <Button size="sm" onClick={onRetry}>
          ลองอีกครั้ง
        </Button>
      )}
    </div>
  );
}

/** Nothing here yet: one plain sentence and the next step. */
export function EmptyState({ title, body, action, icon }: { title: string; body?: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-10 text-center">
      {icon && (
        <Picto tone="soft" className="mb-4 size-14 rounded-[16px] [&_svg]:size-7">
          {icon}
        </Picto>
      )}
      <p className="text-[18px] font-semibold text-ink">{title}</p>
      {body && <p className="mt-1.5 max-w-[44ch] text-[15.5px] text-ink-3">{body}</p>}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

/** Segmented filter: pills on a ground track, the active one is a white sign. */
export function TabRow<T extends string>({
  value,
  onChange,
  tabs,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  tabs: { value: T; label: string; count?: number }[];
  className?: string;
}) {
  return (
    <div role="tablist" className={cx('-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0', className)}>
      {tabs.map((t) => {
        const active = t.value === value;
        return (
          <button
            key={t.value}
            role="tab"
            aria-selected={active}
            type="button"
            onClick={() => onChange(t.value)}
            className={cx(
              'flex h-11 shrink-0 items-center gap-2 rounded-full px-4 text-[15.5px] font-semibold transition-colors',
              active ? 'bg-ink text-white' : 'bg-paper text-ink-2 shadow-[inset_0_0_0_1.5px_var(--color-rule)] hover:text-ink'
            )}
          >
            {t.label}
            {t.count !== undefined && (
              <span
                className={cx(
                  'num min-w-6 rounded-full px-1.5 text-center text-[13px] leading-6 font-bold',
                  active ? 'bg-white/20 text-white' : 'bg-ground-2 text-ink-2'
                )}
              >
                {t.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Section heading with an optional count and a trailing link or action. */
export function SectionHead({ title, count, action, id }: { title: ReactNode; count?: number; action?: ReactNode; id?: string }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3 px-1">
      <h2 id={id} className="flex items-center gap-2.5 text-[19px] font-bold">
        {title}
        {count !== undefined && count > 0 && <Count n={count} />}
      </h2>
      {action}
    </div>
  );
}
