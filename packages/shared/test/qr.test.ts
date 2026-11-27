import {test} from 'node:test';
import assert from 'node:assert/strict';

import {buildTillQr, parseTillQr} from '../src/qr.ts';

test('a till code with its random part: built and read back', () => {
  const code = buildTillQr({businessId: 'troll-kebab', locationId: 'lokal-2', secret: 'K7QX2'});
  assert.equal(code, 'LT1:TILL:troll-kebab:lokal-2:K7QX2');
  assert.deepEqual(parseTillQr(code), {businessId: 'troll-kebab', locationId: 'lokal-2', secret: 'K7QX2'});
});

test('the code printed before the random part: still read', () => {
  assert.equal(buildTillQr({businessId: 'troll-kebab', locationId: 'lokal-1'}), 'LT1:TILL:troll-kebab:lokal-1');
  assert.deepEqual(parseTillQr('LT1:TILL:troll-kebab:lokal-1'), {businessId: 'troll-kebab', locationId: 'lokal-1'});
});

test('not a till code: null', () => {
  for (const data of ['https://example.com', 'LT1:TILL:troll-kebab', 'LT1:TILL:a:b:c:d', 'LT1:TILL:a:b:', 'X:TILL:a:b']) {
    assert.equal(parseTillQr(data), null, data);
  }
});
