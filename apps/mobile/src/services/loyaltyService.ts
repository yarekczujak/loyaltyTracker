import {
  scanOutcome,
  type Business,
  type Customer,
  type InboxMessage,
  type LoyaltyProgram,
  type Promotion,
  type StampEvent,
} from '@loyalty/shared';

export type LoyaltyState = {
  customer: Customer;
  events: StampEvent[];
  messages: InboxMessage[];
};

/** what the app shows: the server's card with the queued actions on it */
export type LoyaltyView = {
  program: LoyaltyProgram;
  state: LoyaltyState;
  /** the business's promotions running now */
  promotions: Promotion[];
  /** actions not on the server yet (no internet) */
  pending: number;
  /** the business's images on the server, by place (their addresses); undefined: no card from the server yet */
  assets?: Partial<Record<string, string>>;
  /** the tills whose codes work (a removed one's does not); undefined: not known yet - the server decides */
  tills?: string[];
};

/** the card as the API gives it (GET /app/businesses/:id/card) */
type Card = {
  business: Business;
  program: LoyaltyProgram;
  state: LoyaltyState;
  promotions: Promotion[];
  assets?: Partial<Record<string, string>>;
  tills?: string[];
};

/** an action of the customer, kept on the phone till the server has it */
type Action =
  | {kind: 'scan'; code: string; at: string}
  | {kind: 'redeem'; code: string; at: string}
  | {kind: 'read'; id: string}
  | {kind: 'consent'; value: boolean};

type Saved = {token: string | null; card: Card | null; queue: Action[]};

export type Storage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<unknown>;
};

/**
 * Everything the app asks for. Each action goes into a queue on the phone and is on the card at once; sync() sends
 * the queue to the server (when there is the internet) and takes the card from it - the server's word is last.
 */
export interface LoyaltyService {
  /** what is on the phone - at once, without the internet */
  load(): Promise<LoyaltyView>;
  /** the queue to the server, the card from it; without the internet: the queue waits */
  sync(): Promise<LoyaltyView>;
  /** the till's code scanned on a card that is not full - one scan, one stamp */
  scan(code: string): Promise<LoyaltyView>;
  /** the till's code scanned on a full card and the reward confirmed - the stamps go for it */
  redeem(code: string): Promise<LoyaltyView>;
  markRead(messageId: string): Promise<LoyaltyView>;
  setMarketingConsent(value: boolean): Promise<LoyaltyView>;
  /** a new account on the next sync (the development "start over") */
  reset(): Promise<LoyaltyView>;
  /** is it a working till code (not one of a removed till, not an old one)? null: no answer (no internet) */
  checkCode(code: string): Promise<boolean | null>;
}

const KEY = 'loyalty:remote:v1';

/** no answer at all - no internet, the server down: the queue waits */
class Offline extends Error {}

export function createLoyaltyService({
  baseUrl,
  businessId,
  program: fallbackProgram,
  storage,
  fetch: request = (input, init) => fetch(input, init),
}: {
  baseUrl: string;
  businessId: string;
  /** the program shown before the first sync */
  program: LoyaltyProgram;
  storage: Storage;
  fetch?: typeof fetch;
}): LoyaltyService {
  let saved: Saved | null = null;
  // one sync at a time - each queued action is sent once
  let running: Promise<unknown> = Promise.resolve();

  async function data() {
    if (!saved) {
      const raw = await storage.getItem(KEY);
      saved = raw ? (JSON.parse(raw) as Saved) : {token: null, card: null, queue: []};
    }
    return saved;
  }

  const persist = () => storage.setItem(KEY, JSON.stringify(saved));

  function view(): LoyaltyView {
    const {card, queue} = saved!;
    const program = card?.program ?? fallbackProgram;
    const state = card?.state ?? {customer: {id: '', joinedAt: '', marketingConsent: true}, events: [], messages: []};
    const events = [...state.events];
    let messages = state.messages;
    let marketingConsent = state.customer.marketingConsent;
    queue.forEach((action, i) => {
      if (action.kind === 'scan' || action.kind === 'redeem') {
        // the same rule as the server's: a stamp on a card that is not full, the reward on a full one
        const stamp = scanOutcome(program, events).kind === 'stamp';
        if (stamp === (action.kind === 'scan')) {
          events.push({
            id: `queued-${i}`,
            programId: program.id,
            customerId: state.customer.id,
            type: stamp ? 'stamp' : 'redeem',
            createdAt: action.at,
            source: 'till',
          });
        }
      } else if (action.kind === 'read') {
        messages = messages.map(m => (m.id === action.id ? {...m, read: true} : m));
      } else {
        marketingConsent = action.value;
      }
    });
    return {
      program,
      state: {customer: {...state.customer, marketingConsent}, events, messages},
      promotions: card?.promotions ?? [],
      pending: queue.length,
      assets: card ? (card.assets ?? {}) : undefined,
      tills: card?.tills,
    };
  }

  async function call(method: string, path: string, body?: unknown) {
    let res: Response;
    try {
      res = await request(baseUrl + path, {
        method,
        headers: {
          ...(body === undefined ? {} : {'content-type': 'application/json'}),
          ...(saved?.token ? {authorization: `Bearer ${saved.token}`} : {}),
          // the dev tunnel's warning page is for the browsers
          'X-Tunnel-Skip-AntiPhishing-Page': 'true',
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new Offline();
    }
    return {status: res.status, body: await res.json().catch(() => null)};
  }

  const send = (action: Action) => {
    switch (action.kind) {
      case 'scan':
        return call('POST', '/app/scans', {code: action.code});
      case 'redeem':
        return call('POST', '/app/redeems', {code: action.code});
      case 'read':
        return call('POST', `/app/messages/${action.id}/read`);
      case 'consent':
        return call('PUT', `/app/businesses/${businessId}/consent`, {marketingConsent: action.value});
    }
  };

  /** true: done; false: the server does not know the token - a new account is needed */
  async function flush(s: Saved): Promise<boolean> {
    if (!s.token) {
      const res = await call('POST', '/app/customers');
      if (res.status !== 201) {
        return true;
      }
      s.token = res.body.token;
      await persist();
    }
    while (s.queue.length) {
      const res = await send(s.queue[0]);
      if (res.status === 401) {
        return false;
      }
      if (res.status >= 500) {
        // the server's trouble - the queue waits for the next sync
        return true;
      }
      // done - or refused (4xx): the server decides, the action goes
      s.queue.shift();
      if (res.body?.card) {
        s.card = res.body.card;
      }
      await persist();
    }
    const res = await call('GET', `/app/businesses/${businessId}/card`);
    if (res.status === 401) {
      return false;
    }
    if (res.status === 200) {
      s.card = res.body;
      await persist();
    }
    return true;
  }

  async function syncOnce() {
    const s = await data();
    try {
      if (!(await flush(s))) {
        // the server's database is new: a new account, the queue kept
        s.token = null;
        s.card = null;
        await persist();
        await flush(s);
      }
    } catch (e) {
      if (!(e instanceof Offline)) {
        throw e;
      }
    }
  }

  const queue = async (action: Action) => {
    (await data()).queue.push(action);
    await persist();
    return view();
  };
  const now = () => new Date().toISOString();

  return {
    load: async () => {
      await data();
      return view();
    },
    sync: async () => {
      // no backend: nothing is sent, the card is the one on the phone
      // running = running.then(syncOnce, syncOnce);
      // await running;
      return view();
    },
    scan: code => queue({kind: 'scan', code, at: now()}),
    redeem: code => queue({kind: 'redeem', code, at: now()}),
    markRead: id => queue({kind: 'read', id}),
    setMarketingConsent: value => queue({kind: 'consent', value}),
    reset: async () => {
      saved = {token: null, card: null, queue: []};
      await persist();
      return view();
    },
    // no backend: no answer
    checkCode: async () => null,
    // checkCode: async code => {
    //   const s = await data();
    //   if (!s.token) {
    //     return null;
    //   }
    //   try {
    //     const res = await call('POST', '/app/tills/check', {code});
    //     return res.status === 200 ? res.body?.ok === true : null;
    //   } catch {
    //     return null;
    //   }
    // },
  };
}
