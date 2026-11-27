import {readFileSync} from 'node:fs';
import {afterEach, beforeEach, describe, test} from 'node:test';
import assert from 'node:assert/strict';

import {Jimp} from 'jimp';
import jsqr from 'jsqr';

import {card, newCustomer, ownerLogin, testApi, type Api} from './helpers.ts';

const BRAND = new URL('../../mobile/assets/brand/', import.meta.url);
// CommonJS: the function itself is the module
const jsQR = jsqr as unknown as typeof jsqr.default;

const TROLL_PNG = readFileSync(new URL('troll.png', BRAND));
const LOGO_JPEG = readFileSync(new URL('logo.jpeg', BRAND));

let api: Api;
let owner: string;
beforeEach(async () => {
  api = await testApi();
  owner = await ownerLogin(api);
});
afterEach(() => api.close());

const B = '/panel/businesses/troll-kebab';

async function upload(kind: string, body: Buffer, contentType = 'image/png', token = owner) {
  const res = await api.app.inject({
    method: 'PUT',
    url: `${B}/assets/${kind}`,
    headers: {authorization: `Bearer ${token}`, 'content-type': contentType},
    payload: body,
  });
  return {status: res.statusCode, body: res.json()};
}

async function staffToken() {
  await api.call('POST', `${B}/staff`, {
    token: owner,
    body: {email: 'kasjer@trollkebab.pl', name: 'Kasjer', password: 'haslo-kasjera', role: 'staff'},
  });
  return (await api.call('POST', '/panel/login', {body: {email: 'kasjer@trollkebab.pl', password: 'haslo-kasjera'}}))
    .body.token as string;
}

/** what a phone's camera reads from the PNG */
async function readQr(png: Buffer) {
  const img = await Jimp.read(png);
  const {data, width, height} = img.bitmap;
  return jsQR(new Uint8ClampedArray(data), width, height)?.data ?? null;
}

describe('the logos of a business', () => {
  test('the ones the app uses: on the card, under the scanner, the big stamp, the stamp on the card', async () => {
    for (const kind of ['logo', 'scan', 'stamp', 'stamp-small']) {
      assert.equal((await upload(kind, TROLL_PNG)).status, 200, kind);
    }
    assert.equal((await upload('tlo', TROLL_PNG)).status, 404);
  });

  test('the app gets their addresses with the card - and the images there, without a token', async () => {
    await upload('logo', LOGO_JPEG, 'image/jpeg');
    const {token} = await newCustomer(api);
    const {assets} = await card(api, token);
    assert.deepEqual(Object.keys(assets), ['logo']);
    assert.match(assets.logo, /^\/app\/businesses\/troll-kebab\/assets\/logo\?v=[0-9a-f]{12}$/);
    const res = await api.app.inject({url: assets.logo});
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers['content-type'], 'image/jpeg');
    assert.deepEqual(res.rawPayload, LOGO_JPEG);
  });

  test('a new image: a new address (the phones do not keep the old one)', async () => {
    const first = (await upload('scan', TROLL_PNG)).body.assets.scan;
    const second = (await upload('scan', LOGO_JPEG, 'image/jpeg')).body.assets.scan;
    assert.notEqual(first, second);
  });

  test('removed: back to none', async () => {
    await upload('stamp', TROLL_PNG);
    const res = await api.call('DELETE', `${B}/assets/stamp`, {token: owner});
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.assets, {});
    assert.equal((await api.app.inject({url: '/app/businesses/troll-kebab/assets/stamp'})).statusCode, 404);
  });

  test('one more: "Logo w QR" - for the till code only, the app does not get it', async () => {
    assert.equal((await upload('qr', TROLL_PNG)).status, 200);
    assert.equal((await api.call('PUT', `${B}/qr-logo`, {token: owner, body: {kind: 'qr'}})).status, 200);
    const res = await api.app.inject({url: `${B}/tills/lokal-1/qr.png`, headers: {authorization: `Bearer ${owner}`}});
    assert.equal(await readQr(res.rawPayload), 'LT1:TILL:troll-kebab:lokal-1:K7QX2');
    const {token} = await newCustomer(api);
    assert.deepEqual(Object.keys((await card(api, token)).assets), []);
  });

  test('PNG or JPEG only - checked by the bytes, not by the header', async () => {
    const res = await upload('logo', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), 'image/png');
    assert.equal(res.status, 400);
    assert.deepEqual(res.body, {error: 'not-an-image'});
    assert.equal((await upload('logo', TROLL_PNG, 'text/plain')).status, 415);
  });

  test('the header does not decide - the bytes do: a PNG sent as webp or with no type is taken', async () => {
    assert.equal((await upload('logo', TROLL_PNG, 'image/webp')).status, 200);
    assert.equal((await upload('scan', TROLL_PNG, 'application/octet-stream')).status, 200);
    const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 ')]);
    const res = await upload('stamp', webp, 'image/webp');
    assert.equal(res.status, 400);
    assert.deepEqual(res.body, {error: 'not-an-image'});
  });

  test('the owner and the admin change them, the staff does not', async () => {
    assert.equal((await upload('logo', TROLL_PNG, 'image/png', await staffToken())).status, 403);
  });

  test('the panel lists them', async () => {
    await upload('scan', TROLL_PNG);
    const res = await api.call('GET', `${B}/assets`, {token: owner});
    assert.deepEqual(Object.keys(res.body.assets), ['scan']);
    assert.equal(res.body.qrLogo, 'scan');
  });
});

describe("the till's QR code", () => {
  const qr = (till = 'lokal-1', token = owner) =>
    api.app.inject({url: `${B}/tills/${till}/qr.png`, headers: {authorization: `Bearer ${token}`}});

  test('a PNG the camera reads: the till code', async () => {
    const res = await qr();
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers['content-type'], 'image/png');
    assert.equal(await readQr(res.rawPayload), 'LT1:TILL:troll-kebab:lokal-1:K7QX2');
  });

  test('with the logo in the middle - and still read', async () => {
    const plain = (await qr()).rawPayload;
    await upload('scan', TROLL_PNG);
    const res = await qr();
    assert.notDeepEqual(res.rawPayload, plain);
    assert.equal(await readQr(res.rawPayload), 'LT1:TILL:troll-kebab:lokal-1:K7QX2');
    // the middle is not the plain code's any more
    const middle = async (png: Buffer) => {
      const img = await Jimp.read(png);
      const c = Math.floor(img.bitmap.width / 2);
      return img.getPixelColor(c, c);
    };
    assert.notEqual(await middle(res.rawPayload), await middle(plain));
  });

  test('the logo in it is one of the logos, chosen', async () => {
    await upload('scan', TROLL_PNG);
    await upload('logo', LOGO_JPEG, 'image/jpeg');
    const withScan = (await qr()).rawPayload;
    const res = await api.call('PUT', `${B}/qr-logo`, {token: owner, body: {kind: 'logo'}});
    assert.equal(res.status, 200);
    const withLogo = (await qr()).rawPayload;
    assert.notDeepEqual(withLogo, withScan);
    assert.equal(await readQr(withLogo), 'LT1:TILL:troll-kebab:lokal-1:K7QX2');
    assert.equal((await api.call('PUT', `${B}/qr-logo`, {token: owner, body: {kind: 'tlo'}})).status, 400);
  });

  test('kept: drawn once, the same file given again - not drawn on each visit', async () => {
    await upload('scan', TROLL_PNG);
    const first = await qr();
    const kept = await api.db.query<{created_at: Date}>('select created_at from till_qr_codes');
    assert.equal(kept.length, 1);
    const again = await qr();
    assert.deepEqual(again.rawPayload, first.rawPayload);
    const still = await api.db.query<{created_at: Date}>('select created_at from till_qr_codes');
    assert.deepEqual(still, kept);
  });

  test('the logo changed: drawn again with the new one, kept, given to download', async () => {
    await upload('scan', TROLL_PNG);
    const before = (await qr()).rawPayload;
    // a new image in the place of the code's logo
    await upload('scan', LOGO_JPEG, 'image/jpeg');
    const after = (await qr()).rawPayload;
    assert.notDeepEqual(after, before);
    assert.equal(await readQr(after), 'LT1:TILL:troll-kebab:lokal-1:K7QX2');
    // another place chosen for the code's logo
    await upload('logo', TROLL_PNG);
    await api.call('PUT', `${B}/qr-logo`, {token: owner, body: {kind: 'logo'}});
    const chosen = (await qr()).rawPayload;
    assert.notDeepEqual(chosen, after);
    assert.equal((await api.db.query('select 1 from till_qr_codes')).length, 1);
  });

  test('"Brak logo": chosen - the code without a logo, though there are logos', async () => {
    const plain = (await qr()).rawPayload;
    await upload('scan', TROLL_PNG);
    const res = await api.call('PUT', `${B}/qr-logo`, {token: owner, body: {kind: 'none'}});
    assert.equal(res.status, 200);
    assert.equal(res.body.qrLogo, 'none');
    assert.deepEqual((await qr()).rawPayload, plain);
  });

  test('no image in the chosen place (no logos at all): "Brak logo"', async () => {
    assert.equal((await api.call('GET', `${B}/assets`, {token: owner})).body.qrLogo, 'none');
    await upload('scan', TROLL_PNG);
    assert.equal((await api.call('GET', `${B}/assets`, {token: owner})).body.qrLogo, 'scan');
    await api.call('DELETE', `${B}/assets/scan`, {token: owner});
    assert.equal((await api.call('GET', `${B}/assets`, {token: owner})).body.qrLogo, 'none');
  });

  test('a till that does not exist: 404; the staff may print it too', async () => {
    assert.equal((await qr('lokal-9')).statusCode, 404);
    assert.equal((await qr('lokal-1', await staffToken())).statusCode, 200);
  });
});

describe('the password', () => {
  test('changed: the new one logs in, the old one does not', async () => {
    const res = await api.call('PUT', '/panel/me/password', {
      token: owner,
      body: {currentPassword: 'tajne-haslo-1', newPassword: 'nowe-haslo-123'},
    });
    assert.equal(res.status, 204);
    const login = (password: string) =>
      api.call('POST', '/panel/login', {body: {email: 'wlasciciel@trollkebab.pl', password}});
    assert.equal((await login('nowe-haslo-123')).status, 200);
    assert.equal((await login('tajne-haslo-1')).status, 401);
  });

  test('only with the current one right', async () => {
    const res = await api.call('PUT', '/panel/me/password', {
      token: owner,
      body: {currentPassword: 'zle-haslo', newPassword: 'nowe-haslo-123'},
    });
    assert.equal(res.status, 403);
    assert.deepEqual(res.body, {error: 'wrong-password'});
  });

  test('8 characters at least', async () => {
    const res = await api.call('PUT', '/panel/me/password', {
      token: owner,
      body: {currentPassword: 'tajne-haslo-1', newPassword: 'krotkie'},
    });
    assert.equal(res.status, 400);
  });
});
