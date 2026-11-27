import {test} from 'node:test';
import assert from 'node:assert/strict';

import {buildApp} from '../src/app.ts';
import {migrate} from '../src/migrate.ts';
import {seedTrollKebab} from '../src/seed.ts';
import {freshDb} from './helpers.ts';

test('the migrations run once - a second run changes nothing', async () => {
  const db = await freshDb();
  await migrate(db);
  const applied = await db.query<{name: string}>('select name from schema_migrations');
  assert.deepEqual(
    applied.map(r => r.name),
    ['001_init.sql', '002_admin.sql', '003_assets.sql', '004_till_removed.sql', '005_till_qr_codes.sql', '006_till_secret.sql', '007_qr_logo_place.sql', '008_business_active.sql', '009_address_lines.sql', '010_qr_logo_none.sql', '011_business_soft_delete.sql'],
  );
});

test('the seed puts Troll Kebab in: its program, its till and its owner', async () => {
  const db = await freshDb();
  await seedTrollKebab(db, {email: 'wlasciciel@trollkebab.pl', password: 'tajne-haslo-1'});
  const app = buildApp({db});

  const login = await app.inject({
    method: 'POST',
    url: '/panel/login',
    payload: {email: 'wlasciciel@trollkebab.pl', password: 'tajne-haslo-1'},
  });
  assert.equal(login.statusCode, 200);
  const token = login.json().token;
  const headers = {authorization: `Bearer ${token}`};

  const program = (await app.inject({url: '/panel/businesses/troll-kebab/program', headers})).json().program;
  assert.deepEqual(program, {
    id: 'troll-kebab-stamps',
    businessId: 'troll-kebab',
    stampsRequired: 10,
    rewardName: 'mały lawasz',
  });
  const tills = (await app.inject({url: '/panel/businesses/troll-kebab/tills', headers})).json().tills;
  // its code with a random part of 5 characters
  assert.equal(tills.length, 1);
  assert.match(tills[0].qr, /^LT1:TILL:troll-kebab:lokal-1:[A-Z2-9]{5}$/);

  const customer = (await app.inject({method: 'POST', url: '/app/customers'})).json();
  const card = (
    await app.inject({
      url: '/app/businesses/troll-kebab/card',
      headers: {authorization: `Bearer ${customer.token}`},
    })
  ).json();
  // the same as the app shows now (src/data/mock.ts)
  assert.deepEqual(card.business, {
    id: 'troll-kebab',
    name: 'Troll Kebab',
    tagline: 'Siła smaku!',
    colors: {
      background: '#1E1510',
      surface: '#2B1F18',
      text: '#EAD9AC',
      textMuted: '#A8987A',
      accent: '#D4622F',
      reward: '#6E8B3D',
    },
  });
  await app.close();
});

test('the seed runs again without harm - nothing doubled, the password stays', async () => {
  const db = await freshDb();
  await seedTrollKebab(db, {email: 'wlasciciel@trollkebab.pl', password: 'tajne-haslo-1'});
  await seedTrollKebab(db, {email: 'wlasciciel@trollkebab.pl', password: 'inne-haslo-2'});
  const counts = await db.query<{b: number; t: number; u: number}>(
    `select (select count(*)::int from businesses) as b, (select count(*)::int from tills) as t,
            (select count(*)::int from staff_users) as u`,
  );
  assert.deepEqual(counts[0], {b: 1, t: 1, u: 1});
  const app = buildApp({db});
  const login = await app.inject({
    method: 'POST',
    url: '/panel/login',
    payload: {email: 'wlasciciel@trollkebab.pl', password: 'tajne-haslo-1'},
  });
  assert.equal(login.statusCode, 200);
  await app.close();
});
