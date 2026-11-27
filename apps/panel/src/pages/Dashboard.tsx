import {Link, useParams} from 'react-router';

import {usePanel} from '../context.ts';
import {DataTable} from '../table.tsx';
import {Card, Loading, date, useLoad} from '../ui.tsx';

type Row = {code: string; stamps: number; redeems: number; lastVisit: string; daysAway: number};

/** "dziś", "1 dzień", "12 dni" */
export const daysText = (days: number) => (days === 0 ? 'dziś' : days === 1 ? '1 dzień' : `${days} dni`);

const NOBODY = 'Nikt jeszcze nie zebrał pieczątki.';

/** who eats the most kebabs, who has not come for the longest - a visit is a stamp or a reward */
export function Dashboard() {
  const {api} = usePanel();
  const {businessId} = useParams();
  const {data, error} = useLoad(
    () => api.get<{active: Row[]; away: Row[]}>(`/panel/businesses/${businessId}/dashboard`),
    [api, businessId],
  );
  const customer = (code: string) => (
    <Link to={`../klienci/${code}`} relative="path">
      <code>{code}</code>
    </Link>
  );
  if (!data) {
    return <Loading error={error} />;
  }
  return (
    <div className="dashboard">
      <Card title="Najbardziej aktywni pożeracze kebabów">
        <DataTable
          rows={data.active.map((r, i) => ({...r, rank: i + 1}))}
          rowKey={r => r.code}
          empty={NOBODY}
          filterable={false}
          columns={[
            {key: 'rank', label: '#', value: r => r.rank, num: true, render: r => <span className="rank">{r.rank}</span>},
            {key: 'code', label: 'Klient', value: r => r.code, render: r => customer(r.code)},
            {key: 'stamps', label: 'Pieczątki', value: r => r.stamps, num: true},
            {key: 'redeems', label: 'Nagrody', value: r => r.redeems, num: true},
            {key: 'last', label: 'Ostatnia wizyta', value: r => new Date(r.lastVisit), render: r => date(r.lastVisit)},
          ]}
        />
      </Card>
      <Card title="Najdłużej nieobecni">
        <DataTable
          rows={data.away}
          rowKey={r => r.code}
          empty={NOBODY}
          filterable={false}
          columns={[
            {key: 'code', label: 'Klient', value: r => r.code, render: r => customer(r.code)},
            {key: 'last', label: 'Ostatnia wizyta', value: r => new Date(r.lastVisit), render: r => date(r.lastVisit)},
            {
              key: 'days',
              label: 'Od ostatniej wyżerki',
              value: r => r.daysAway,
              num: true,
              render: r => (
                <span className={r.daysAway >= 30 ? 'badge danger' : r.daysAway >= 14 ? 'badge' : undefined}>
                  {daysText(r.daysAway)}
                </span>
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
}
