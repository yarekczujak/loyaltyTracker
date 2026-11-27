/**
 * The customer app's client (apps/mobile/src/services/loyaltyService.ts) against this API: the queue that waits
 * for the internet, the account made on the first sync, the server's word last.
 */
import {afterEach, beforeEach, describe, test} from 'node:test';
import assert from 'node:assert/strict';

import client from '../../mobile/src/services/loyaltyService.ts';
import {cardProgress} from '../src/shared.ts';
import {TILL_QR, TROLL, ownerLogin, testApi, type Api} from './helpers.ts';

const {createLoyaltyService} = client;

let api: Api;
let online: boolean;
let requests: string[];

beforeEach(async () => {
  api = await testApi();
  online = true;
  requests = [];
});
afterEach(() => api.close());

/** fetch over the API in this process; offline: the request fails as without the internet */
const fetchApi: typeof fetch = async (input, init = {}) => {
  if (!online) {
    throw new TypeError('Network request failed');
  }
  const url = new URL(String(input));
  requests.push(`${init.method ?? 'GET'} ${url.pathname}`);
  const res = await api.app.inject({
    method: (init.method ?? 'GET') as 'GET',
    url: url.pathname + url.search,
    headers: init.headers as Record<string, string>,
    ...(init.body ? {payload: String(init.body)} : {}),
  });
  return new Response(res.statusCode === 204 ? null : res.body, {status: res.statusCode});
};

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    getItem: async (k: string) => items.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      items.set(k, v);
    },
    removeItem: async (k: string) => {
      items.delete(k);
    },
  };
}

const FALLBACK = {id: 'troll-kebab-stamps', businessId: 'troll-kebab', stampsRequired: 10, rewardName: 'mały lawasz'};

const service = (storage = memoryStorage()) =>
  createLoyaltyService({
    baseUrl: 'https://api.test',
    businessId: 'troll-kebab',
    program: FALLBACK,
    storage,
    fetch: fetchApi,
  });

/** the card as the server has it, for the customer of the number */
async function serverCard(code: string) {
  const owner = await ownerLogin(api);
  return (await api.call('GET', `/panel/businesses/troll-kebab/customers/${code}`, {token: owner})).body;
}

describe('the first start', () => {
  test('before the first sync: the program the app knows, an empty card', async () => {
    const view = await service().load();
    assert.deepEqual(view.program, FALLBACK);
    assert.deepEqual(view.state.events, []);
    assert.equal(view.pending, 0);
  });

  test('the first sync makes the account: the number and the welcome message from the server', async () => {
    const view = await service().sync();
    assert.match(view.state.customer.id, /^[A-Z2-9]{6}$/);
    assert.equal(view.state.messages[0].title, 'Witaj w Troll Kebab!');
    assert.deepEqual(view.program, {...TROLL.program, businessId: 'troll-kebab'});
  });

  test('the account stays: the same number after a restart', async () => {
    const storage = memoryStorage();
    const first = await service(storage).sync();
    const again = await service(storage).sync();
    assert.equal(again.state.customer.id, first.state.customer.id);
    assert.equal(requests.filter(r => r === 'POST /app/customers').length, 1);
  });
});

describe('a scan', () => {
  test('is on the card at once and on the server after the sync', async () => {
    const s = service();
    await s.sync();
    const queued = await s.scan(TILL_QR);
    assert.equal(cardProgress(queued.program, queued.state.events).filled, 1);
    assert.equal(queued.pending, 1);
    const synced = await s.sync();
    assert.equal(synced.pending, 0);
    assert.equal(synced.state.events[0].source, 'till');
    assert.equal((await serverCard(synced.state.customer.id)).progress.filled, 1);
  });

  test('without the internet: on the card, queued - also after a restart - and sent when the internet is back', async () => {
    const storage = memoryStorage();
    const s = service(storage);
    await s.sync();
    online = false;
    await s.scan(TILL_QR);
    const offline = await s.sync();
    assert.equal(offline.pending, 1);
    assert.equal(cardProgress(offline.program, offline.state.events).filled, 1);

    const restarted = service(storage);
    assert.equal((await restarted.load()).pending, 1);
    online = true;
    const synced = await restarted.sync();
    assert.equal(synced.pending, 0);
    assert.equal((await serverCard(synced.state.customer.id)).progress.filled, 1);
  });

  test('the first start without the internet: the account and the stamps come with the internet', async () => {
    online = false;
    const s = service();
    await s.scan(TILL_QR);
    await s.scan(TILL_QR);
    assert.equal((await s.sync()).pending, 2);
    online = true;
    const synced = await s.sync();
    assert.equal((await serverCard(synced.state.customer.id)).progress.filled, 2);
  });

  test('in the order taken: 10 stamps and the reward, all offline', async () => {
    const s = service();
    await s.sync();
    online = false;
    for (let i = 0; i < 10; i++) {
      await s.scan(TILL_QR);
    }
    const queued = await s.redeem(TILL_QR);
    const progress = cardProgress(queued.program, queued.state.events);
    assert.equal(progress.totalRedeems, 1);
    assert.equal(progress.filled, 0);
    online = true;
    const synced = await s.sync();
    const server = await serverCard(synced.state.customer.id);
    assert.equal(server.progress.totalStamps, 10);
    assert.equal(server.progress.totalRedeems, 1);
  });

  test('refused by the server (a till that does not exist): the server is right, the stamp goes', async () => {
    const s = service();
    await s.sync();
    await s.scan('LT1:TILL:troll-kebab:lokal-9');
    const synced = await s.sync();
    assert.equal(synced.pending, 0);
    assert.deepEqual(synced.state.events, []);
  });

  test('refused because the customer is blocked: the card says blocked, the stamp goes', async () => {
    const s = service();
    const first = await s.sync();
    const owner = await ownerLogin(api);
    await api.call('POST', `/panel/businesses/troll-kebab/customers/${first.state.customer.id}/block`, {token: owner});
    await s.scan(TILL_QR);
    const synced = await s.sync();
    assert.equal(synced.state.customer.blocked, true);
    assert.deepEqual(synced.state.events, []);
    assert.equal(synced.pending, 0);
  });

  test('two syncs at once send each scan once', async () => {
    const s = service();
    await s.sync();
    await s.scan(TILL_QR);
    await Promise.all([s.sync(), s.sync()]);
    assert.equal(requests.filter(r => r === 'POST /app/scans').length, 1);
  });
});

describe('is the code a working till code', () => {
  test('asked at once: yes, no - without the internet: not known (null)', async () => {
    const s = service();
    await s.sync();
    assert.equal(await s.checkCode(TILL_QR), true);
    assert.equal(await s.checkCode('LT1:TILL:troll-kebab:lokal-1'), false);
    online = false;
    assert.equal(await s.checkCode(TILL_QR), null);
  });
});

describe('the rest goes through the queue too', () => {
  test('a message read, the marketing consent', async () => {
    const s = service();
    const first = await s.sync();
    await s.markRead(first.state.messages[0].id);
    const queued = await s.setMarketingConsent(false);
    assert.equal(queued.state.messages[0].read, true);
    assert.equal(queued.state.customer.marketingConsent, false);
    const synced = await s.sync();
    assert.equal(synced.state.messages[0].read, true);
    assert.equal(synced.state.customer.marketingConsent, false);
    assert.equal(synced.pending, 0);
  });

  test('the promotions of the business come with the card', async () => {
    const owner = await ownerLogin(api);
    const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
    await api.call('POST', '/panel/businesses/troll-kebab/promotions', {
      token: owner,
      body: {title: 'Trollowy wtorek', body: 'XXL', validFrom: day(-1), validTo: day(5)},
    });
    const view = await service().sync();
    assert.deepEqual(
      view.promotions.map(p => p.title),
      ['Trollowy wtorek'],
    );
  });
});

describe('a new account', () => {
  test('reset: a new number on the next sync', async () => {
    const s = service();
    const first = await s.sync();
    await s.reset();
    const second = await s.sync();
    assert.notEqual(second.state.customer.id, first.state.customer.id);
  });

  test('the server does not know the token (its database is new): a new account, the queue kept', async () => {
    const s = service();
    await s.sync();
    await api.db.exec('delete from customers');
    await s.scan(TILL_QR);
    const synced = await s.sync();
    assert.equal(synced.pending, 0);
    assert.equal((await serverCard(synced.state.customer.id)).progress.filled, 1);
  });
});
