import {buildTillQr, cardProgress, type LoyaltyProgram} from '../shared.ts';
import type {FastifyPluginAsync, FastifyRequest} from 'fastify';

import {bearer, hashPassword, hashToken, newToken, verifyPassword} from '../auth.ts';
import {
  PROMOTION_COLUMNS,
  findBusiness,
  iso,
  toPromotion,
  toStampEvent,
  type BusinessWithProgram,
  type EventRow,
  type PromotionRow,
} from '../card.ts';
import {ASSET_KINDS, assetUrls, isAssetKind, loadAsset, saveAsset, tillQrPng} from '../assets.ts';
import {businessStats, newTillSecret} from '../business.ts';
import {UNIQUE_VIOLATION, isPgError, type Db} from '../db.ts';
import {fail, uuidOr404} from '../errors.ts';
import {adminRoutes} from './admin.ts';

/** 'admin': the admin of the whole system, in any business - all the owner can */
export type Role = 'owner' | 'staff' | 'admin';

export type StaffRef = {
  id: string;
  email: string;
  name: string;
  isAdmin: boolean;
  /** the role in the business of the URL (/panel/businesses/:businessId/...) */
  role?: Role;
  /** that business and its program */
  found?: BusinessWithProgram;
};

const SESSION_DAYS = 30;

const str = (maxLength: number, minLength = 1) => ({type: 'string', minLength, maxLength}) as const;
const object = (properties: Record<string, object>, required = Object.keys(properties)) =>
  ({type: 'object', required, properties, additionalProperties: false}) as const;

/** "k7q-4m2" as read out → "K7Q4M2" as stored */
const normalizeCode = (code: string) => code.replace(/[^0-9a-z]/gi, '').toUpperCase();

async function businessesOf(db: Db, user: {id: string; isAdmin: boolean}) {
  if (user.isAdmin) {
    return db.query<{id: string; name: string; role: Role}>(
      "select id, name, 'admin' as role from businesses where is_deleted = 'N' order by name",
    );
  }
  return db.query<{id: string; name: string; role: Role}>(
    `select b.id, b.name, s.role from business_staff s join businesses b on b.id = s.business_id
      where s.user_id = $1 and b.active and b.is_deleted = 'N' order by b.name`,
    [user.id],
  );
}

/** the business panel: the owner and the staff of a business */
export const panelRoutes: FastifyPluginAsync<{db: Db}> = async (app, {db}) => {
  app.post<{Body: {email: string; password: string}}>(
    '/login',
    {schema: {body: object({email: str(200), password: str(200)})}},
    async req => {
      const [user] = await db.query<{id: string; email: string; name: string; isAdmin: boolean; password_hash: string}>(
        'select id, email, name, is_admin as "isAdmin", password_hash from staff_users where email = lower($1)',
        [req.body.email],
      );
      if (!(await verifyPassword(req.body.password, user?.password_hash))) {
        fail(401, 'bad-credentials');
      }
      // no active business (its contractor set inactive): no panel
      const businesses = await businessesOf(db, user);
      if (!user.isAdmin && businesses.length === 0) {
        fail(403, 'no-access');
      }
      const token = newToken();
      await db.query(
        `insert into staff_sessions (token_hash, user_id, expires_at)
         values ($1, $2, now() + make_interval(days => $3))`,
        [hashToken(token), user.id, SESSION_DAYS],
      );
      return {
        token,
        user: {id: user.id, email: user.email, name: user.name, isAdmin: user.isAdmin},
        businesses,
      };
    },
  );

  app.register(async authed => {
    authed.addHook('preHandler', async req => {
      const token = bearer(req.headers.authorization);
      const [staff] = token
        ? await db.query<StaffRef>(
            `select u.id, u.email, u.name, u.is_admin as "isAdmin" from staff_sessions s join staff_users u on u.id = s.user_id
              where s.token_hash = $1 and s.expires_at > now()`,
            [hashToken(token)],
          )
        : [];
      req.staff = staff ?? fail(401, 'unauthorized');
    });

    authed.get('/me', async req => ({
      user: {id: req.staff.id, email: req.staff.email, name: req.staff.name, isAdmin: req.staff.isAdmin},
      businesses: await businessesOf(db, req.staff),
    }));

    authed.put<{Body: {currentPassword: string; newPassword: string}}>(
      '/me/password',
      {schema: {body: object({currentPassword: str(200), newPassword: str(200, 8)})}},
      async (req, reply) => {
        const [user] = await db.query<{password_hash: string}>('select password_hash from staff_users where id = $1', [
          req.staff.id,
        ]);
        if (!(await verifyPassword(req.body.currentPassword, user.password_hash))) {
          fail(403, 'wrong-password');
        }
        await db.query('update staff_users set password_hash = $2 where id = $1', [
          req.staff.id,
          await hashPassword(req.body.newPassword),
        ]);
        return reply.code(204).send();
      },
    );

    authed.post('/logout', async (req, reply) => {
      await db.query('delete from staff_sessions where token_hash = $1', [
        hashToken(bearer(req.headers.authorization)!),
      ]);
      return reply.code(204).send();
    });

    authed.register(businessRoutes, {prefix: '/businesses/:businessId', db});
    authed.register(adminRoutes, {prefix: '/admin', db});
  });
};

type Req = FastifyRequest<{Params: {businessId: string}}>;

const ownerOnly = async (req: FastifyRequest) => {
  if (req.staff.role === 'staff') {
    fail(403, 'forbidden');
  }
};

/** one business: the owner does everything, the staff looks the customers up and voids stamps */
const businessRoutes: FastifyPluginAsync<{db: Db}> = async (app, {db}) => {
  app.addHook('preHandler', async (req: Req) => {
    const [row] = req.staff.isAdmin
      ? [{role: 'admin' as const}]
      : await db.query<{role: Role}>(
          `select s.role from business_staff s join businesses b on b.id = s.business_id
            where s.business_id = $1 and s.user_id = $2 and b.active`,
          [req.params.businessId, req.staff.id],
        );
    const found = row && (await findBusiness(db, req.params.businessId));
    if (!found) {
      fail(403, 'forbidden');
    }
    req.staff.role = row.role;
    req.staff.found = found;
  });

  const ctx = (req: FastifyRequest) => req.staff.found!;

  // ---- customers

  type CustomerRow = {id: string; code: string; joined_at: Date; marketing_consent: boolean; blocked_at: Date | null};

  const customerRows = (businessId: string, code: string | null) =>
    db.query<CustomerRow>(
      `select c.id, c.code, m.joined_at, m.marketing_consent, m.blocked_at
         from memberships m join customers c on c.id = m.customer_id
        where m.business_id = $1 and ($2::text is null or c.code = $2::text)
        order by m.joined_at desc, c.code`,
      [businessId, code],
    );

  const summary = (r: CustomerRow) => ({
    code: r.code,
    joinedAt: iso(r.joined_at),
    marketingConsent: r.marketing_consent,
    blocked: r.blocked_at !== null,
  });

  const progressOf = (program: LoyaltyProgram, code: string, rows: EventRow[]) =>
    cardProgress(
      program,
      rows.map(r => toStampEvent(r, program.id, code)),
    );

  async function customerOr404(req: FastifyRequest<{Params: {code: string}}>) {
    const [row] = await customerRows(ctx(req).business.id, normalizeCode(req.params.code));
    return row ?? fail(404, 'unknown-customer');
  }

  app.get<{Querystring: {code?: string}}>(
    '/customers',
    {schema: {querystring: {type: 'object', properties: {code: str(20, 0)}}}},
    async req => {
      const {business, program} = ctx(req);
      const rows = await customerRows(business.id, req.query.code ? normalizeCode(req.query.code) : null);
      const events = await db.query<EventRow & {customer_id: string}>(
        'select id, customer_id, type, source, created_at from stamp_events where program_id = $1',
        [program.id],
      );
      return {
        customers: rows.map(r => ({
          ...summary(r),
          progress: progressOf(
            program,
            r.code,
            events.filter(e => e.customer_id === r.id),
          ),
        })),
      };
    },
  );

  type HistoryRow = EventRow & {till_id: string | null; voids: string | null; staff_email: string | null};

  const historyEvent = (r: HistoryRow) => ({
    id: r.id,
    type: r.type,
    source: r.source,
    tillId: r.till_id,
    voids: r.voids,
    staffEmail: r.staff_email,
    createdAt: iso(r.created_at),
  });

  app.get<{Params: {code: string}}>('/customers/:code', async req => {
    const {program} = ctx(req);
    const customer = await customerOr404(req);
    const events = await db.query<HistoryRow>(
      `select e.id, e.type, e.source, e.till_id, e.voids, e.created_at, u.email as staff_email
         from stamp_events e left join staff_users u on u.id = e.staff_user_id
        where e.program_id = $1 and e.customer_id = $2 order by e.seq desc`,
      [program.id, customer.id],
    );
    return {
      customer: summary(customer),
      progress: progressOf(program, customer.code, events),
      events: events.map(historyEvent),
    };
  });

  const setBlocked = (blocked: boolean) => async (req: FastifyRequest<{Params: {code: string}}>) => {
    const customer = await customerOr404(req);
    const [row] = await db.query<CustomerRow>(
      `update memberships set blocked_at = case when $3::boolean then coalesce(blocked_at, now()) end
        where customer_id = $1 and business_id = $2
        returning $4::text as code, joined_at, marketing_consent, blocked_at`,
      [customer.id, ctx(req).business.id, blocked, customer.code],
    );
    return {customer: summary(row)};
  };
  app.post<{Params: {code: string}}>('/customers/:code/block', {preHandler: ownerOnly}, setBlocked(true));
  app.delete<{Params: {code: string}}>('/customers/:code/block', {preHandler: ownerOnly}, setBlocked(false));

  // a stamp put on by mistake (or by abuse) - the ledger keeps it, a 'void' cancels it
  app.post<{Params: {eventId: string}}>('/events/:eventId/void', async (req, reply) => {
    const id = uuidOr404(req.params.eventId, 'unknown-event');
    const event = await db.transaction(async tx => {
      const [stamp] = await tx.query<{customer_id: string; type: string}>(
        'select customer_id, type from stamp_events where id = $1 and program_id = $2 for update',
        [id, ctx(req).program.id],
      );
      if (!stamp) {
        fail(404, 'unknown-event');
      }
      if (stamp.type !== 'stamp') {
        fail(409, 'not-a-stamp');
      }
      if ((await tx.query('select 1 from stamp_events where voids = $1', [id])).length) {
        fail(409, 'already-voided');
      }
      const [row] = await tx.query<HistoryRow>(
        `insert into stamp_events (program_id, customer_id, type, source, voids, staff_user_id)
         values ($1, $2, 'void', 'panel', $3, $4)
         returning id, type, source, till_id, voids, created_at, $5::text as staff_email`,
        [ctx(req).program.id, stamp.customer_id, id, req.staff.id, req.staff.email],
      );
      return historyEvent(row);
    });
    return reply.code(201).send({event});
  });

  app.get('/stats', async req => businessStats(db, ctx(req).business.id, ctx(req).program.id));

  // the most active kebab eaters and the ones longest away: a visit is a stamp (not voided) or a reward
  app.get('/dashboard', async req => {
    const rows = await db.query<{
      code: string;
      stamps: number;
      redeems: number;
      last_visit: Date;
      days_away: number;
    }>(
      `with visits as (
         select e.customer_id, e.type, e.created_at from stamp_events e
          where e.program_id = $1 and e.type in ('stamp', 'redeem')
            and not exists (select 1 from stamp_events v where v.voids = e.id)
       )
       select c.code,
              count(*) filter (where v.type = 'stamp')::int as stamps,
              count(*) filter (where v.type = 'redeem')::int as redeems,
              max(v.created_at) as last_visit,
              floor(extract(epoch from now() - max(v.created_at)) / 86400)::int as days_away
         from visits v join customers c on c.id = v.customer_id
        group by c.code`,
      [ctx(req).program.id],
    );
    const row = (r: (typeof rows)[number]) => ({
      code: r.code,
      stamps: r.stamps,
      redeems: r.redeems,
      lastVisit: iso(r.last_visit),
      daysAway: r.days_away,
    });
    const byTime = (a: (typeof rows)[number], b: (typeof rows)[number]) =>
      new Date(a.last_visit).getTime() - new Date(b.last_visit).getTime();
    return {
      active: [...rows]
        .sort((a, b) => b.stamps - a.stamps || byTime(b, a))
        .slice(0, 10)
        .map(row),
      away: [...rows].sort(byTime).slice(0, 10).map(row),
    };
  });

  // ---- the images, in the places the app uses them; one of them in the till's QR code

  // an image upload: whatever the header says (a browser may send image/webp, or none) - the bytes decide (imageType)
  app.addContentTypeParser(
    /^(image\/[\w.+-]+|application\/octet-stream)$/,
    {parseAs: 'buffer', bodyLimit: 3 * 1024 * 1024},
    (req, body, done) => done(null, body),
  );

  const assetsOf = async (businessId: string) => {
    const [row] = await db.query<{qr_logo: string}>('select qr_logo from businesses where id = $1', [businessId]);
    const assets = await assetUrls(db, businessId);
    // no image in the chosen place (no logos at all): the code without a logo - "Brak logo"
    const qrLogo = row.qr_logo !== 'none' && assets[row.qr_logo as keyof typeof assets] ? row.qr_logo : 'none';
    return {assets, qrLogo};
  };

  app.get('/assets', async req => assetsOf(ctx(req).business.id));

  const kindOr404 = (kind: string) => (isAssetKind(kind) ? kind : fail(404, 'unknown-asset'));

  app.put<{Params: {kind: string}; Body: Buffer}>('/assets/:kind', {preHandler: ownerOnly}, async req => {
    const kind = kindOr404(req.params.kind);
    if (!Buffer.isBuffer(req.body)) {
      fail(415, 'not-an-image');
    }
    await saveAsset(db, ctx(req).business.id, kind, req.body);
    return assetsOf(ctx(req).business.id);
  });

  app.delete<{Params: {kind: string}}>('/assets/:kind', {preHandler: ownerOnly}, async req => {
    const kind = kindOr404(req.params.kind);
    await db.query('delete from business_assets where business_id = $1 and kind = $2', [ctx(req).business.id, kind]);
    return assetsOf(ctx(req).business.id);
  });

  app.put<{Body: {kind: string}}>(
    '/qr-logo',
    {preHandler: ownerOnly, schema: {body: object({kind: {type: 'string', enum: ['none', ...ASSET_KINDS]}})}},
    async req => {
      await db.query('update businesses set qr_logo = $2 where id = $1', [ctx(req).business.id, req.body.kind]);
      return assetsOf(ctx(req).business.id);
    },
  );

  // the till's code to print, with the chosen logo in the middle (if there is one)
  app.get<{Params: {tillId: string}}>('/tills/:tillId/qr.png', async (req, reply) => {
    const businessId = ctx(req).business.id;
    const [row] = await db.query<{secret: string}>(
      'select secret from tills where business_id = $1 and id = $2 and removed_at is null',
      [businessId, req.params.tillId],
    );
    if (!row) {
      fail(404, 'unknown-till');
    }
    const code = buildTillQr({businessId, locationId: req.params.tillId, secret: row.secret});
    const {qrLogo} = await assetsOf(businessId);
    const logo = await loadAsset(db, businessId, qrLogo);
    // the code and the logo it was drawn with: a new code (the till added again) or another logo - drawn again
    const logoKey = `${code}|${logo ? `${qrLogo}:${logo.sha256}` : 'none'}`;
    // kept: drawn again only when the logo in it changed
    const [kept] = await db.query<{logo_key: string; png: Buffer | Uint8Array}>(
      'select logo_key, png from till_qr_codes where business_id = $1 and till_id = $2',
      [businessId, req.params.tillId],
    );
    let png: Buffer | null = kept?.logo_key === logoKey ? Buffer.from(kept.png) : null;
    if (!png) {
      png = await tillQrPng(code, logo?.data ?? null);
      await db.query(
        `insert into till_qr_codes (business_id, till_id, logo_key, png) values ($1, $2, $3, $4)
         on conflict (business_id, till_id) do update
           set logo_key = excluded.logo_key, png = excluded.png, created_at = now()`,
        [businessId, req.params.tillId, logoKey, png],
      );
    }
    return reply.header('content-type', 'image/png').header('cache-control', 'no-store').send(png);
  });

  // ---- the program

  app.get('/program', async req => ({program: ctx(req).program}));

  app.put<{Body: {stampsRequired: number; rewardName: string}}>(
    '/program',
    {
      preHandler: ownerOnly,
      schema: {body: object({stampsRequired: {type: 'integer', minimum: 1, maximum: 100}, rewardName: str(100)})},
    },
    async req => {
      const {program} = ctx(req);
      await db.query('update loyalty_programs set stamps_required = $2, reward_name = $3 where id = $1', [
        program.id,
        req.body.stampsRequired,
        req.body.rewardName,
      ]);
      return {program: {...program, ...req.body}};
    },
  );

  // ---- tills

  const till = (businessId: string, r: {id: string; label: string; secret: string}) => ({
    id: r.id,
    label: r.label,
    qr: buildTillQr({businessId, locationId: r.id, secret: r.secret}),
  });

  app.get('/tills', async req => {
    const businessId = ctx(req).business.id;
    const rows = await db.query<{id: string; label: string; secret: string}>(
      'select id, label, secret from tills where business_id = $1 and removed_at is null order by created_at, id',
      [businessId],
    );
    return {tills: rows.map(r => till(businessId, r))};
  });

  app.post<{Body: {id: string; label: string}}>(
    '/tills',
    {
      preHandler: ownerOnly,
      // the id goes into the QR code: LT1:TILL:<business>:<till>
      schema: {body: object({id: {type: 'string', pattern: '^[a-z0-9-]{1,40}$'}, label: str(100)})},
    },
    async (req, reply) => {
      const businessId = ctx(req).business.id;
      // a removed till's id may be used again (its code is the same - it works again)
      const secret = newTillSecret();
      const added = await db.query(
        `insert into tills (business_id, id, label, secret) values ($1, $2, $3, $4)
         on conflict (business_id, id) do update
           set label = excluded.label, secret = excluded.secret, removed_at = null, created_at = now()
           where tills.removed_at is not null
         returning 1`,
        [businessId, req.body.id, req.body.label, secret],
      );
      if (!added.length) {
        fail(409, 'till-exists');
      }
      return reply.code(201).send({till: till(businessId, {...req.body, secret})});
    },
  );

  // removed: its QR code works no more (the scans check it); the history keeps the stamps given at it
  app.delete<{Params: {tillId: string}}>('/tills/:tillId', {preHandler: ownerOnly}, async (req, reply) => {
    const removed = await db.query(
      'update tills set removed_at = now() where business_id = $1 and id = $2 and removed_at is null returning 1',
      [ctx(req).business.id, req.params.tillId],
    );
    if (!removed.length) {
      fail(404, 'unknown-till');
    }
    return reply.code(204).send();
  });

  // ---- promotions

  type PromotionBody = {title: string; body?: string; badge?: string; validFrom: string; validTo: string};
  const promotionSchema = {
    preHandler: ownerOnly,
    schema: {
      body: object(
        {
          title: str(100),
          // not needed: the app shows the title
          body: str(1000, 0),
          badge: str(12),
          validFrom: {type: 'string', format: 'date'},
          validTo: {type: 'string', format: 'date'},
        },
        ['title', 'validFrom', 'validTo'],
      ),
    },
  };
  /** the dates right, and no other promotion of the business in them - one at a time (the app shows the one) */
  const checkDates = async (businessId: string, p: PromotionBody, id: string | null = null) => {
    if (p.validTo < p.validFrom) {
      fail(400, 'invalid-dates');
    }
    const [other] = await db.query(
      `select 1 from promotions
        where business_id = $1 and ($2::uuid is null or id <> $2::uuid) and valid_from <= $4::date and valid_to >= $3::date`,
      [businessId, id, p.validFrom, p.validTo],
    );
    if (other) {
      fail(409, 'promotion-overlap');
    }
    return [p.title, p.body ?? '', p.badge ?? null, p.validFrom, p.validTo];
  };

  app.get('/promotions', async req => {
    const rows = await db.query<PromotionRow>(
      `select ${PROMOTION_COLUMNS} from promotions where business_id = $1 order by valid_from desc, created_at desc`,
      [ctx(req).business.id],
    );
    return {promotions: rows.map(toPromotion)};
  });

  app.post<{Body: PromotionBody}>('/promotions', promotionSchema, async (req, reply) => {
    const values = await checkDates(ctx(req).business.id, req.body);
    const [row] = await db.query<PromotionRow>(
      `insert into promotions (business_id, title, body, badge, valid_from, valid_to)
       values ($1, $2, $3, $4, $5, $6) returning ${PROMOTION_COLUMNS}`,
      [ctx(req).business.id, ...values],
    );
    return reply.code(201).send({promotion: toPromotion(row)});
  });

  app.put<{Body: PromotionBody; Params: {promotionId: string}}>(
    '/promotions/:promotionId',
    promotionSchema,
    async req => {
      const id = uuidOr404(req.params.promotionId, 'unknown-promotion');
      const values = await checkDates(ctx(req).business.id, req.body, id);
      const [row] = await db.query<PromotionRow>(
        `update promotions set title = $3, body = $4, badge = $5, valid_from = $6, valid_to = $7
          where id = $1 and business_id = $2 returning ${PROMOTION_COLUMNS}`,
        [id, ctx(req).business.id, ...values],
      );
      return {promotion: toPromotion(row ?? fail(404, 'unknown-promotion'))};
    },
  );

  app.delete<{Params: {promotionId: string}}>(
    '/promotions/:promotionId',
    {preHandler: ownerOnly},
    async (req, reply) => {
      const id = uuidOr404(req.params.promotionId, 'unknown-promotion');
      const deleted = await db.query('delete from promotions where id = $1 and business_id = $2 returning 1', [
        id,
        ctx(req).business.id,
      ]);
      if (!deleted.length) {
        fail(404, 'unknown-promotion');
      }
      return reply.code(204).send();
    },
  );

  // ---- messages to the customers (campaigns)

  type CampaignRow = {id: string; title: string; body: string; recipients: number; sent_at: Date};
  const campaign = (r: CampaignRow) => ({
    id: r.id,
    title: r.title,
    body: r.body,
    recipients: r.recipients,
    sentAt: iso(r.sent_at),
  });

  app.get('/campaigns', async req => {
    const rows = await db.query<CampaignRow>(
      'select id, title, body, recipients, sent_at from campaigns where business_id = $1 order by sent_at desc',
      [ctx(req).business.id],
    );
    return {campaigns: rows.map(campaign)};
  });

  // into the inbox of each customer who agrees to marketing now and is not blocked
  app.post<{Body: {title: string; body: string}}>(
    '/campaigns',
    {preHandler: ownerOnly, schema: {body: object({title: str(100), body: str(1000)})}},
    async (req, reply) => {
      const businessId = ctx(req).business.id;
      const row = await db.transaction(async tx => {
        const [c] = await tx.query<CampaignRow>(
          `insert into campaigns (business_id, title, body, sent_by) values ($1, $2, $3, $4)
           returning id, title, body, recipients, sent_at`,
          [businessId, req.body.title, req.body.body, req.staff.id],
        );
        const sent = await tx.query(
          `insert into messages (business_id, customer_id, kind, campaign_id, title, body, sent_at)
           select $1, customer_id, 'campaign', $2, $3, $4, $5 from memberships
            where business_id = $1 and marketing_consent and blocked_at is null
           returning 1`,
          [businessId, c.id, c.title, c.body, c.sent_at],
        );
        await tx.query('update campaigns set recipients = $2 where id = $1', [c.id, sent.length]);
        return {...c, recipients: sent.length};
      });
      return reply.code(201).send({campaign: campaign(row)});
    },
  );

  // ---- the staff

  app.get('/staff', {preHandler: ownerOnly}, async req => ({
    staff: await db.query<{id: string; email: string; name: string; role: Role}>(
      `select u.id, u.email, u.name, s.role from business_staff s join staff_users u on u.id = s.user_id
        where s.business_id = $1 order by s.role, u.email`,
      [ctx(req).business.id],
    ),
  }));

  app.post<{Body: {email: string; name: string; password: string; role: Role}}>(
    '/staff',
    {
      preHandler: ownerOnly,
      schema: {
        body: object({
          email: {type: 'string', format: 'email', maxLength: 200},
          name: str(100),
          password: str(200, 8),
          role: {type: 'string', enum: ['owner', 'staff']},
        }),
      },
    },
    async (req, reply) => {
      const {email, name, password, role} = req.body;
      const passwordHash = await hashPassword(password);
      const user = await db.transaction(async tx => {
        try {
          const [u] = await tx.query<{id: string; email: string; name: string}>(
            'insert into staff_users (email, name, password_hash) values (lower($1), $2, $3) returning id, email, name',
            [email, name, passwordHash],
          );
          await tx.query('insert into business_staff (business_id, user_id, role) values ($1, $2, $3)', [
            ctx(req).business.id,
            u.id,
            role,
          ]);
          return u;
        } catch (e) {
          if (isPgError(e, UNIQUE_VIOLATION)) {
            fail(409, 'email-taken');
          }
          throw e;
        }
      });
      return reply.code(201).send({staff: {...user, role}});
    },
  );

  app.delete<{Params: {userId: string}}>('/staff/:userId', {preHandler: ownerOnly}, async (req, reply) => {
    const id = uuidOr404(req.params.userId, 'unknown-staff');
    if (id === req.staff.id) {
      fail(409, 'cannot-remove-self');
    }
    const deleted = await db.query(
      'delete from business_staff where business_id = $1 and user_id = $2 returning 1',
      [ctx(req).business.id, id],
    );
    if (!deleted.length) {
      fail(404, 'unknown-staff');
    }
    return reply.code(204).send();
  });
};
