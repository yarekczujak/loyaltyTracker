import {afterEach, beforeEach, describe, test} from 'node:test';
import assert from 'node:assert/strict';

import {cardProgress} from '../src/shared.ts';

import {TROLL, card, newCustomer, scan, stamps, testApi, type Api} from './helpers.ts';

const WELCOME = {
  title: 'Witaj w Troll Kebab!',
  body: 'Przy płaceniu zeskanuj kod przy kasie i odbierz pieczątkę. Zbierz 10, a mały lawasz jest na nas.',
};
const FULL = {
  title: 'Karta pełna!',
  body: 'Masz 10 pieczątek. Przy następnej wizycie zeskanuj kod przy kasie, a mały lawasz będzie gratis.',
};

let api: Api;
beforeEach(async () => {
  api = await testApi();
});
afterEach(() => api.close());

test('the health check answers without a token', async () => {
  const res = await api.call('GET', '/health');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, {ok: true});
});

describe('an anonymous customer', () => {
  test('gets an account and a token on the first launch - no login', async () => {
    const res = await api.call('POST', '/app/customers');
    assert.equal(res.status, 201);
    assert.ok(res.body.token.length >= 40);
    // the customer's number, read out at the till: no 0/O, 1/I/L
    assert.match(res.body.customer.id, /^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{6}$/);
    assert.ok(!Number.isNaN(Date.parse(res.body.customer.joinedAt)));
  });

  test('each customer has their own number and token', async () => {
    const a = await newCustomer(api);
    const b = await newCustomer(api);
    assert.notEqual(a.code, b.code);
    assert.notEqual(a.token, b.token);
  });

  test('the token is not stored as is - a leaked database does not give the accounts away', async () => {
    const {token} = await newCustomer(api);
    const rows = await api.db.query<{token_hash: string}>('select token_hash from customers');
    assert.notEqual(rows[0].token_hash, token);
    assert.ok(!rows[0].token_hash.includes(token));
  });

  test('without a token, or with a wrong one, the card is not shown', async () => {
    assert.equal((await api.call('GET', '/app/businesses/troll-kebab/card')).status, 401);
    const res = await api.call('GET', '/app/businesses/troll-kebab/card', {token: 'x'.repeat(43)});
    assert.equal(res.status, 401);
    assert.deepEqual(res.body, {error: 'unauthorized'});
  });
});

describe('the card', () => {
  test('of a new customer: the business, its program, no stamps and the welcome message', async () => {
    const {token, code} = await newCustomer(api);
    const c = await card(api, token);
    assert.deepEqual(c.business, TROLL.business);
    assert.deepEqual(c.program, {...TROLL.program, businessId: 'troll-kebab'});
    assert.equal(c.state.customer.id, code);
    assert.equal(c.state.customer.marketingConsent, true);
    assert.deepEqual(c.state.events, []);
    assert.equal(c.state.messages.length, 1);
    assert.equal(c.state.messages[0].title, WELCOME.title);
    assert.equal(c.state.messages[0].body, WELCOME.body);
    assert.equal(c.state.messages[0].read, false);
    assert.equal(c.state.messages[0].businessId, 'troll-kebab');
  });

  test('the welcome message comes once', async () => {
    const {token} = await newCustomer(api);
    await card(api, token);
    const c = await card(api, token);
    assert.equal(c.state.messages.length, 1);
  });

  test('of a business that does not exist: 404', async () => {
    const {token} = await newCustomer(api);
    const res = await api.call('GET', '/app/businesses/nie-ma/card', {token});
    assert.equal(res.status, 404);
    assert.deepEqual(res.body, {error: 'unknown-business'});
  });
});

describe('scanning the till code', () => {
  test('one scan, one stamp - from the till', async () => {
    const {token, code} = await newCustomer(api);
    const res = await scan(api, token);
    assert.equal(res.status, 201);
    assert.equal(res.body.outcome, 'stamp');
    const events = res.body.card.state.events;
    assert.equal(events.length, 1);
    assert.equal(events[0].type, 'stamp');
    assert.equal(events[0].source, 'till');
    assert.equal(events[0].customerId, code);
    assert.equal(events[0].programId, TROLL.program.id);
  });

  test('every scan is a stamp - no cooldown', async () => {
    const {token} = await newCustomer(api);
    await stamps(api, token, 3);
    const c = await card(api, token);
    assert.equal(cardProgress(c.program, c.state.events).filled, 3);
  });

  test('the first scan makes the customer a member: the welcome message is there', async () => {
    const {token} = await newCustomer(api);
    const res = await scan(api, token);
    assert.deepEqual(
      res.body.card.state.messages.map((m: {title: string}) => m.title),
      [WELCOME.title],
    );
  });

  test('a code that is not a till code: 400, no stamp', async () => {
    const {token} = await newCustomer(api);
    const res = await scan(api, token, 'https://example.com');
    assert.equal(res.status, 400);
    assert.deepEqual(res.body, {error: 'not-till-code'});
    assert.deepEqual((await card(api, token)).state.events, []);
  });

  test('a till code of a till or a business that does not exist: 404', async () => {
    const {token} = await newCustomer(api);
    for (const code of ['LT1:TILL:troll-kebab:lokal-9', 'LT1:TILL:inny-kebab:lokal-1']) {
      const res = await scan(api, token, code);
      assert.equal(res.status, 404);
      assert.deepEqual(res.body, {error: 'unknown-till'});
    }
  });

  test('the body must hold the code', async () => {
    const {token} = await newCustomer(api);
    const res = await api.call('POST', '/app/scans', {token, body: {}});
    assert.equal(res.status, 400);
  });

  test('the 10th stamp fills the card and brings the "full card" message', async () => {
    const {token} = await newCustomer(api);
    await stamps(api, token, 9);
    const res = await scan(api, token);
    assert.equal(res.body.outcome, 'stamp');
    const c = res.body.card;
    assert.equal(cardProgress(c.program, c.state.events).full, true);
    assert.equal(c.state.messages[0].title, FULL.title);
    assert.equal(c.state.messages[0].body, FULL.body);
  });

  test('on a full card there is no 11th stamp - the reward is offered', async () => {
    const {token} = await newCustomer(api);
    await stamps(api, token, 10);
    const res = await scan(api, token);
    assert.equal(res.status, 200);
    assert.equal(res.body.outcome, 'offer-redeem');
    assert.equal(res.body.card.state.events.length, 10);
  });

  test('scans at the same moment do not put more than 10 stamps on the card', async () => {
    const {token} = await newCustomer(api);
    await stamps(api, token, 8);
    const results = await Promise.all(Array.from({length: 5}, () => scan(api, token)));
    assert.equal(results.filter(r => r.body.outcome === 'stamp').length, 2);
    const c = await card(api, token);
    assert.equal(c.state.events.length, 10);
  });

  test('the stamps of one business are not on the card of another', async () => {
    const {createBusiness} = await import('../src/seed.ts');
    await createBusiness(api.db, {
      business: {...TROLL.business, id: 'inny-kebab', name: 'Inny Kebab'},
      program: {id: 'inny-stamps', stampsRequired: 5, rewardName: 'cola'},
      tills: [{id: 'lokal-1', label: 'Gdzieś', secret: 'INNY2'}],
      owner: {email: 'inny@example.com', name: 'Inny', password: 'tajne-haslo-2'},
    });
    const {token} = await newCustomer(api);
    await stamps(api, token, 2);
    await scan(api, token, 'LT1:TILL:inny-kebab:lokal-1:INNY2');
    assert.equal((await card(api, token)).state.events.length, 2);
    const other = await card(api, token, 'inny-kebab');
    assert.equal(other.state.events.length, 1);
    assert.equal(other.state.events[0].programId, 'inny-stamps');
  });
});

describe('taking the reward', () => {
  const redeem = (token: string, code = 'LT1:TILL:troll-kebab:lokal-1:K7QX2') =>
    api.call('POST', '/app/redeems', {token, body: {code}});

  test('on a full card: the stamps go for it, the card is empty again', async () => {
    const {token} = await newCustomer(api);
    await stamps(api, token, 10);
    const res = await redeem(token);
    assert.equal(res.status, 201);
    assert.ok(!Number.isNaN(Date.parse(res.body.redeemedAt)));
    const c = res.body.card;
    const last = c.state.events.at(-1);
    assert.equal(last.type, 'redeem');
    assert.equal(last.source, 'till');
    const progress = cardProgress(c.program, c.state.events);
    assert.equal(progress.filled, 0);
    assert.equal(progress.totalRedeems, 1);
  });

  test('on a card that is not full: 409, nothing taken', async () => {
    const {token} = await newCustomer(api);
    await stamps(api, token, 9);
    const res = await redeem(token);
    assert.equal(res.status, 409);
    assert.deepEqual(res.body, {error: 'card-not-full'});
    assert.equal((await card(api, token)).state.events.length, 9);
  });

  test('only with the till code - not from home', async () => {
    const {token} = await newCustomer(api);
    await stamps(api, token, 10);
    assert.equal((await redeem(token, 'cokolwiek')).status, 400);
    assert.equal((await redeem(token, 'LT1:TILL:troll-kebab:lokal-9')).status, 404);
  });

  test('twice at the same moment gives one reward', async () => {
    const {token} = await newCustomer(api);
    await stamps(api, token, 10);
    const results = await Promise.all([redeem(token), redeem(token)]);
    assert.deepEqual(results.map(r => r.status).sort(), [201, 409]);
  });
});

describe('messages', () => {
  test('marking one read', async () => {
    const {token} = await newCustomer(api);
    const id = (await card(api, token)).state.messages[0].id;
    const res = await api.call('POST', `/app/messages/${id}/read`, {token});
    assert.equal(res.status, 200);
    assert.equal(res.body.card.state.messages[0].read, true);
  });

  test('another customer cannot mark it', async () => {
    const a = await newCustomer(api);
    const b = await newCustomer(api);
    const id = (await card(api, a.token)).state.messages[0].id;
    const res = await api.call('POST', `/app/messages/${id}/read`, {token: b.token});
    assert.equal(res.status, 404);
    assert.deepEqual(res.body, {error: 'unknown-message'});
    assert.equal((await card(api, a.token)).state.messages[0].read, false);
  });

  test('a message id that is not an id: 404', async () => {
    const {token} = await newCustomer(api);
    const res = await api.call('POST', '/app/messages/abc/read', {token});
    assert.equal(res.status, 404);
  });
});

describe('the marketing consent', () => {
  test('is set per business', async () => {
    const {token} = await newCustomer(api);
    const res = await api.call('PUT', '/app/businesses/troll-kebab/consent', {token, body: {marketingConsent: false}});
    assert.equal(res.status, 200);
    assert.equal(res.body.card.state.customer.marketingConsent, false);
    assert.equal((await card(api, token)).state.customer.marketingConsent, false);
  });

  test('must be true or false', async () => {
    const {token} = await newCustomer(api);
    const res = await api.call('PUT', '/app/businesses/troll-kebab/consent', {token, body: {marketingConsent: 'nie'}});
    assert.equal(res.status, 400);
  });
});

describe('is the code a working till code', () => {
  test('asked before the scan: yes for the till code, no for an old one or another', async () => {
    const {token} = await newCustomer(api);
    const check = async (code: string) => (await api.call('POST', '/app/tills/check', {token, body: {code}})).body;
    assert.deepEqual(await check('LT1:TILL:troll-kebab:lokal-1:K7QX2'), {ok: true});
    assert.deepEqual(await check('LT1:TILL:troll-kebab:lokal-1:AAAAA'), {ok: false});
    assert.deepEqual(await check('LT1:TILL:troll-kebab:lokal-1'), {ok: false});
    assert.deepEqual(await check('LT1:TILL:troll-kebab:lokal-9'), {ok: false});
    assert.deepEqual(await check('cokolwiek'), {ok: false});
    // nothing is saved by asking
    assert.deepEqual((await card(api, token)).state.events, []);
  });
});
