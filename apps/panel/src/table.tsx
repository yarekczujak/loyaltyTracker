import {useId, useMemo, useState, type ReactNode} from 'react';

export type Column<T> = {
  key: string;
  label: string;
  /** what the column sorts and filters by: a number, a date or a text */
  value: (row: T) => string | number | Date | null;
  /** how the cell shows it (by default: the value) */
  render?: (row: T) => ReactNode;
  num?: boolean;
  /** not sortable (a column of buttons) */
  plain?: boolean;
};

type Sort = {key: string; dir: 1 | -1} | null;

const text = (v: string | number | Date | null) =>
  v === null ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : String(v);

const compare = (a: string | number | Date | null, b: string | number | Date | null) => {
  if (a === null || b === null) {
    return a === b ? 0 : a === null ? 1 : -1;
  }
  if (a instanceof Date && b instanceof Date) {
    return a.getTime() - b.getTime();
  }
  if (typeof a === 'number' && typeof b === 'number') {
    return a - b;
  }
  return String(a).localeCompare(String(b), 'pl', {numeric: true});
};

/** a table of the panel: a header click sorts (again: the other way), the filter keeps the rows with its text */
export function DataTable<T>({
  rows,
  columns,
  rowKey,
  rowClass,
  empty = 'Brak danych.',
  filterable = true,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  rowClass?: (row: T) => string | undefined;
  empty?: string;
  /** false: no filter field (the page has its own) */
  filterable?: boolean;
}) {
  const filterId = useId();
  const [filter, setFilter] = useState('');
  const [sort, setSort] = useState<Sort>(null);

  const shown = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    const kept = needle
      ? rows.filter(r =>
          columns.some(c => {
            const v = c.value(r);
            const cell = text(v).toLowerCase();
            const seen = v instanceof Date ? v.toLocaleDateString('pl-PL').toLowerCase() : '';
            return cell.includes(needle) || seen.includes(needle);
          }),
        )
      : rows;
    if (!sort) {
      return kept;
    }
    const column = columns.find(c => c.key === sort.key)!;
    return [...kept].sort((a, b) => sort.dir * compare(column.value(a), column.value(b)));
  }, [rows, columns, filter, sort]);

  const toggle = (key: string) =>
    setSort(s => (s?.key === key ? {key, dir: s.dir === 1 ? -1 : 1} : {key, dir: 1}));

  if (rows.length === 0) {
    return <p className="muted">{empty}</p>;
  }
  return (
    <div className="data-table">
      {filterable && (
        <div className="filter">
          <label htmlFor={filterId}>Filtruj</label>
          <input
            id={filterId}
            type="search"
            value={filter}
            placeholder="szukaj w tabeli…"
            onChange={e => setFilter(e.target.value)}
          />
        </div>
      )}
      <table>
        <thead>
          <tr>
            {columns.map(c => {
              const on = sort?.key === c.key;
              return (
                <th
                  key={c.key}
                  className={c.num ? 'num' : undefined}
                  aria-sort={on ? (sort!.dir === 1 ? 'ascending' : 'descending') : undefined}>
                  {c.plain ? (
                    c.label
                  ) : (
                    <button type="button" className={on ? 'sort on' : 'sort'} onClick={() => toggle(c.key)}>
                      {c.label}
                      {on && <span aria-hidden="true">{sort!.dir === 1 ? ' ▲' : ' ▼'}</span>}
                    </button>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {shown.map(r => (
            <tr key={rowKey(r)} className={rowClass?.(r)}>
              {columns.map(c => (
                <td key={c.key} className={c.num ? 'num' : undefined}>
                  {c.render ? c.render(r) : text(c.value(r))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {shown.length === 0 && <p className="muted">Nic nie pasuje do filtra.</p>}
    </div>
  );
}
