import {render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {expect, test} from 'vitest';

import {DataTable} from '../src/table.tsx';

type Row = {code: string; stamps: number; when: string};

const ROWS: Row[] = [
  {code: 'BBB222', stamps: 7, when: '2026-11-20T10:00:00Z'},
  {code: 'AAA111', stamps: 12, when: '2026-11-25T10:00:00Z'},
  {code: 'CCC333', stamps: 3, when: '2026-11-01T10:00:00Z'},
];

function table() {
  const user = userEvent.setup();
  render(
    <DataTable
      rows={ROWS}
      rowKey={r => r.code}
      columns={[
        {key: 'code', label: 'Klient', value: r => r.code},
        {key: 'stamps', label: 'Pieczątki', value: r => r.stamps, num: true},
        {key: 'when', label: 'Kiedy', value: r => new Date(r.when), render: r => r.when.slice(0, 10)},
      ]}
    />,
  );
  return user;
}

const codes = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map(r => within(r).getAllByRole('cell')[0].textContent);

test('as given, until a column is clicked', () => {
  table();
  expect(codes()).toEqual(['BBB222', 'AAA111', 'CCC333']);
});

test('a header click sorts by it, a second one the other way; the header says so', async () => {
  const user = table();
  await user.click(screen.getByRole('button', {name: 'Pieczątki'}));
  expect(codes()).toEqual(['CCC333', 'BBB222', 'AAA111']);
  expect(screen.getByRole('columnheader', {name: /Pieczątki/})).toHaveAttribute('aria-sort', 'ascending');
  await user.click(screen.getByRole('button', {name: /Pieczątki/}));
  expect(codes()).toEqual(['AAA111', 'BBB222', 'CCC333']);
  expect(screen.getByRole('columnheader', {name: /Pieczątki/})).toHaveAttribute('aria-sort', 'descending');
});

test('numbers as numbers, dates as dates, texts as texts', async () => {
  const user = table();
  await user.click(screen.getByRole('button', {name: 'Kiedy'}));
  expect(codes()).toEqual(['CCC333', 'BBB222', 'AAA111']);
  await user.click(screen.getByRole('button', {name: 'Klient'}));
  expect(codes()).toEqual(['AAA111', 'BBB222', 'CCC333']);
});

test('the filter keeps the rows with the text in any column, in any case', async () => {
  const user = table();
  await user.type(screen.getByLabelText('Filtruj'), 'bbb');
  expect(codes()).toEqual(['BBB222']);
  await user.clear(screen.getByLabelText('Filtruj'));
  await user.type(screen.getByLabelText('Filtruj'), '2026-11-01');
  expect(codes()).toEqual(['CCC333']);
});

test('nothing matches: a word, not an empty table', async () => {
  const user = table();
  await user.type(screen.getByLabelText('Filtruj'), 'zzz');
  expect(screen.getByText('Nic nie pasuje do filtra.')).toBeInTheDocument();
});
