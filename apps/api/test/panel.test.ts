import {afterEach, beforeEach, describe, test} from 'node:test';
import assert from 'node:assert/strict';

import {cardProgress} from '../src/shared.ts';

import {TROLL, card, newCustomer, ownerLogin, scan, stamps, testApi, type Api} from './helpers.ts';

let api: Api;
let owner: string;
beforeEach(async () => {
  api = await testApi();
  owner = await ownerLogin(api);
});
afterEach(() => api.close());

const B = '/panel/businesses/troll-kebab';

async function addStaff(email = 'kasjer@trollkebab.pl', role = 'staff') {
  const res = await api.call('POST', `${B}/staff`, {
    token: owner,
    body: {email, name: 'Kasjer', password: 'haslo-kasjera', role},
  });
  return res;
}

async function staffLogin(email = 'kasjer@trollkebab.pl') {
  await addStaff(email);
  return (await api.call('POST', '/panel/login', {body: {email, password: 'haslo-kasjera'}})).body.token as string;
}

describe('logging in', () => {
  test('with the e-mail and the password: a session and the businesses with the role', async () => {
    const res = await api.call('POST', '/panel/login', {body: {email: TROLL.owner.email, password: TROLL.owner.password}});
    assert.equal(res.status, 200);
    assert.ok(res.body.token.length >= 40);
    assert.equal(res.body.user.email, TROLL.owner.email);
    assert.equal(res.body.user.name, TROLL.owner.name);
    assert.deepEqual(res.body.businesses, [{id: 'troll-kebab', name: 'Troll Kebab', role: 'owner'}]);
  });

  test('the e-mail in any case', async () => {
    const res = await api.call('POST', '/panel/login', {
      body: {email: TROLL.owner.email.toUpperCase(), password: TROLL.owner.password},
    });
    assert.equal(res.status, 200);
  });

  test('a wrong password and an unknown e-mail look the same', async () => {
    const wrong = await api.call('POST', '/panel/login', {body: {email: TROLL.owner.email, password: 'zle-haslo'}});
    const unknown = await api.call('POST', '/panel/login', {body: {email: 'nikt@example.com', password: 'zle-haslo'}});
    assert.equal(wrong.status, 401);
    assert.deepEqual(wrong.body, {error: 'bad-credentials'});
    assert.equal(unknown.status, 401);
    assert.deepEqual(unknown.body, {error: 'bad-credentials'});
  });

  test('the password is not stored as is', async () => {
    const rows = await api.db.query<{password_hash: string}>('select password_hash from staff_users');
    assert.ok(!rows[0].password_hash.includes(TROLL.owner.password));
  });

  test('/me tells who is logged in; logging out ends the session', async () => {
    const me = await api.call('GET', '/panel/me', {token: owner});
    assert.equal(me.status, 200);
    assert.equal(me.body.user.email, TROLL.owner.email);
    assert.equal((await api.call('POST', '/panel/logout', {token: owner})).status, 204);
    assert.equal((await api.call('GET', '/panel/me', {token: owner})).status, 401);
  });

  test('a customer token does not open the panel', async () => {
    const {token} = await newCustomer(api);
    assert.equal((await api.call('GET', '/panel/me', {token})).status, 401);
  });
});

describe('a business of someone else', () => {
  test('is closed: 403', async () => {
    const {createBusiness} = await import('../src/seed.ts');
    await createBusiness(api.db, {
      business: {...TROLL.business, id: 'inny-kebab', name: 'Inny Kebab'},
      program: {id: 'inny-stamps', stampsRequired: 5, rewardName: 'cola'},
      tills: [{id: 'lokal-1', label: 'Gdzieś'}],
      owner: {email: 'inny@example.com', name: 'Inny', password: 'tajne-haslo-2'},
    });
    const res = await api.call('GET', '/panel/businesses/inny-kebab/customers', {token: owner});
    assert.equal(res.status, 403);
    assert.deepEqual(res.body, {error: 'forbidden'});
  });
});

describe('customers', () => {
  test('the list: each customer with their number and the state of the card', async () => {
    const a = await newCustomer(api);
    await stamps(api, a.token, 3);
    const b = await newCustomer(api);
    await card(api, b.token);
    // a customer of the app who never opened this business is not its customer
    await newCustomer(api);
    const res = await api.call('GET', `${B}/customers`, {token: owner});
    assert.equal(res.status, 200);
    assert.equal(res.body.customers.length, 2);
    const ca = res.body.customers.find((c: {code: string}) => c.code === a.code);
    assert.equal(ca.progress.filled, 3);
    assert.equal(ca.marketingConsent, true);
    assert.equal(ca.blocked, false);
    assert.ok(!Number.isNaN(Date.parse(ca.joinedAt)));
  });

  test('found by the number as read out, e.g. "k7q-4m2"', async () => {
    const a = await newCustomer(api);
    await card(api, a.token);
    const b = await newCustomer(api);
    await card(api, b.token);
    const typed = `${a.code.slice(0, 3)}-${a.code.slice(3)}`.toLowerCase();
    const res = await api.call('GET', `${B}/customers?code=${typed}`, {token: owner});
    assert.deepEqual(
      res.body.customers.map((c: {code: string}) => c.code),
      [a.code],
    );
  });

  test('one customer: their history, newest first', async () => {
    const {token, code} = await newCustomer(api);
    await stamps(api, token, 2);
    const res = await api.call('GET', `${B}/customers/${code}`, {token: owner});
    assert.equal(res.status, 200);
    assert.equal(res.body.customer.code, code);
    assert.equal(res.body.progress.filled, 2);
    assert.equal(res.body.events.length, 2);
    assert.equal(res.body.events[0].type, 'stamp');
    assert.equal(res.body.events[0].tillId, 'lokal-1');
  });

  test('a customer who is not of this business: 404', async () => {
    const {code} = await newCustomer(api);
    const res = await api.call('GET', `${B}/customers/${code}`, {token: owner});
    assert.equal(res.status, 404);
    assert.deepEqual(res.body, {error: 'unknown-customer'});
  });
});

describe('voiding a stamp', () => {
  async function customerWithStamps(n: number) {
    const c = await newCustomer(api);
    await stamps(api, c.token, n);
    const history = (await api.call('GET', `${B}/customers/${c.code}`, {token: owner})).body;
    return {...c, events: history.events as {id: string; type: string}[]};
  }

  test('takes the stamp off the card, the ledger keeps both', async () => {
    const c = await customerWithStamps(3);
    const res = await api.call('POST', `${B}/events/${c.events[0].id}/void`, {token: owner});
    assert.equal(res.status, 201);
    assert.equal(res.body.event.type, 'void');
    assert.equal(res.body.event.source, 'panel');
    const mine = await card(api, c.token);
    assert.equal(cardProgress(mine.program, mine.state.events).filled, 2);
    assert.equal(mine.state.events.length, 4);
  });

  test('the staff can do it too, and it says who did', async () => {
    const staff = await staffLogin();
    const c = await customerWithStamps(1);
    const res = await api.call('POST', `${B}/events/${c.events[0].id}/void`, {token: staff});
    assert.equal(res.status, 201);
    assert.equal(res.body.event.staffEmail, 'kasjer@trollkebab.pl');
  });

  test('once only', async () => {
    const c = await customerWithStamps(1);
    await api.call('POST', `${B}/events/${c.events[0].id}/void`, {token: owner});
    const res = await api.call('POST', `${B}/events/${c.events[0].id}/void`, {token: owner});
    assert.equal(res.status, 409);
    assert.deepEqual(res.body, {error: 'already-voided'});
  });

  test('a reward cannot be voided', async () => {
    const c = await newCustomer(api);
    await stamps(api, c.token, 10);
    await api.call('POST', '/app/redeems', {token: c.token, body: {code: 'LT1:TILL:troll-kebab:lokal-1:K7QX2'}});
    const history = (await api.call('GET', `${B}/customers/${c.code}`, {token: owner})).body;
    const res = await api.call('POST', `${B}/events/${history.events[0].id}/void`, {token: owner});
    assert.equal(res.status, 409);
    assert.deepEqual(res.body, {error: 'not-a-stamp'});
  });

  test('an event that does not exist: 404', async () => {
    const res = await api.call('POST', `${B}/events/00000000-0000-0000-0000-000000000000/void`, {token: owner});
    assert.equal(res.status, 404);
    assert.deepEqual(res.body, {error: 'unknown-event'});
  });
});

describe('blocking a customer', () => {
  test('a blocked customer gets no stamps; unblocked - again', async () => {
    const c = await newCustomer(api);
    await stamps(api, c.token, 1);
    assert.equal((await api.call('POST', `${B}/customers/${c.code}/block`, {token: owner})).status, 200);
    const blocked = await scan(api, c.token);
    assert.equal(blocked.status, 403);
    assert.deepEqual(blocked.body, {error: 'blocked'});
    const list = await api.call('GET', `${B}/customers`, {token: owner});
    assert.equal(list.body.customers[0].blocked, true);
    assert.equal((await api.call('DELETE', `${B}/customers/${c.code}/block`, {token: owner})).status, 200);
    assert.equal((await scan(api, c.token)).status, 201);
  });

  test("the customer's card says it - the app shows it; unblocked, it says so again", async () => {
    const c = await newCustomer(api);
    assert.equal((await card(api, c.token)).state.customer.blocked, false);
    await api.call('POST', `${B}/customers/${c.code}/block`, {token: owner});
    assert.equal((await card(api, c.token)).state.customer.blocked, true);
    await api.call('DELETE', `${B}/customers/${c.code}/block`, {token: owner});
    assert.equal((await card(api, c.token)).state.customer.blocked, false);
  });

  test('a blocked customer cannot take the reward', async () => {
    const c = await newCustomer(api);
    await stamps(api, c.token, 10);
    await api.call('POST', `${B}/customers/${c.code}/block`, {token: owner});
    const res = await api.call('POST', '/app/redeems', {token: c.token, body: {code: 'LT1:TILL:troll-kebab:lokal-1:K7QX2'}});
    assert.equal(res.status, 403);
  });

  test('is for the owner only', async () => {
    const staff = await staffLogin();
    const c = await newCustomer(api);
    await card(api, c.token);
    assert.equal((await api.call('POST', `${B}/customers/${c.code}/block`, {token: staff})).status, 403);
  });
});

describe('the program', () => {
  test('the owner changes the reward and the number of stamps; the customers see it', async () => {
    const res = await api.call('PUT', `${B}/program`, {token: owner, body: {stampsRequired: 8, rewardName: 'duży kebab'}});
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.program, {
      id: TROLL.program.id,
      businessId: 'troll-kebab',
      stampsRequired: 8,
      rewardName: 'duży kebab',
    });
    const c = await newCustomer(api);
    assert.equal((await card(api, c.token)).program.rewardName, 'duży kebab');
    assert.deepEqual((await api.call('GET', `${B}/program`, {token: owner})).body.program, res.body.program);
  });

  test('the staff sees it, but cannot change it', async () => {
    const staff = await staffLogin();
    assert.equal((await api.call('GET', `${B}/program`, {token: staff})).status, 200);
    const res = await api.call('PUT', `${B}/program`, {token: staff, body: {stampsRequired: 8, rewardName: 'x'}});
    assert.equal(res.status, 403);
  });

  test('1..100 stamps and a name', async () => {
    for (const body of [
      {stampsRequired: 0, rewardName: 'x'},
      {stampsRequired: 101, rewardName: 'x'},
      {stampsRequired: 10, rewardName: ''},
    ]) {
      assert.equal((await api.call('PUT', `${B}/program`, {token: owner, body})).status, 400);
    }
  });
});

describe('tills', () => {
  test('the list with the QR code to print', async () => {
    const res = await api.call('GET', `${B}/tills`, {token: owner});
    assert.deepEqual(res.body.tills, [
      {id: 'lokal-1', label: 'Dębe Wielkie, ul. Skrzyneckiego 2', qr: 'LT1:TILL:troll-kebab:lokal-1:K7QX2'},
    ]);
  });

  test('a new till: its code with a random part of 5 characters - it gives stamps, without it nothing', async () => {
    const res = await api.call('POST', `${B}/tills`, {token: owner, body: {id: 'lokal-2', label: 'Warszawa'}});
    assert.equal(res.status, 201);
    assert.match(res.body.till.qr, /^LT1:TILL:troll-kebab:lokal-2:[A-Z2-9]{5}$/);
    const c = await newCustomer(api);
    assert.equal((await scan(api, c.token, res.body.till.qr)).status, 201);
    assert.equal((await scan(api, c.token, 'LT1:TILL:troll-kebab:lokal-2')).status, 404);
    assert.equal((await scan(api, c.token, 'LT1:TILL:troll-kebab:lokal-2:AAAAA')).status, 404);
  });

  test('a code without the random part (the ones printed before) works no more', async () => {
    const c = await newCustomer(api);
    assert.equal((await scan(api, c.token, 'LT1:TILL:troll-kebab:lokal-1')).status, 404);
    assert.equal((await scan(api, c.token, 'LT1:TILL:troll-kebab:lokal-1:K7QX2')).status, 201);
  });

  test('the id is unique and fits in the code', async () => {
    assert.equal(
      (await api.call('POST', `${B}/tills`, {token: owner, body: {id: 'lokal-1', label: 'x'}})).status,
      409,
    );
    assert.equal((await api.call('POST', `${B}/tills`, {token: owner, body: {id: 'a:b', label: 'x'}})).status, 400);
  });

  test('the staff cannot add one', async () => {
    const staff = await staffLogin();
    const res = await api.call('POST', `${B}/tills`, {token: staff, body: {id: 'lokal-2', label: 'x'}});
    assert.equal(res.status, 403);
  });

  test('removed: gone from the list, its code gives no stamp and no reward any more', async () => {
    const c = await newCustomer(api);
    await stamps(api, c.token, 10);
    assert.equal((await api.call('DELETE', `${B}/tills/lokal-1`, {token: owner})).status, 204);
    assert.deepEqual((await api.call('GET', `${B}/tills`, {token: owner})).body.tills, []);
    const scanRes = await scan(api, c.token);
    assert.equal(scanRes.status, 404);
    assert.deepEqual(scanRes.body, {error: 'unknown-till'});
    const redeem = await api.call('POST', '/app/redeems', {token: c.token, body: {code: 'LT1:TILL:troll-kebab:lokal-1:K7QX2'}});
    assert.equal(redeem.status, 404);
    const qr = await api.app.inject({url: `${B}/tills/lokal-1/qr.png`, headers: {authorization: `Bearer ${owner}`}});
    assert.equal(qr.statusCode, 404);
  });

  test('removed: the history keeps the stamps given at it', async () => {
    const c = await newCustomer(api);
    await stamps(api, c.token, 2);
    await api.call('DELETE', `${B}/tills/lokal-1`, {token: owner});
    const history = (await api.call('GET', `${B}/customers/${c.code}`, {token: owner})).body;
    assert.equal(history.progress.filled, 2);
    assert.equal(history.events[0].tillId, 'lokal-1');
  });

  test('removed: a new till with the same id can be added - a new code; the old ones work no more', async () => {
    const old = (await api.call('POST', `${B}/tills`, {token: owner, body: {id: 'lokal-3', label: 'x'}})).body.till.qr;
    await api.call('DELETE', `${B}/tills/lokal-3`, {token: owner});
    const renewed = (await api.call('POST', `${B}/tills`, {token: owner, body: {id: 'lokal-3', label: 'y'}})).body.till.qr;
    assert.notEqual(renewed, old);
    const c = await newCustomer(api);
    assert.equal((await scan(api, c.token, old)).status, 404);
    assert.equal((await scan(api, c.token, renewed)).status, 201);

    await api.call('DELETE', `${B}/tills/lokal-1`, {token: owner});
    const res = await api.call('POST', `${B}/tills`, {token: owner, body: {id: 'lokal-1', label: 'Nowy lokal'}});
    assert.equal(res.status, 201);
    // the code printed before is old now too
    assert.equal((await scan(api, c.token, 'LT1:TILL:troll-kebab:lokal-1:K7QX2')).status, 404);
    assert.deepEqual(
      (await api.call('GET', `${B}/tills`, {token: owner})).body.tills.map((t: {label: string}) => t.label),
      ['y', 'Nowy lokal'],
    );
    assert.equal((await scan(api, c.token, res.body.till.qr)).status, 201);
    // a till that is there: still refused
    const again = await api.call('POST', `${B}/tills`, {token: owner, body: {id: 'lokal-1', label: 'x'}});
    assert.equal(again.status, 409);
  });

  test('the app gets the tills whose codes work', async () => {
    await api.call('POST', `${B}/tills`, {token: owner, body: {id: 'lokal-2', label: 'Warszawa'}});
    await api.call('DELETE', `${B}/tills/lokal-1`, {token: owner});
    const c = await newCustomer(api);
    assert.deepEqual((await card(api, c.token)).tills, ['lokal-2']);
  });

  test('removing: a till that is not there - 404; the staff - 403', async () => {
    assert.equal((await api.call('DELETE', `${B}/tills/lokal-9`, {token: owner})).status, 404);
    const staff = await staffLogin();
    assert.equal((await api.call('DELETE', `${B}/tills/lokal-1`, {token: staff})).status, 403);
  });
});

describe('promotions', () => {
  const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  const promo = (over = {}) => ({
    title: 'Trollowy wtorek',
    body: 'Kebab XXL w cenie dużego.',
    badge: 'WTOREK',
    validFrom: day(-1),
    validTo: day(10),
    ...over,
  });

  test('the owner adds one; the customers see it', async () => {
    const res = await api.call('POST', `${B}/promotions`, {token: owner, body: promo()});
    assert.equal(res.status, 201);
    assert.equal(res.body.promotion.title, 'Trollowy wtorek');
    const c = await newCustomer(api);
    const promotions = (await card(api, c.token)).promotions;
    assert.equal(promotions.length, 1);
    assert.deepEqual(promotions[0], {...promo(), id: res.body.promotion.id, businessId: 'troll-kebab'});
  });

  test('the customers see only the ones running now; the panel - all', async () => {
    await api.call('POST', `${B}/promotions`, {token: owner, body: promo({title: 'teraz'})});
    await api.call('POST', `${B}/promotions`, {token: owner, body: promo({title: 'minęła', validFrom: day(-10), validTo: day(-2)})});
    await api.call('POST', `${B}/promotions`, {token: owner, body: promo({title: 'będzie', validFrom: day(11), validTo: day(15)})});
    const c = await newCustomer(api);
    assert.deepEqual(
      (await card(api, c.token)).promotions.map((p: {title: string}) => p.title),
      ['teraz'],
    );
    assert.equal((await api.call('GET', `${B}/promotions`, {token: owner})).body.promotions.length, 3);
  });

  test('changed and removed', async () => {
    const id = (await api.call('POST', `${B}/promotions`, {token: owner, body: promo()})).body.promotion.id;
    const changed = await api.call('PUT', `${B}/promotions/${id}`, {token: owner, body: promo({title: 'Nowy tytuł'})});
    assert.equal(changed.status, 200);
    assert.equal(changed.body.promotion.title, 'Nowy tytuł');
    assert.equal((await api.call('DELETE', `${B}/promotions/${id}`, {token: owner})).status, 204);
    assert.deepEqual((await api.call('GET', `${B}/promotions`, {token: owner})).body.promotions, []);
    assert.equal((await api.call('DELETE', `${B}/promotions/${id}`, {token: owner})).status, 404);
  });

  test('one at a time: a promotion whose dates meet another one is refused', async () => {
    await api.call('POST', `${B}/promotions`, {token: owner, body: promo({validFrom: day(0), validTo: day(10)})});
    for (const [from, to] of [
      [-5, 0],
      [10, 20],
      [3, 4],
      [-5, 20],
    ]) {
      const res = await api.call('POST', `${B}/promotions`, {
        token: owner,
        body: promo({title: 'druga', validFrom: day(from), validTo: day(to)}),
      });
      assert.equal(res.status, 409, `${from}..${to}`);
      assert.deepEqual(res.body, {error: 'promotion-overlap'});
    }
    // the day after the end: fine
    const next = await api.call('POST', `${B}/promotions`, {
      token: owner,
      body: promo({title: 'następna', validFrom: day(11), validTo: day(20)}),
    });
    assert.equal(next.status, 201);
  });

  test('changed into the dates of another: refused; its own dates moved: fine', async () => {
    const first = (await api.call('POST', `${B}/promotions`, {token: owner, body: promo({validFrom: day(0), validTo: day(10)})}))
      .body.promotion;
    const second = (
      await api.call('POST', `${B}/promotions`, {token: owner, body: promo({title: 'druga', validFrom: day(20), validTo: day(30)})})
    ).body.promotion;
    const onto = await api.call('PUT', `${B}/promotions/${second.id}`, {
      token: owner,
      body: promo({title: 'druga', validFrom: day(5), validTo: day(30)}),
    });
    assert.equal(onto.status, 409);
    const own = await api.call('PUT', `${B}/promotions/${first.id}`, {
      token: owner,
      body: promo({title: 'pierwsza, dłużej', validFrom: day(0), validTo: day(15)}),
    });
    assert.equal(own.status, 200);
    assert.equal(own.body.promotion.validTo, day(15));
  });

  test('the body is not needed - the title is enough', async () => {
    const {body: _, ...noBody} = promo();
    const res = await api.call('POST', `${B}/promotions`, {token: owner, body: noBody});
    assert.equal(res.status, 201);
    assert.equal(res.body.promotion.body, '');
  });

  test('the end is not before the start', async () => {
    const res = await api.call('POST', `${B}/promotions`, {token: owner, body: promo({validFrom: day(5), validTo: day(1)})});
    assert.equal(res.status, 400);
  });

  test('the staff cannot add one', async () => {
    const staff = await staffLogin();
    assert.equal((await api.call('POST', `${B}/promotions`, {token: staff, body: promo()})).status, 403);
  });
});

describe('messages to the customers', () => {
  test('go to the customers who agreed to marketing, and only to them', async () => {
    const yes = await newCustomer(api);
    await card(api, yes.token);
    const no = await newCustomer(api);
    await api.call('PUT', '/app/businesses/troll-kebab/consent', {token: no.token, body: {marketingConsent: false}});
    const res = await api.call('POST', `${B}/campaigns`, {
      token: owner,
      body: {title: 'Nowość!', body: 'Lawasz z serem już jest.'},
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.campaign.recipients, 1);
    const inbox = (await card(api, yes.token)).state.messages;
    assert.equal(inbox[0].title, 'Nowość!');
    assert.equal(inbox[0].body, 'Lawasz z serem już jest.');
    assert.equal(inbox[0].read, false);
    assert.ok(!(await card(api, no.token)).state.messages.some((m: {title: string}) => m.title === 'Nowość!'));
  });

  test('not to the blocked ones', async () => {
    const c = await newCustomer(api);
    await card(api, c.token);
    await api.call('POST', `${B}/customers/${c.code}/block`, {token: owner});
    const res = await api.call('POST', `${B}/campaigns`, {token: owner, body: {title: 'x', body: 'y'}});
    assert.equal(res.body.campaign.recipients, 0);
  });

  test('the panel lists the ones sent', async () => {
    await api.call('POST', `${B}/campaigns`, {token: owner, body: {title: 'Pierwsza', body: 'a'}});
    const res = await api.call('GET', `${B}/campaigns`, {token: owner});
    assert.equal(res.body.campaigns.length, 1);
    assert.equal(res.body.campaigns[0].title, 'Pierwsza');
    assert.equal(res.body.campaigns[0].recipients, 0);
  });

  test('the staff cannot send them', async () => {
    const staff = await staffLogin();
    const res = await api.call('POST', `${B}/campaigns`, {token: staff, body: {title: 'x', body: 'y'}});
    assert.equal(res.status, 403);
  });
});

describe('the staff', () => {
  test('the owner adds a cashier, who logs in and sees the business as staff', async () => {
    const res = await addStaff();
    assert.equal(res.status, 201);
    const login = await api.call('POST', '/panel/login', {body: {email: 'kasjer@trollkebab.pl', password: 'haslo-kasjera'}});
    assert.deepEqual(login.body.businesses, [{id: 'troll-kebab', name: 'Troll Kebab', role: 'staff'}]);
    const list = await api.call('GET', `${B}/staff`, {token: owner});
    assert.deepEqual(
      list.body.staff.map((s: {email: string; role: string}) => [s.email, s.role]).sort(),
      [
        ['kasjer@trollkebab.pl', 'staff'],
        [TROLL.owner.email, 'owner'],
      ],
    );
  });

  test('an e-mail that is taken: 409', async () => {
    await addStaff();
    const res = await addStaff();
    assert.equal(res.status, 409);
    assert.deepEqual(res.body, {error: 'email-taken'});
  });

  test('a password of 8 characters at least', async () => {
    const res = await api.call('POST', `${B}/staff`, {
      token: owner,
      body: {email: 'a@b.pl', name: 'A', password: 'krotkie', role: 'staff'},
    });
    assert.equal(res.status, 400);
  });

  test('removed: the business is closed to them', async () => {
    const staff = await staffLogin();
    const id = (await api.call('GET', `${B}/staff`, {token: owner})).body.staff.find(
      (s: {email: string}) => s.email === 'kasjer@trollkebab.pl',
    ).id;
    assert.equal((await api.call('DELETE', `${B}/staff/${id}`, {token: owner})).status, 204);
    assert.equal((await api.call('GET', `${B}/customers`, {token: staff})).status, 403);
  });

  test('the owner cannot remove themselves', async () => {
    const me = (await api.call('GET', '/panel/me', {token: owner})).body.user.id;
    const res = await api.call('DELETE', `${B}/staff/${me}`, {token: owner});
    assert.equal(res.status, 409);
    assert.deepEqual(res.body, {error: 'cannot-remove-self'});
  });

  test('the staff cannot add anyone', async () => {
    const staff = await staffLogin();
    const res = await api.call('POST', `${B}/staff`, {
      token: staff,
      body: {email: 'x@y.pl', name: 'X', password: 'haslo-1234', role: 'owner'},
    });
    assert.equal(res.status, 403);
  });
});

describe('the dashboard', () => {
  /** the customer's events moved `days` back in time */
  const daysAgo = (code: string, days: number) =>
    api.db.query(
      `update stamp_events set created_at = now() - make_interval(days => $2)
        where customer_id = (select id from customers where code = $1)`,
      [code, days],
    );

  test('the most active kebab eaters: by the stamps, the most first', async () => {
    const a = await newCustomer(api);
    await stamps(api, a.token, 2);
    const b = await newCustomer(api);
    await stamps(api, b.token, 10);
    await api.call('POST', '/app/redeems', {token: b.token, body: {code: 'LT1:TILL:troll-kebab:lokal-1:K7QX2'}});
    await stamps(api, b.token, 1);
    const c = await newCustomer(api);
    await stamps(api, c.token, 5);
    const res = await api.call('GET', `${B}/dashboard`, {token: owner});
    assert.equal(res.status, 200);
    assert.deepEqual(
      res.body.active.map((r: {code: string; stamps: number; redeems: number}) => [r.code, r.stamps, r.redeems]),
      [
        [b.code, 11, 1],
        [c.code, 5, 0],
        [a.code, 2, 0],
      ],
    );
  });

  test('a voided stamp does not count', async () => {
    const a = await newCustomer(api);
    await stamps(api, a.token, 2);
    const history = (await api.call('GET', `${B}/customers/${a.code}`, {token: owner})).body;
    await api.call('POST', `${B}/events/${history.events[0].id}/void`, {token: owner});
    const res = await api.call('GET', `${B}/dashboard`, {token: owner});
    assert.equal(res.body.active[0].stamps, 1);
  });

  test('the longest away: by the last stamp or reward, the days since it - the longest first', async () => {
    const a = await newCustomer(api);
    await stamps(api, a.token, 1);
    await daysAgo(a.code, 3);
    const b = await newCustomer(api);
    await stamps(api, b.token, 4);
    await daysAgo(b.code, 40);
    const c = await newCustomer(api);
    await stamps(api, c.token, 1);
    // a customer who never came (only opened the card) is not on it
    await card(api, (await newCustomer(api)).token);
    const res = await api.call('GET', `${B}/dashboard`, {token: owner});
    assert.deepEqual(
      res.body.away.map((r: {code: string; daysAway: number}) => [r.code, r.daysAway]),
      [
        [b.code, 40],
        [a.code, 3],
        [c.code, 0],
      ],
    );
    assert.ok(!Number.isNaN(Date.parse(res.body.away[0].lastVisit)));
  });

  test('the staff sees it too; ten in each at most', async () => {
    for (let i = 0; i < 12; i++) {
      await stamps(api, (await newCustomer(api)).token, 1);
    }
    const staff = await staffLogin();
    const res = await api.call('GET', `${B}/dashboard`, {token: staff});
    assert.equal(res.status, 200);
    assert.equal(res.body.active.length, 10);
    assert.equal(res.body.away.length, 10);
  });
});

describe('the numbers', () => {
  test('customers, stamps given and voided, rewards taken', async () => {
    const a = await newCustomer(api);
    await stamps(api, a.token, 10);
    await api.call('POST', '/app/redeems', {token: a.token, body: {code: 'LT1:TILL:troll-kebab:lokal-1:K7QX2'}});
    const b = await newCustomer(api);
    await stamps(api, b.token, 2);
    const history = (await api.call('GET', `${B}/customers/${b.code}`, {token: owner})).body;
    await api.call('POST', `${B}/events/${history.events[0].id}/void`, {token: owner});
    const res = await api.call('GET', `${B}/stats`, {token: owner});
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, {customers: 2, stamps: 12, voided: 1, redeems: 1});
  });
});
