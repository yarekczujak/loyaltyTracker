import {useEffect, useState} from 'react';
import {useParams} from 'react-router';

import {errorMessage} from '../api.ts';
import {usePanel} from '../context.ts';
import {DataTable} from '../table.tsx';
import {Card, ConfirmDialog, Field, FormNote, Loading, date, useForm, useLoad} from '../ui.tsx';
import {ASSET_PLACES, type Assets} from './Logos.tsx';

const useBusiness = () => {
  const {businessId} = useParams();
  return `/panel/businesses/${businessId}`;
};

/** an action from a list (remove, ...): its error shown above the list */
function useAction(after: () => unknown) {
  const [error, setError] = useState<string | null>(null);
  const run = (action: () => Promise<unknown>) => async () => {
    setError(null);
    try {
      await action();
      await after();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return {run, error};
}

// ---- the tills

type Till = {id: string; label: string; qr: string};

/** the till's code from the server, with the chosen logo in the middle - to print */
function TillQr({till, base, version, onRemove}: {till: Till; base: string; version: string; onRemove: () => void}) {
  const {api} = usePanel();
  const [src, setSrc] = useState<string | undefined>();
  useEffect(() => {
    api.image(`${base}/tills/${till.id}/qr.png`).then(setSrc, () => setSrc(undefined));
  }, [api, base, till.id, version]);
  return (
    <figure className="till">
      <img src={src} alt={`Kod QR: ${till.label}`} width={180} height={180} />
      <figcaption>
        <strong>{till.label}</strong>
        <code>{till.qr}</code>
        {src && (
          <a href={src} download={`kasa-${till.id}.png`}>
            Pobierz kod (PNG)
          </a>
        )}
      </figcaption>
      <button type="button" className="remove" aria-label={`Usuń kasę: ${till.label}`} onClick={onRemove}>
        ×
      </button>
    </figure>
  );
}

export function Tills() {
  const {api} = usePanel();
  const base = useBusiness();
  const {data, error, reload} = useLoad(() => api.get<{tills: Till[]}>(`${base}/tills`), [api, base]);
  const {data: assets, reload: reloadAssets} = useLoad(() => api.get<Assets>(`${base}/assets`), [api, base]);
  const action = useAction(() => Promise.all([reload(), reloadAssets()]));
  /** the till asked about before it goes */
  const [removing, setRemoving] = useState<Till | null>(null);
  const form = useForm({id: '', label: ''});
  const add = form.submit(async v => {
    await api.post(`${base}/tills`, {id: v.id.trim(), label: v.label.trim()});
    form.setValues({id: '', label: ''});
    await reload();
  });
  // the codes are drawn again when the logo in them changes
  const version = `${assets?.qrLogo}:${assets?.assets[assets?.qrLogo ?? ''] ?? ''}`;
  return (
    <>
      <Card title="Kasy">
        {assets && (
          <div className="field narrow">
            <label htmlFor="qr-logo">Logo w kodzie QR</label>
            <select
              id="qr-logo"
              value={assets.qrLogo}
              onChange={e => action.run(() => api.put(`${base}/qr-logo`, {kind: e.target.value}))()}>
              <option value="none">Brak logo</option>
              {ASSET_PLACES.map(p => (
                <option key={p.kind} value={p.kind} disabled={!assets.assets[p.kind]}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        )}
        <FormNote error={action.error} />
        {!data ? (
          <Loading error={error} />
        ) : (
          <div className="tills">
            {data.tills.map(t => (
              <TillQr
                key={t.id}
                till={t}
                base={base}
                version={version}
                onRemove={() => setRemoving(t)}
              />
            ))}
          </div>
        )}
      </Card>
      {removing && (
        <ConfirmDialog
          question="Czy na pewno chcesz usunąć?"
          confirm="Usuń"
          onCancel={() => setRemoving(null)}
          onConfirm={() => {
            const till = removing;
            setRemoving(null);
            action.run(() => api.del(`${base}/tills/${till.id}`))();
          }}
        />
      )}
      <form onSubmit={add}>
        <Card title="Nowa kasa">
          <div className="grid">
            <Field label="Identyfikator kasy" required pattern="[a-z0-9-]{1,40}" {...form.field('id')} />
            <Field label="Opis" required {...form.field('label')} />
          </div>
          <FormNote error={form.error} />
          <button type="submit">Dodaj kasę</button>
        </Card>
      </form>
    </>
  );
}

// ---- the promotions

type Promotion = {id: string; title: string; body: string; badge?: string; validFrom: string; validTo: string};

export function Promotions() {
  const {api} = usePanel();
  const base = useBusiness();
  const {data, error, reload} = useLoad(() => api.get<{promotions: Promotion[]}>(`${base}/promotions`), [api, base]);
  const action = useAction(reload);
  const empty = {title: '', body: '', badge: '', validFrom: '', validTo: ''};
  const form = useForm(empty);
  /** the promotion in the form, or null: a new one */
  const [editing, setEditing] = useState<Promotion | null>(null);
  const startNew = () => {
    setEditing(null);
    form.setValues(empty);
  };
  const edit = (p: Promotion) => {
    setEditing(p);
    form.setValues({title: p.title, body: p.body, badge: p.badge ?? '', validFrom: p.validFrom, validTo: p.validTo});
  };
  const save = form.submit(async v => {
    const body = {...v, badge: v.badge || undefined};
    if (editing) {
      await api.put(`${base}/promotions/${editing.id}`, body);
    } else {
      await api.post(`${base}/promotions`, body);
    }
    startNew();
    await reload();
  });
  return (
    <>
      <Card title="Promocje">
        <FormNote error={action.error} />
        {!data ? (
          <Loading error={error} />
        ) : (
          <DataTable
            rows={data.promotions}
            rowKey={p => p.id}
            rowClass={p => (editing?.id === p.id ? 'editing' : undefined)}
            empty="Brak promocji."
            columns={[
              {key: 'title', label: 'Tytuł', value: p => p.title, render: p => <strong>{p.title}</strong>},
              {key: 'body', label: 'Treść', value: p => p.body},
              {
                key: 'badge',
                label: 'Etykieta',
                value: p => p.badge ?? '',
                render: p => p.badge && <span className="badge">{p.badge}</span>,
              },
              {key: 'from', label: 'Od', value: p => new Date(p.validFrom), render: p => date(p.validFrom)},
              {key: 'to', label: 'Do', value: p => new Date(p.validTo), render: p => date(p.validTo)},
              {
                key: 'actions',
                label: '',
                plain: true,
                num: true,
                value: () => null,
                render: p => (
                  <span className="actions">
                    <button type="button" className="ghost small" onClick={() => edit(p)}>
                      Edytuj
                    </button>
                    <button
                      type="button"
                      className="ghost small"
                      onClick={action.run(async () => {
                        await api.del(`${base}/promotions/${p.id}`);
                        if (editing?.id === p.id) {
                          startNew();
                        }
                      })}>
                      Usuń
                    </button>
                  </span>
                ),
              },
            ]}
          />
        )}
      </Card>
      <form onSubmit={save}>
        <Card title={editing ? 'Edycja promocji' : 'Nowa promocja'}>
          <Field label="Tytuł" required wide {...form.field('title')} />
          <div className="grid">
            <Field label="Etykieta" {...form.field('badge')} />
            <Field label="Od" type="date" required {...form.field('validFrom')} />
            <Field label="Do" type="date" required {...form.field('validTo')} />
          </div>
          <Field label="Treść" multiline {...form.field('body')} />
          <FormNote error={form.error} />
          <div className="row">
            <button type="submit">{editing ? 'Zapisz zmiany' : 'Dodaj promocję'}</button>
            {editing && (
              <button type="button" className="ghost" onClick={startNew}>
                Anuluj
              </button>
            )}
          </div>
        </Card>
      </form>
    </>
  );
}

// ---- the staff

type Person = {id: string; email: string; name: string; role: 'owner' | 'staff'};

const ROLE_NAMES = {owner: 'właściciel', staff: 'pracownik'};

export function Staff() {
  const {api, session} = usePanel();
  const base = useBusiness();
  const {data, error, reload} = useLoad(() => api.get<{staff: Person[]}>(`${base}/staff`), [api, base]);
  const action = useAction(reload);
  const empty = {email: '', name: '', password: '', role: 'staff'};
  const form = useForm(empty);
  const add = form.submit(async v => {
    await api.post(`${base}/staff`, v);
    form.setValues(empty);
    await reload();
  });
  return (
    <>
      <Card title="Pracownicy">
        <FormNote error={action.error} />
        {!data ? (
          <Loading error={error} />
        ) : (
          <DataTable
            rows={data.staff}
            rowKey={p => p.id}
            empty="Nikt jeszcze nie ma dostępu do tej firmy."
            columns={[
              {key: 'email', label: 'E-mail', value: p => p.email},
              {key: 'name', label: 'Imię', value: p => p.name},
              {key: 'role', label: 'Rola', value: p => ROLE_NAMES[p.role]},
              {
                key: 'actions',
                label: '',
                plain: true,
                num: true,
                value: () => null,
                render: p =>
                  p.id !== session.user.id && (
                    <button type="button" className="ghost small" onClick={action.run(() => api.del(`${base}/staff/${p.id}`))}>
                      Usuń
                    </button>
                  ),
              },
            ]}
          />
        )}
      </Card>
      <form onSubmit={add}>
        <Card title="Nowy pracownik">
          <div className="grid">
            <Field label="E-mail" type="email" required {...form.field('email')} />
            <Field label="Imię" required {...form.field('name')} />
            <Field label="Hasło" type="password" required {...form.field('password')} />
            <div className="field">
              <label htmlFor="staff-role">Rola</label>
              <select id="staff-role" value={form.values.role} onChange={e => form.field('role').onChange(e.target.value)}>
                <option value="staff">pracownik</option>
                <option value="owner">właściciel</option>
              </select>
            </div>
          </div>
          <FormNote error={form.error} />
          <button type="submit">Dodaj pracownika</button>
        </Card>
      </form>
    </>
  );
}
