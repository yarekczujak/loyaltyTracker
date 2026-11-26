import type {LoyaltyProgram, StampEvent} from './types';

export type CardProgress = {
  /** stamps on the card now, 0..stampsRequired */
  filled: number;
  /** stamps still missing for the reward (0 on a full card) */
  remaining: number;
  /** all stampsRequired collected - the next scan offers the reward instead of a stamp */
  full: boolean;
  totalStamps: number;
  totalRedeems: number;
};

/**
 * The card's state from the ledger: a 'void' cancels one stamp, a 'redeem' uses stampsRequired of them.
 * The card holds at most stampsRequired stamps - there is no 11th one (see scanOutcome).
 */
export function cardProgress(program: LoyaltyProgram, events: StampEvent[]): CardProgress {
  let stamps = 0;
  let redeems = 0;
  for (const e of events) {
    if (e.programId !== program.id) {
      continue;
    }
    if (e.type === 'stamp') {
      stamps++;
    } else if (e.type === 'void') {
      stamps--;
    } else {
      redeems++;
    }
  }
  const required = program.stampsRequired;
  const filled = Math.min(required, Math.max(0, stamps - redeems * required));
  return {
    filled,
    remaining: required - filled,
    full: filled === required,
    totalStamps: stamps,
    totalRedeems: redeems,
  };
}

export type ScanOutcome = {kind: 'stamp'} | {kind: 'offer-redeem'};

/**
 * What a scan of the till's code does: one scan = one stamp (7 kebabs = 7 scans); on a full card - instead of
 * the 11th stamp - the offer to use the collected stamps for the reward.
 */
export function scanOutcome(program: LoyaltyProgram, events: StampEvent[]): ScanOutcome {
  return cardProgress(program, events).full ? {kind: 'offer-redeem'} : {kind: 'stamp'};
}
