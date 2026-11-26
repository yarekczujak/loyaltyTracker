import {useEffect, useState} from 'react';
import {useParams} from 'react-router';

import {errorMessage} from '../api.ts';
import {usePanel} from '../context.ts';
import {Card, Field, FormNote, Loading, date, dateTime, useForm, useLoad} from '../ui.tsx';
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
function TillQr({till, base, version}: {till: Till; base: string; version: string}) {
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
    </figure>
  );
}

export function Tills() {
  const {api} = usePanel();
  const base = useBusiness();
  const {data, error, reload} = useLoad(() => api.get<{tills: Till[]}>(`${base}/tills`), [api, base]);
  const {data: assets, reload: reloadAssets} = useLoad(() => api.get<Assets>(`${base}/assets`), [api, base]);
  const action = useAction(reloadAssets);
  const form = useForm({id: '', label: ''});
  const add = form.submit(async v => {
    await api.post(`${base}/tills`, {id: v.id.trim(), label: v.label.trim()});
    form.setValues({id: '', label: ''});
    await reload();
  });
  const uploaded = ASSET_PLACES.filter(p => assets?.assets[p.kind]);
  // the codes are drawn again when the logo in them changes
  const version = `${assets?.qrLogo}:${assets?.assets[assets?.qrLogo ?? ''] ?? ''}`;
  return (
    <>
      <Card title="Kasy">
        <p className="muted">Kod QR kasy wydrukuj i pokazuj klientowi przy płaceniu - skan daje pieczątkę.</p>
        {assets && (
          <div className="field narrow">
            <label htmlFor="qr-logo">Logo w kodzie QR</label>
            <select
              id="qr-logo"
              value={assets.qrLogo}
              onChange={e => action.run(() => api.put(`${base}/qr-logo`, {kind: e.target.value}))()}>
              {ASSET_PLACES.map(p => (
                <option key={p.kind} value={p.kind} disabled={!assets.assets[p.kind]}>
                  {p.name}
                  {assets.assets[p.kind] ? '' : ' (brak - wgraj w zakładce Logo)'}
                </option>
              ))}
            </select>
            {uploaded.length === 0 && <small>Bez wgranego logo kod jest bez logo w środku.</small>}
          </div>
        )}
        <FormNote error={action.error} />
        {!data ? (
          <Loading error={error} />
        ) : (
          <div className="tills">
            {data.tills.map(t => (
              <TillQr key={t.id} till={t} base={base} version={version} />
            ))}
          </div>
        )}
      </Card>
      <form onSubmit={add}>
        <Card title="Nowa kasa">
          <div className="grid">
            <Field label="Identyfikator kasy" required pattern="[a-z0-9-]{1,40}" hint="np. lokal-2" {...form.field('id')} />
            <Field label="Opis" required hint="np. adres lokalu" {...form.field('label')} />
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
  const add = form.submit(async v => {
    await api.post(`${base}/promotions`, {...v, badge: v.badge || undefined});
    form.setValues(empty);
    await reload();
  });
  return (
    <>
      <Card title="Promocje">
        <FormNote error={action.error} />
        {!data ? (
          <Loading error={error} />
        ) : data.promotions.length === 0 ? (
          <p className="muted">Brak promocji.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Tytuł</th>
                <th>Treść</th>
                <th>Etykieta</th>
                <th>Ważna</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.promotions.map(p => (
                <tr key={p.id}>
                  <td>{p.title}</td>
                  <td>{p.body}</td>
                  <td>{p.badge && <span className="badge">{p.badge}</span>}</td>
                  <td>
                    {date(p.validFrom)} – {date(p.validTo)}
                  </td>
                  <td className="num">
                    <button type="button" className="ghost small" onClick={action.run(() => api.del(`${base}/promotions/${p.id}`))}>
                      Usuń
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      <form onSubmit={add}>
        <Card title="Nowa promocja">
          <div className="grid">
            <Field label="Tytuł" required {...form.field('title')} />
            <Field label="Etykieta" hint="krótko, np. x2 (do 12 znaków)" {...form.field('badge')} />
            <Field label="Od" type="date" required {...form.field('validFrom')} />
            <Field label="Do" type="date" required {...form.field('validTo')} />
          </div>
          <Field label="Treść" required multiline {...form.field('body')} />
          <FormNote error={form.error} />
          <button type="submit">Dodaj promocję</button>
        </Card>
      </form>
    </>
  );
}

// ---- the messages to the customers

type Campaign = {id: string; title: string; body: string; recipients: number; sentAt: string};

export function Campaigns() {
  const {api} = usePanel();
  const base = useBusiness();
  const {data, error, reload} = useLoad(() => api.get<{campaigns: Campaign[]}>(`${base}/campaigns`), [api, base]);
  const form = useForm({title: '', body: ''});
  const send = form.submit(async v => {
    await api.post(`${base}/campaigns`, v);
    form.setValues({title: '', body: ''});
    await reload();
  });
  return (
    <>
      <form onSubmit={send}>
        <Card title="Nowa wiadomość">
          <p className="muted">Trafi do skrzynki w aplikacji klientów, którzy zgodzili się na marketing.</p>
          <Field label="Tytuł" required {...form.field('title')} />
          <Field label="Treść" required multiline {...form.field('body')} />
          <FormNote error={form.error} />
          <button type="submit">Wyślij</button>
        </Card>
      </form>
      <Card title="Wysłane">
        {!data ? (
          <Loading error={error} />
        ) : data.campaigns.length === 0 ? (
          <p className="muted">Nic jeszcze nie wysłano.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Tytuł</th>
                <th>Treść</th>
                <th className="num">Odbiorców</th>
                <th>Wysłano</th>
              </tr>
            </thead>
            <tbody>
              {data.campaigns.map(c => (
                <tr key={c.id}>
                  <td>{c.title}</td>
                  <td>{c.body}</td>
                  <td className="num">{c.recipients}</td>
                  <td>{dateTime(c.sentAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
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
        ) : data.staff.length === 0 ? (
          <p className="muted">Nikt jeszcze nie ma dostępu do tej firmy.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>E-mail</th>
                <th>Imię</th>
                <th>Rola</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.staff.map(p => (
                <tr key={p.id}>
                  <td>{p.email}</td>
                  <td>{p.name}</td>
                  <td>{ROLE_NAMES[p.role]}</td>
                  <td className="num">
                    {p.id !== session.user.id && (
                      <button type="button" className="ghost small" onClick={action.run(() => api.del(`${base}/staff/${p.id}`))}>
                        Usuń
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      <form onSubmit={add}>
        <Card title="Nowy pracownik">
          <div className="grid">
            <Field label="E-mail" type="email" required {...form.field('email')} />
            <Field label="Imię" required {...form.field('name')} />
            <Field label="Hasło" type="password" required hint="co najmniej 8 znaków" {...form.field('password')} />
            <div className="field">
              <label htmlFor="staff-role">Rola</label>
              <select id="staff-role" value={form.values.role} onChange={e => form.field('role').onChange(e.target.value)}>
                <option value="staff">pracownik - klienci i anulowanie pieczątek</option>
                <option value="owner">właściciel - wszystko w tej firmie</option>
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
