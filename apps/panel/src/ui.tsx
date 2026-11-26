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
};

export function Field({label, value, onChange, type = 'text', required, multiline, hint, ...rest}: FieldProps) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {multiline ? (
        <textarea id={id} value={value} required={required} onChange={e => onChange(e.target.value)} rows={3} />
      ) : (
        <input id={id} type={type} value={value} required={required} onChange={e => onChange(e.target.value)} {...rest} />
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
