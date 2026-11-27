import {useState, type FormEvent} from 'react';
import {Link, NavLink, Outlet, useParams} from 'react-router';

import {errorMessage} from '../api.ts';
import {usePanel} from '../context.ts';
import {DataTable} from '../table.tsx';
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
  const {data: images} = useLoad(
    () => api.get<{assets: Partial<Record<string, string>>}>(`/panel/businesses/${businessId}/assets`),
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
          <h1 className="with-logo">
            {images?.assets.logo && <img src={api.url(images.assets.logo)} alt="" />}
            {business.name}
          </h1>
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
        {session.user.isAdmin && tab('dane', 'Dane firmy')}
        {tab('.', 'Klienci')}
        {tab('kasy', 'Kasy')}
        {tab('promocje', 'Promocje')}
        {manages && tab('logo', 'Logo')}
        {manages && tab('pracownicy', 'Pracownicy')}
        {tab('dashboard', 'Dashboard')}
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
      ) : (
        <DataTable
          rows={data.customers}
          rowKey={c => c.code}
          filterable={false}
          empty={search ? 'Nie ma klienta o tym numerze.' : 'Nie ma jeszcze klientów.'}
          columns={[
            {
              key: 'code',
              label: 'Numer',
              value: c => c.code,
              render: c => (
                <Link to={`klienci/${c.code}`}>
                  <code>{c.code}</code>
                </Link>
              ),
            },
            {key: 'card', label: 'Karta', value: c => c.progress.filled, render: c => <Stamps progress={c.progress} />},
            {key: 'redeems', label: 'Nagrody', value: c => c.progress.totalRedeems, num: true},
            {key: 'consent', label: 'Zgoda marketingowa', value: c => (c.marketingConsent ? 'tak' : 'nie')},
            {
              key: 'status',
              label: 'Status',
              value: c => (c.blocked ? 'Zablokowany' : 'aktywny'),
              render: c => (c.blocked ? <span className="badge danger">Zablokowany</span> : 'aktywny'),
            },
            {key: 'joined', label: 'Dołączył', value: c => new Date(c.joinedAt), render: c => dateTime(c.joinedAt)},
          ]}
        />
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
      <DataTable
        rows={data.events}
        rowKey={e => e.id}
        rowClass={e => (voided.has(e.id) ? 'voided' : undefined)}
        empty="Brak zdarzeń."
        columns={[
          {key: 'when', label: 'Kiedy', value: e => new Date(e.createdAt), render: e => dateTime(e.createdAt)},
          {key: 'type', label: 'Zdarzenie', value: e => EVENT_NAMES[e.type]},
          {key: 'till', label: 'Kasa', value: e => e.tillId ?? '—'},
          {key: 'who', label: 'Kto', value: e => e.staffEmail ?? 'klient'},
          {
            key: 'action',
            label: '',
            plain: true,
            num: true,
            value: () => null,
            render: e =>
              e.type === 'stamp' &&
              (voided.has(e.id) ? (
                <span className="muted">anulowana</span>
              ) : (
                <button
                  type="button"
                  className="ghost small"
                  onClick={act(() => api.post(`/panel/businesses/${businessId}/events/${e.id}/void`))}>
                  Anuluj
                </button>
              )),
          },
        ]}
      />
    </Card>
  );
}
