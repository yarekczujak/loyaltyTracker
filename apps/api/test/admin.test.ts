import {readFileSync} from 'node:fs';
import {afterEach, beforeEach, describe, test} from 'node:test';
import assert from 'node:assert/strict';

import {createAdmin} from '../src/seed.ts';
import {TILL_QR, TROLL, card, newCustomer, ownerLogin, scan, stamps, testApi, type Api} from './helpers.ts';

const ADMIN = {email: 'admin@loyalty.pl', name: 'Admin', password: 'haslo-admina-1'};

let api: Api;
let admin: string;
beforeEach(async () => {
  api = await testApi();
  await createAdmin(api.db, ADMIN);
  admin = (await api.call('POST', '/panel/login', {body: {email: ADMIN.email, password: ADMIN.password}})).body.token;
});
afterEach(() => api.close());

const A = '/panel/admin/businesses';

const COMPANY = {
  legalName: 'Kebab Bis Sp. z o.o.',
  taxId: '5260250995',
  // the address in two lines, as on an envelope: the street and number; the postal code and the city
  street: 'ul. Długa 1/2',
  postalCode: '00-001',
  city: 'Warszawa',
  contactName: 'Jan Kowalski',
  contactEmail: 'jan@kebabbis.pl',
  contactPhone: '+48 600 100 200',
  notes: 'abonament od grudnia',
};

const newContractor = (over: Record<string, unknown> = {}) => ({
  id: 'kebab-bis',
  name: 'Kebab Bis',
  tagline: 'Zawsze świeży',
  company: COMPANY,
  program: {stampsRequired: 8, rewardName: 'cola'},
  till: {id: 'lokal-1', label: 'Warszawa, Długa 1'},
  owner: {email: 'szef@kebabbis.pl', name: 'Szef', password: 'haslo-szefa-1'},
  ...over,
});

describe('the admin', () => {
  test('logs in and sees every business, as the admin', async () => {
    const me = await api.call('GET', '/panel/me', {token: admin});
    assert.equal(me.body.user.isAdmin, true);
    assert.deepEqual(me.body.businesses, [{id: 'troll-kebab', name: 'Troll Kebab', role: 'admin'}]);
  });

  test('the owner of a business is not an admin', async () => {
    const owner = await ownerLogin(api);
    assert.equal((await api.call('GET', '/panel/me', {token: owner})).body.user.isAdmin, false);
    const res = await api.call('GET', A, {token: owner});
    assert.equal(res.status, 403);
    assert.deepEqual(res.body, {error: 'forbidden'});
  });

  test('does in each business what its owner does', async () => {
    const B = '/panel/businesses/troll-kebab';
    const program = await api.call('PUT', `${B}/program`, {token: admin, body: {stampsRequired: 9, rewardName: 'frytki'}});
    assert.equal(program.status, 200);
    const staff = await api.call('POST', `${B}/staff`, {
      token: admin,
      body: {email: 'kasjer@trollkebab.pl', name: 'Kasjer', password: 'haslo-kasjera', role: 'staff'},
    });
    assert.equal(staff.status, 201);
    const c = await newCustomer(api);
    await scan(api, c.token);
    assert.equal((await api.call('POST', `${B}/customers/${c.code}/block`, {token: admin})).status, 200);
  });

  test('is made again without harm: the password stays', async () => {
    await createAdmin(api.db, {...ADMIN, password: 'inne-haslo-2'});
    const login = await api.call('POST', '/panel/login', {body: {email: ADMIN.email, password: ADMIN.password}});
    assert.equal(login.status, 200);
  });

  test('can be an owner made admin - the account stays one', async () => {
    await createAdmin(api.db, {...TROLL.owner});
    const owner = await ownerLogin(api);
    const me = (await api.call('GET', '/panel/me', {token: owner})).body;
    assert.equal(me.user.isAdmin, true);
  });
});

describe('the contractors', () => {
  test('the list: each with the company data, the owners and the numbers', async () => {
    const c = await newCustomer(api);
    await scan(api, c.token);
    const res = await api.call('GET', A, {token: admin});
    assert.equal(res.status, 200);
    assert.equal(res.body.businesses.length, 1);
    const troll = res.body.businesses[0];
    assert.equal(troll.id, 'troll-kebab');
    assert.equal(troll.name, 'Troll Kebab');
    assert.deepEqual(troll.program, {...TROLL.program, businessId: 'troll-kebab'});
    assert.deepEqual(troll.owners, [{email: TROLL.owner.email, name: TROLL.owner.name}]);
    assert.deepEqual(troll.stats, {customers: 1, stamps: 1, voided: 0, redeems: 0});
    assert.deepEqual(troll.company, {
      legalName: '',
      taxId: '',
      street: '',
      postalCode: '',
      city: '',
      contactName: '',
      contactEmail: '',
      contactPhone: '',
      notes: '',
    });
  });

  test('a new one: the business, its program, its till and its owner at once', async () => {
    const res = await api.call('POST', A, {token: admin, body: newContractor()});
    assert.equal(res.status, 201);
    assert.equal(res.body.business.id, 'kebab-bis');
    assert.deepEqual(res.body.business.company, COMPANY);

    // the customers scan its till
    const c = await newCustomer(api);
    const [till] = (await api.call('GET', '/panel/businesses/kebab-bis/tills', {token: admin})).body.tills;
    assert.match(till.qr, /^LT1:TILL:kebab-bis:lokal-1:[A-Z2-9]{5}$/);
    assert.equal((await scan(api, c.token, till.qr)).status, 201);
    const mine = await card(api, c.token, 'kebab-bis');
    assert.equal(mine.business.name, 'Kebab Bis');
    assert.equal(mine.program.rewardName, 'cola');
    assert.equal(mine.program.stampsRequired, 8);
    // with colours by default
    assert.equal(typeof mine.business.colors.accent, 'string');

    // its owner logs in to their business only
    const login = await api.call('POST', '/panel/login', {body: {email: 'szef@kebabbis.pl', password: 'haslo-szefa-1'}});
    assert.deepEqual(login.body.businesses, [{id: 'kebab-bis', name: 'Kebab Bis', role: 'owner'}]);
  });

  test('without a program: 10 stamps', async () => {
    const {program: _, ...body} = newContractor();
    const res = await api.call('POST', A, {token: admin, body});
    assert.equal(res.status, 201);
    assert.equal(res.body.business.program.stampsRequired, 10);
  });

  test('without an owner - one can be added later', async () => {
    const {owner: _, ...body} = newContractor();
    const res = await api.call('POST', A, {token: admin, body});
    assert.equal(res.status, 201);
    assert.deepEqual(res.body.business.owners, []);
  });

  test('the id is taken: 409, nothing made', async () => {
    const res = await api.call('POST', A, {token: admin, body: newContractor({id: 'troll-kebab'})});
    assert.equal(res.status, 409);
    assert.deepEqual(res.body, {error: 'business-exists'});
  });

  test("the owner's e-mail is taken: 409, nothing made", async () => {
    const res = await api.call('POST', A, {
      token: admin,
      body: newContractor({owner: {email: TROLL.owner.email, name: 'X', password: 'haslo-1234'}}),
    });
    assert.equal(res.status, 409);
    assert.deepEqual(res.body, {error: 'email-taken'});
    assert.equal((await api.call('GET', `${A}/kebab-bis`, {token: admin})).status, 404);
  });

  test('the id fits in the till code; the NIP has the right check digit', async () => {
    assert.equal((await api.call('POST', A, {token: admin, body: newContractor({id: 'Kebab Bis'})})).status, 400);
    const res = await api.call('POST', A, {
      token: admin,
      body: newContractor({company: {...COMPANY, taxId: '1234567890'}}),
    });
    assert.equal(res.status, 400);
    assert.deepEqual(res.body, {error: 'invalid-tax-id'});
    // written with dashes or spaces it is the same NIP
    const dashed = await api.call('POST', A, {
      token: admin,
      body: newContractor({company: {...COMPANY, taxId: '526-025-09-95'}}),
    });
    assert.equal(dashed.status, 201);
    assert.equal(dashed.body.business.company.taxId, '5260250995');
  });

  test('one of them', async () => {
    await api.call('POST', A, {token: admin, body: newContractor()});
    const res = await api.call('GET', `${A}/kebab-bis`, {token: admin});
    assert.equal(res.status, 200);
    assert.equal(res.body.business.name, 'Kebab Bis');
    assert.deepEqual(res.body.business.owners, [{email: 'szef@kebabbis.pl', name: 'Szef'}]);
    assert.equal((await api.call('GET', `${A}/nie-ma`, {token: admin})).status, 404);
  });

  test('changed: the name, the tagline, the colours, the company data - the app shows it', async () => {
    const colors = {...TROLL.business.colors, accent: '#FF0000'};
    const res = await api.call('PUT', `${A}/troll-kebab`, {
      token: admin,
      body: {name: 'Troll Kebab Dębe', tagline: 'Nowy slogan', colors, company: COMPANY},
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.business.name, 'Troll Kebab Dębe');
    assert.deepEqual(res.body.business.company, COMPANY);
    const c = await newCustomer(api);
    const mine = await card(api, c.token);
    assert.equal(mine.business.name, 'Troll Kebab Dębe');
    assert.equal(mine.business.tagline, 'Nowy slogan');
    assert.equal(mine.business.colors.accent, '#FF0000');
    assert.equal((await api.call('PUT', `${A}/nie-ma`, {token: admin, body: {name: 'x'}})).status, 404);
  });

  test('a colour is a #RRGGBB', async () => {
    const res = await api.call('PUT', `${A}/troll-kebab`, {
      token: admin,
      body: {colors: {...TROLL.business.colors, accent: 'red'}},
    });
    assert.equal(res.status, 400);
  });
});

describe('the status of a contractor', () => {
  const setActive = (active: boolean) => api.call('PUT', `${A}/troll-kebab`, {token: admin, body: {active}});

  test('active by default; the admin sets it inactive and back', async () => {
    assert.equal((await api.call('GET', `${A}/troll-kebab`, {token: admin})).body.business.active, true);
    assert.equal((await setActive(false)).body.business.active, false);
    assert.equal((await api.call('GET', A, {token: admin})).body.businesses[0].active, false);
    assert.equal((await setActive(true)).body.business.active, true);
  });

  test('inactive: its codes give no stamp, no reward - and are not working codes', async () => {
    const c = await newCustomer(api);
    await stamps(api, c.token, 10);
    await setActive(false);
    const res = await scan(api, c.token);
    assert.equal(res.status, 403);
    assert.deepEqual(res.body, {error: 'business-inactive'});
    const redeem = await api.call('POST', '/app/redeems', {token: c.token, body: {code: TILL_QR}});
    assert.equal(redeem.status, 403);
    const check = await api.call('POST', '/app/tills/check', {token: c.token, body: {code: TILL_QR}});
    assert.deepEqual(check.body, {ok: false});
    await setActive(true);
    assert.equal((await api.call('POST', '/app/redeems', {token: c.token, body: {code: TILL_QR}})).status, 201);
  });

  test('inactive: its owner has no access to the panel - nor its staff; the admin has', async () => {
    const owner = await ownerLogin(api);
    await setActive(false);
    assert.equal((await api.call('GET', '/panel/businesses/troll-kebab/customers', {token: owner})).status, 403);
    const login = await api.call('POST', '/panel/login', {body: {email: TROLL.owner.email, password: TROLL.owner.password}});
    assert.equal(login.status, 403);
    assert.deepEqual(login.body, {error: 'no-access'});
    assert.equal((await api.call('GET', '/panel/businesses/troll-kebab/customers', {token: admin})).status, 200);
    await setActive(true);
    assert.equal(
      (await api.call('POST', '/panel/login', {body: {email: TROLL.owner.email, password: TROLL.owner.password}})).status,
      200,
    );
  });
});

describe('removing a contractor', () => {
  test('gone with all it had: off the list, its codes give nothing, its owner has no panel', async () => {
    const c = await newCustomer(api);
    await stamps(api, c.token, 3);
    const res = await api.call('DELETE', `${A}/troll-kebab`, {token: admin});
    assert.equal(res.status, 204);
    assert.deepEqual((await api.call('GET', A, {token: admin})).body.businesses, []);
    assert.equal((await scan(api, c.token)).status, 404);
    const login = await api.call('POST', '/panel/login', {body: {email: TROLL.owner.email, password: TROLL.owner.password}});
    assert.equal(login.status, 403);
  });

  test('soft: in the database still, is_deleted set to Y - its data kept', async () => {
    const c = await newCustomer(api);
    await stamps(api, c.token, 3);
    await api.call('DELETE', `${A}/troll-kebab`, {token: admin});
    const [row] = await api.db.query<{is_deleted: string}>("select is_deleted from businesses where id = 'troll-kebab'");
    assert.equal(row.is_deleted, 'Y');
    const [kept] = await api.db.query<{n: number}>("select count(*)::int as n from stamp_events where type = 'stamp'");
    assert.equal(kept.n, 3);
    // for the app it is gone
    assert.equal((await api.call('GET', '/app/businesses/troll-kebab/card', {token: c.token})).status, 404);
    // a second time: not there any more
    assert.equal((await api.call('DELETE', `${A}/troll-kebab`, {token: admin})).status, 404);
  });

  test('the removed ones listed; one brought back - with all its data', async () => {
    const c = await newCustomer(api);
    await stamps(api, c.token, 3);
    await api.call('DELETE', `${A}/troll-kebab`, {token: admin});
    const removed = await api.call('GET', `${A}/deleted`, {token: admin});
    assert.equal(removed.status, 200);
    assert.deepEqual(
      removed.body.businesses.map((b: {id: string; name: string}) => [b.id, b.name]),
      [['troll-kebab', 'Troll Kebab']],
    );
    const back = await api.call('POST', `${A}/troll-kebab/undelete`, {token: admin});
    assert.equal(back.status, 200);
    assert.equal(back.body.business.stats.stamps, 3);
    assert.deepEqual((await api.call('GET', `${A}/deleted`, {token: admin})).body.businesses, []);
    assert.equal((await api.call('GET', A, {token: admin})).body.businesses.length, 1);
    assert.equal((await scan(api, c.token)).status, 201);
    // not removed: nothing to bring back
    assert.equal((await api.call('POST', `${A}/troll-kebab/undelete`, {token: admin})).status, 404);
  });

  test('the removed ones come with their logo', async () => {
    const png = readFileSync(new URL('../../mobile/assets/brand/troll.png', import.meta.url));
    await api.app.inject({
      method: 'PUT',
      url: '/panel/businesses/troll-kebab/assets/logo',
      headers: {authorization: `Bearer ${admin}`, 'content-type': 'image/png'},
      payload: png,
    });
    await api.call('DELETE', `${A}/troll-kebab`, {token: admin});
    const [removed] = (await api.call('GET', `${A}/deleted`, {token: admin})).body.businesses;
    assert.match(removed.assets.logo, /^\/app\/businesses\/troll-kebab\/assets\/logo\?v=/);
    // the same as in the list of contractors: the owners, the numbers, the company data
    assert.deepEqual(removed.owners, [{email: TROLL.owner.email, name: TROLL.owner.name}]);
    assert.deepEqual(removed.stats, {customers: 0, stamps: 0, voided: 0, redeems: 0});
    assert.equal(typeof removed.company.taxId, 'string');
  });

  test('one that is not there: 404; not the admin: 403', async () => {
    assert.equal((await api.call('DELETE', `${A}/nie-ma`, {token: admin})).status, 404);
    const owner = await ownerLogin(api);
    assert.equal((await api.call('DELETE', `${A}/troll-kebab`, {token: owner})).status, 403);
  });
});
