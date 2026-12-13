import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
} from 'react';
import { CloseIcon } from './icons';

type Tone = 'primary' | 'secondary' | 'quiet' | 'danger';

const TONES: Record<Tone, string> = {
  primary:
    'bg-pen hover:bg-pen-deep text-white font-semibold border-transparent',
  secondary: 'border-rule-strong hover:border-pen text-ink bg-sheet',
  quiet: 'border-transparent text-pen hover:bg-pen-wash',
  danger: 'border-rule-strong hover:border-numbering text-numbering bg-sheet',
};

export function Button({
  tone = 'secondary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone }) {
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-1.5 rounded-[4px] border px-3 py-2 text-[14px] disabled:cursor-not-allowed disabled:opacity-60 ${TONES[tone]} ${className}`}
      {...props}
    />
  );
}

/** One of a few choices, shown all at once. */
export function Choice({
  selected,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { selected: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={`rounded-[3px] border px-2.5 py-1.5 text-[13px] disabled:opacity-40 ${
        selected
          ? 'border-pen bg-pen font-semibold text-white'
          : 'border-rule hover:border-pen bg-sheet'
      } ${className}`}
      {...props}
    />
  );
}

export function Field({
  label,
  error,
  className = '',
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string | null;
}) {
  return (
    <label className={`grid min-w-0 gap-1 text-[13px] ${className}`}>
      <span className="text-ink-2">{label}</span>
      <input
        aria-invalid={error ? true : undefined}
        className="border-rule-strong bg-sheet-sunk aria-invalid:border-numbering w-full min-w-0 rounded-[3px] border px-2.5 py-2 text-[15px]"
        {...props}
      />
      {error ? <span className="text-numbering">{error}</span> : null}
    </label>
  );
}

export function Group({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="grid gap-1.5">
      <legend className="text-ink-2 mb-1.5 text-[13px]">{label}</legend>
      {children}
    </fieldset>
  );
}

/** A side sheet laid on the counter next to the book. */
export function Panel({
  title,
  kicker,
  onClose,
  closeLabel,
  children,
}: {
  title: ReactNode;
  kicker?: ReactNode;
  onClose: () => void;
  closeLabel: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={typeof title === 'string' ? title : undefined}
      className="bg-sheet border-rule shadow-lifted animate-drop rounded-[4px] border"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
    >
      <header className="border-rule flex items-start gap-3 border-b px-4 py-3">
        <div className="min-w-0 flex-1">
          {kicker}
          <h2 className="condensed truncate text-xl leading-tight font-bold">
            {title}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={closeLabel}
          className="text-ink-3 hover:text-ink -mr-1 rounded-[3px] p-1"
        >
          <CloseIcon className="size-5" />
        </button>
      </header>
      <div className="grid gap-4 px-4 py-4">{children}</div>
    </section>
  );
}

export function Notice({
  tone = 'info',
  children,
}: {
  tone?: 'info' | 'error' | 'done';
  children: ReactNode;
}) {
  const styles = {
    info: 'bg-pen-wash text-ink',
    error: 'bg-[#fbe9e7] text-numbering',
    done: 'bg-stamp-wash text-stamp',
  };
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={`rounded-[3px] px-3 py-2 text-sm ${styles[tone]}`}
    >
      {children}
    </p>
  );
}
