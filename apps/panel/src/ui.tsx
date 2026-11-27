import {useCallback, useEffect, useId, useState, type FormEvent, type ReactNode} from 'react';

import {errorMessage} from './api.ts';

/** loads on mount and when the deps change; reload() after a change */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => load().then(setData, e => setError(errorMessage(e))), deps);
  useEffect(() => {
    reload();
  }, [reload]);
  return {data, error, reload};
}

/** a check of the form's own (before the API): its message is shown */
export class FormError extends Error {}

/** a form's values, its error and its "saved" note */
export function useForm<T extends Record<string, string>>(initial: T) {
  const [values, setValues] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const field = (name: keyof T & string) => ({
    value: values[name],
    onChange: (v: string) => {
      setSaved(false);
      setValues(s => ({...s, [name]: v}));
    },
  });
  const submit = (action: (v: T) => Promise<unknown>) => async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaved(false);
    try {
      await action(values);
      setSaved(true);
    } catch (err) {
      setError(err instanceof FormError ? err.message : errorMessage(err));
    }
  };
  return {values, setValues, field, submit, error, saved};
}

type FieldProps = {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
  multiline?: boolean;
  hint?: string;
  min?: number;
  max?: number;
  pattern?: string;
  /** the whole width of the form, a bigger font - the main field (a title) */
  wide?: boolean;
};

export function Field({label, value, onChange, type = 'text', required, multiline, hint, wide, ...rest}: FieldProps) {
  const id = useId();
  // a password: the eye on the right shows it
  const [shown, setShown] = useState(false);
  const input = (
    <input
      id={id}
      type={type === 'password' && shown ? 'text' : type}
      value={value}
      required={required}
      onChange={e => onChange(e.target.value)}
      {...rest}
    />
  );
  return (
    <div className={wide ? 'field wide' : 'field'}>
      <label htmlFor={id}>{label}</label>
      {multiline ? (
        <textarea id={id} value={value} required={required} onChange={e => onChange(e.target.value)} rows={3} />
      ) : type === 'password' ? (
        <div className="password">
          {input}
          <button
            type="button"
            className="eye"
            aria-label={shown ? 'Ukryj hasło' : 'Pokaż hasło'}
            onClick={() => setShown(s => !s)}>
            <EyeIcon crossed={shown} />
          </button>
        </div>
      ) : (
        input
      )}
      {hint && <small>{hint}</small>}
    </div>
  );
}

export function FormNote({error, saved}: {error: string | null; saved?: boolean}) {
  if (error) {
    return (
      <p className="note error" role="alert">
        {error}
      </p>
    );
  }
  return saved ? <p className="note ok">Zapisano</p> : null;
}

export function Card({title, children, actions}: {title?: string; children: ReactNode; actions?: ReactNode}) {
  return (
    <section className="card">
      {(title || actions) && (
        <header>
          {title && <h2>{title}</h2>}
          {actions}
        </header>
      )}
      {children}
    </section>
  );
}

export function Loading({error}: {error?: string | null}) {
  return error ? <p className="note error">{error}</p> : <p className="muted">Ładowanie…</p>;
}

export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('pl-PL', {dateStyle: 'short', timeStyle: 'short'});
export const date = (iso: string) => new Date(iso).toLocaleDateString('pl-PL');

/** the panel's own "are you sure" - over the page; Esc or a click beside it: no */
export function ConfirmDialog({
  question,
  confirm,
  onConfirm,
  onCancel,
}: {
  question: string;
  confirm: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const titleId = useId();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);
  return (
    <div className="overlay" onClick={onCancel}>
      <div
        className="card dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={e => e.stopPropagation()}>
        <h2 id={titleId}>{question}</h2>
        <div className="row end">
          <button type="button" className="ghost" onClick={onCancel} autoFocus>
            Anuluj
          </button>
          <button type="button" className="danger" onClick={onConfirm}>
            {confirm}
          </button>
        </div>
      </div>
    </div>
  );
}

function EyeIcon({crossed}: {crossed: boolean}) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="3" />
      {crossed && <path d="M4 4l16 16" strokeLinecap="round" />}
    </svg>
  );
}
