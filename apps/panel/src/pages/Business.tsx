import {useState, type FormEvent} from 'react';
import {Link, NavLink, Outlet, useParams} from 'react-router';

import {errorMessage} from '../api.ts';
import {usePanel} from '../context.ts';
import {Card, Field, FormNote, Loading, dateTime, useLoad} from '../ui.tsx';

type Progress = {filled: number; remaining: number; full: boolean; totalStamps: number; totalRedeems: number};

type CustomerSummary = {
  code: string;
  joinedAt: string;
  marketingConsent: boolean;
  blocked: boolean;
  progress: Progress;
};

type HistoryEvent = {
  id: string;
  type: 'stamp' | 'redeem' | 'void';
  source: string;
  tillId: string | null;
  voids: string | null;
  staffEmail: string | null;
  createdAt: string;
};

const EVENT_NAMES = {stamp: 'Pieczątka', redeem: 'Nagroda', void: 'Anulowanie'};

/** one business: its name and numbers on top, the tabs below */
export function Business() {
  const {api, session} = usePanel();
  const {businessId} = useParams();
  const business = session.businesses.find(b => b.id === businessId);
  const {data: stats} = useLoad(
    () => api.get<{customers: number; stamps: number; voided: number; redeems: number}>(`/panel/businesses/${businessId}/stats`),
    [api, businessId],
  );
  const {data: program} = useLoad(
    () => api.get<{program: {stampsRequired: number; rewardName: string}}>(`/panel/businesses/${businessId}/program`),
    [api, businessId],
  );
  if (!business) {
    return <p className="muted">Nie ma takiej firmy albo nie masz do niej dostępu.</p>;
  }
  const manages = business.role !== 'staff';
  const tab = (to: string, label: string) => (
    <NavLink to={to} end={to === '.'}>
      {label}
    </NavLink>
  );
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{business.name}</h1>
          {program && (
            <p className="muted">
              {program.program.stampsRequired} pieczątek → {program.program.rewardName}
            </p>
          )}
        </div>
        {stats && (
          <dl className="stats">
            <div>
              <dt>Klienci</dt>
              <dd>{stats.customers}</dd>
            </div>
            <div>
              <dt>Pieczątki</dt>
              <dd>{stats.stamps - stats.voided}</dd>
            </div>
            <div>
              <dt>Nagrody</dt>
              <dd>{stats.redeems}</dd>
            </div>
          </dl>
        )}
      </div>
      <nav className="tabs">
        {tab('dashboard', 'Dashboard')}
        {tab('.', 'Klienci')}
        {tab('kasy', 'Kasy')}
        {tab('promocje', 'Promocje')}
        {tab('wiadomosci', 'Wiadomości')}
        {manages && tab('logo', 'Logo')}
        {manages && tab('pracownicy', 'Pracownicy')}
        {session.user.isAdmin && tab('dane', 'Dane firmy')}
      </nav>
      <Outlet />
    </>
  );
}

export function Customers() {
  const {api} = usePanel();
  const {businessId} = useParams();
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const {data, error} = useLoad(
    () =>
      api.get<{customers: CustomerSummary[]}>(
        `/panel/businesses/${businessId}/customers${search ? `?code=${encodeURIComponent(search)}` : ''}`,
      ),
    [api, businessId, search],
  );
  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    setSearch(query.trim());
  };
  return (
    <Card
      title="Klienci"
      actions={
        <form className="inline" onSubmit={onSearch}>
          <Field label="Numer klienta" value={query} onChange={setQuery} />
          <button type="submit">Szukaj</button>
        </form>
      }>
      {!data ? (
        <Loading error={error} />
      ) : data.customers.length === 0 ? (
        <p className="muted">{search ? 'Nie ma klienta o tym numerze.' : 'Nie ma jeszcze klientów.'}</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Numer</th>
              <th>Karta</th>
              <th className="num">Nagrody</th>
              <th>Zgoda marketingowa</th>
              <th>Status</th>
              <th>Dołączył</th>
            </tr>
          </thead>
          <tbody>
            {data.customers.map(c => (
              <tr key={c.code}>
                <td>
                  <Link to={`klienci/${c.code}`}>
                    <code>{c.code}</code>
                  </Link>
                </td>
                <td>
                  <Stamps progress={c.progress} />
                </td>
                <td className="num">{c.progress.totalRedeems}</td>
                <td>{c.marketingConsent ? 'tak' : 'nie'}</td>
                <td>{c.blocked ? <span className="badge danger">Zablokowany</span> : 'aktywny'}</td>
                <td>{dateTime(c.joinedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

function Stamps({progress}: {progress: Progress}) {
  const total = progress.filled + progress.remaining;
  return (
    <span className={progress.full ? 'stamps full' : 'stamps'}>
      <span className="bar">
        <span style={{width: `${(100 * progress.filled) / total}%`}} />
      </span>
      {`${progress.filled}/${total}`}
    </span>
  );
}

/** one customer's card: the history; the staff voids a stamp, the owner blocks the customer */
export function Customer() {
  const {api, session} = usePanel();
  const {businessId, code} = useParams();
  const [error, setError] = useState<string | null>(null);
  const {data, error: loadError, reload} = useLoad(
    () =>
      api.get<{customer: CustomerSummary; progress: Progress; events: HistoryEvent[]}>(
        `/panel/businesses/${businessId}/customers/${code}`,
      ),
    [api, businessId, code],
  );
  if (!data) {
    return <Loading error={loadError} />;
  }
  const role = session.businesses.find(b => b.id === businessId)?.role;
  const act = (run: () => Promise<unknown>) => async () => {
    setError(null);
    try {
      await run();
      await reload();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  const voided = new Set(data.events.filter(e => e.voids).map(e => e.voids));
  const blockUrl = `/panel/businesses/${businessId}/customers/${code}/block`;
  return (
    <Card
      title={`Klient ${data.customer.code}`}
      actions={
        role !== 'staff' &&
        (data.customer.blocked ? (
          <button type="button" className="ghost" onClick={act(() => api.del(blockUrl))}>
            Odblokuj
          </button>
        ) : (
          <button type="button" className="danger" onClick={act(() => api.post(blockUrl))}>
            Zablokuj
          </button>
        ))
      }>
      <div className="summary">
        <Stamps progress={data.progress} />
        <span>odebranych nagród: {data.progress.totalRedeems}</span>
        <span>{data.customer.blocked ? <span className="badge danger">Zablokowany</span> : 'aktywny'}</span>
        <span className="muted">dołączył {dateTime(data.customer.joinedAt)}</span>
      </div>
      <FormNote error={error} />
      <table>
        <thead>
          <tr>
            <th>Kiedy</th>
            <th>Zdarzenie</th>
            <th>Kasa</th>
            <th>Kto</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {data.events.map(e => (
            <tr key={e.id} className={voided.has(e.id) ? 'voided' : undefined}>
              <td>{dateTime(e.createdAt)}</td>
              <td>{EVENT_NAMES[e.type]}</td>
              <td>{e.tillId ?? '—'}</td>
              <td>{e.staffEmail ?? 'klient'}</td>
              <td className="num">
                {e.type === 'stamp' &&
                  (voided.has(e.id) ? (
                    <span className="muted">anulowana</span>
                  ) : (
                    <button
                      type="button"
                      className="ghost small"
                      onClick={act(() => api.post(`/panel/businesses/${businessId}/events/${e.id}/void`))}>
                      Anuluj
                    </button>
                  ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {data.events.length === 0 && <p className="muted">Brak zdarzeń.</p>}
    </Card>
  );
}
