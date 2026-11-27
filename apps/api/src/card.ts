import type {Business, InboxMessage, LoyaltyProgram, Promotion, StampEvent} from './shared.ts';

import {APP_ASSET_KINDS, assetUrls} from './assets.ts';
import type {Db} from './db.ts';
import {fail} from './errors.ts';

type Query = Pick<Db, 'query'>;

/** the customer as the API knows them: the row's id and the number shown in the app */
export type CustomerRef = {id: string; code: string};

export type BusinessWithProgram = {business: Business; program: LoyaltyProgram};

export const iso = (d: Date | string) => new Date(d).toISOString();

/** `removed`: a removed one (is_deleted = 'Y') too - for the admin's list of the removed */
export async function findBusiness(
  db: Query,
  businessId: string,
  {removed = false}: {removed?: boolean} = {},
): Promise<BusinessWithProgram | null> {
  const [row] = await db.query<{
    id: string;
    name: string;
    tagline: string;
    colors: Business['colors'];
    program_id: string;
    stamps_required: number;
    reward_name: string;
  }>(
    `select b.id, b.name, b.tagline, b.colors, p.id as program_id, p.stamps_required, p.reward_name
       from businesses b join loyalty_programs p on p.business_id = b.id
      where b.id = $1 and (b.is_deleted = 'N' or $2)`,
    [businessId, removed],
  );
  if (!row) {
    return null;
  }
  return {
    business: {id: row.id, name: row.name, tagline: row.tagline, colors: row.colors},
    program: {
      id: row.program_id,
      businessId: row.id,
      stampsRequired: row.stamps_required,
      rewardName: row.reward_name,
    },
  };
}

export type EventRow = {
  id: string;
  type: StampEvent['type'];
  source: StampEvent['source'];
  created_at: Date;
};

export const toStampEvent = (row: EventRow, programId: string, customerCode: string): StampEvent => ({
  id: row.id,
  programId,
  customerId: customerCode,
  type: row.type,
  createdAt: iso(row.created_at),
  source: row.source,
});

/** the customer's ledger on the program, oldest first */
export async function cardEvents(db: Query, program: LoyaltyProgram, customer: CustomerRef) {
  const rows = await db.query<EventRow>(
    `select id, type, source, created_at from stamp_events
      where program_id = $1 and customer_id = $2 order by seq`,
    [program.id, customer.id],
  );
  return rows.map(r => toStampEvent(r, program.id, customer.code));
}

export const welcomeMessage = ({business, program}: BusinessWithProgram) => ({
  title: `Witaj w ${business.name}!`,
  body: `Przy płaceniu zeskanuj kod przy kasie i odbierz pieczątkę. Zbierz ${program.stampsRequired}, a ${program.rewardName} jest na nas.`,
});

export const fullCardMessage = (program: LoyaltyProgram) => ({
  title: 'Karta pełna!',
  body: `Masz ${program.stampsRequired} pieczątek. Przy następnej wizycie zeskanuj kod przy kasie, a ${program.rewardName} będzie gratis.`,
});

export async function sendMessage(
  db: Query,
  businessId: string,
  customer: CustomerRef,
  kind: 'welcome' | 'card-full',
  {title, body}: {title: string; body: string},
) {
  await db.query('insert into messages (business_id, customer_id, kind, title, body) values ($1, $2, $3, $4, $5)', [
    businessId,
    customer.id,
    kind,
    title,
    body,
  ]);
}

/** makes the customer a member of the business, once: the welcome message comes with it */
export async function join(db: Query, customer: CustomerRef, found: BusinessWithProgram) {
  const inserted = await db.query(
    'insert into memberships (customer_id, business_id) values ($1, $2) on conflict do nothing returning 1',
    [customer.id, found.business.id],
  );
  if (inserted.length) {
    await sendMessage(db, found.business.id, customer, 'welcome', welcomeMessage(found));
  }
}

/** the membership row, locked until the end of the transaction: one scan of the customer at a time */
export async function lockMembership(db: Query, customer: CustomerRef, businessId: string) {
  const [row] = await db.query<{blocked_at: Date | null}>(
    'select blocked_at from memberships where customer_id = $1 and business_id = $2 for update',
    [customer.id, businessId],
  );
  if (row?.blocked_at) {
    fail(403, 'blocked');
  }
}

export type PromotionRow = {
  id: string;
  business_id: string;
  title: string;
  body: string;
  badge: string | null;
  valid_from: string;
  valid_to: string;
};

export const PROMOTION_COLUMNS = 'id, business_id, title, body, badge, valid_from::text, valid_to::text';

export const toPromotion = (r: PromotionRow): Promotion => ({
  id: r.id,
  businessId: r.business_id,
  title: r.title,
  body: r.body,
  ...(r.badge ? {badge: r.badge} : {}),
  validFrom: r.valid_from,
  validTo: r.valid_to,
});

/** everything the app shows of one business: the program, the card, the inbox, the promotions running today */
export async function loadCard(db: Query, customer: CustomerRef, found: BusinessWithProgram) {
  const {business, program} = found;
  const [membership] = await db.query<{joined_at: Date; marketing_consent: boolean; blocked_at: Date | null}>(
    'select joined_at, marketing_consent, blocked_at from memberships where customer_id = $1 and business_id = $2',
    [customer.id, business.id],
  );
  const messages = await db.query<{id: string; title: string; body: string; sent_at: Date; read_at: Date | null}>(
    `select id, title, body, sent_at, read_at from messages
      where customer_id = $1 and business_id = $2 order by seq desc`,
    [customer.id, business.id],
  );
  const promotions = await db.query<PromotionRow>(
    `select ${PROMOTION_COLUMNS} from promotions
      where business_id = $1 and valid_from <= current_date and valid_to >= current_date
      order by valid_from, created_at`,
    [business.id],
  );
  return {
    business,
    program,
    state: {
      customer: {
        id: customer.code,
        joinedAt: iso(membership.joined_at),
        marketingConsent: membership.marketing_consent,
        blocked: membership.blocked_at !== null,
      },
      events: await cardEvents(db, program, customer),
      messages: messages.map(
        (m): InboxMessage => ({
          id: m.id,
          businessId: business.id,
          title: m.title,
          body: m.body,
          sentAt: iso(m.sent_at),
          read: m.read_at !== null,
        }),
      ),
    },
    promotions: promotions.map(toPromotion),
    /** the business's images the app shows, by place: their addresses */
    assets: Object.fromEntries(
      Object.entries(await assetUrls(db, business.id)).filter(([kind]) => APP_ASSET_KINDS.includes(kind)),
    ),
    /** the tills whose QR codes work - a removed one's does not */
    tills: (
      await db.query<{id: string}>('select id from tills where business_id = $1 and removed_at is null order by id', [
        business.id,
      ])
    ).map(t => t.id),
  };
}
