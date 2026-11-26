import {Link, useParams} from 'react-router';

import {usePanel} from '../context.ts';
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
        {data.active.length === 0 ? (
          <p className="muted">{NOBODY}</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th className="num">#</th>
                <th>Klient</th>
                <th className="num">Pieczątki</th>
                <th className="num">Nagrody</th>
                <th>Ostatnia wizyta</th>
              </tr>
            </thead>
            <tbody>
              {data.active.map((r, i) => (
                <tr key={r.code}>
                  <td className="num rank">{i + 1}</td>
                  <td>{customer(r.code)}</td>
                  <td className="num">{r.stamps}</td>
                  <td className="num">{r.redeems}</td>
                  <td>{date(r.lastVisit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      <Card title="Najdłużej nieobecni">
        {data.away.length === 0 ? (
          <p className="muted">{NOBODY}</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Klient</th>
                <th>Ostatnia wizyta</th>
                <th className="num">Od ostatniej wyżerki</th>
              </tr>
            </thead>
            <tbody>
              {data.away.map(r => (
                <tr key={r.code}>
                  <td>{customer(r.code)}</td>
                  <td>{date(r.lastVisit)}</td>
                  <td className="num">
                    <span className={r.daysAway >= 30 ? 'badge danger' : r.daysAway >= 14 ? 'badge' : undefined}>
                      {daysText(r.daysAway)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
