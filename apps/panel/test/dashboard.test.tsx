import {screen, within} from '@testing-library/react';
import {expect, inject, test} from 'vitest';

import {ADMIN, OWNER, customerWithStamps, login} from './util.tsx';

const TROLL = '/firmy/troll-kebab';

async function daysAgo(code: string, days: number) {
  await fetch(`${inject('apiUrl')}/__test/days-ago`, {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify({code, days}),
  });
}

const rowsOf = (heading: string) => {
  const card = screen.getByRole('heading', {name: heading}).closest('section')!;
  return within(card)
    .getAllByRole('row')
    .slice(1)
    .map(r => r.textContent);
};

test('the dashboard tab: the most active kebab eaters, the most stamps first', async () => {
  const a = await customerWithStamps(2);
  const b = await customerWithStamps(7);
  const user = await login(ADMIN, TROLL);
  await user.click(await screen.findByRole('link', {name: 'Dashboard'}));
  await screen.findByRole('heading', {name: 'Najbardziej aktywni pożeracze kebabów'});
  const rows = rowsOf('Najbardziej aktywni pożeracze kebabów');
  expect(rows[0]).toContain(b.code);
  expect(rows[0]).toContain('7');
  expect(rows[1]).toContain(a.code);
});

test('the longest away: the days since the last feast, the longest first', async () => {
  const a = await customerWithStamps(1);
  await daysAgo(a.code, 12);
  const b = await customerWithStamps(1);
  await daysAgo(b.code, 1);
  const c = await customerWithStamps(1);
  await login(ADMIN, `${TROLL}/dashboard`);
  await screen.findByRole('heading', {name: 'Najdłużej nieobecni'});
  const rows = rowsOf('Najdłużej nieobecni');
  expect(rows[0]).toContain(a.code);
  expect(rows[0]).toContain('12 dni');
  expect(rows[1]).toContain('1 dzień');
  expect(rows[2]).toContain(c.code);
  expect(rows[2]).toContain('dziś');
});

test('no filter in the dashboard - the sorting stays', async () => {
  await customerWithStamps(2);
  await login(ADMIN, `${TROLL}/dashboard`);
  await screen.findByRole('heading', {name: 'Najbardziej aktywni pożeracze kebabów'});
  await screen.findAllByRole('button', {name: 'Klient'});
  expect(screen.queryByLabelText('Filtruj')).toBeNull();
});

test('a number leads to the customer', async () => {
  const a = await customerWithStamps(3);
  const user = await login(ADMIN, `${TROLL}/dashboard`);
  await screen.findByRole('heading', {name: 'Najbardziej aktywni pożeracze kebabów'});
  await user.click(screen.getAllByRole('link', {name: a.code})[0]);
  expect(await screen.findByRole('heading', {name: `Klient ${a.code}`})).toBeInTheDocument();
});

test('the owner has it too; no visits yet: a word, not an empty table', async () => {
  await login(OWNER, `${TROLL}/dashboard`);
  expect(await screen.findAllByText('Nikt jeszcze nie zebrał pieczątki.')).toHaveLength(2);
});
