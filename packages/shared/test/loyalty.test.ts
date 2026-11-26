import {test} from 'node:test';
import assert from 'node:assert/strict';

import {cardProgress, scanOutcome} from '../src/loyalty.ts';
import type {LoyaltyProgram, StampEvent} from '../src/types.ts';

const program: LoyaltyProgram = {
  id: 'p',
  businessId: 'b',
  stampsRequired: 10,
  rewardName: 'darmowy kebab',
};

const NOW = Date.parse('2026-11-26T18:00:00Z');

function stamps(n: number, at = NOW): StampEvent[] {
  return Array.from({length: n}, (_, i) => ({
    id: `s${i}`,
    programId: 'p',
    customerId: 'c',
    type: 'stamp' as const,
    createdAt: new Date(at).toISOString(),
    source: 'till' as const,
  }));
}

test('a scan right after a stamp gives the next stamp - no waiting', () => {
  assert.deepEqual(scanOutcome(program, stamps(1)), {kind: 'stamp'});
});

test('7 kebabs bought at once: 7 scans in a row give 7 stamps', () => {
  let events: StampEvent[] = [];
  for (let i = 0; i < 7; i++) {
    assert.deepEqual(scanOutcome(program, events), {kind: 'stamp'});
    events = [...events, ...stamps(1)];
  }
  assert.equal(cardProgress(program, events).filled, 7);
});

test('the scan on a full card offers the reward instead of the 11th stamp', () => {
  assert.deepEqual(scanOutcome(program, stamps(10)), {kind: 'offer-redeem'});
});
