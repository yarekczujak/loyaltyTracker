import {randomInt} from 'node:crypto';

import {cardProgress, parseTillQr, scanOutcome} from '../shared.ts';
import type {FastifyPluginAsync} from 'fastify';

import {bearer, hashToken, newToken} from '../auth.ts';
import {
  cardEvents,
  findBusiness,
  fullCardMessage,
  iso,
  join,
  loadCard,
  lockMembership,
  sendMessage,
  type CustomerRef,
} from '../card.ts';
import {loadAsset} from '../assets.ts';
import {UNIQUE_VIOLATION, isPgError, type Db} from '../db.ts';
import {fail, uuidOr404} from '../errors.ts';

/** no 0/O, 1/I/L - the number is read out and typed in at the till */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const newCode = () => Array.from({length: 6}, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');

const TILL_CODE_BODY = {
  type: 'object',
  required: ['code'],
  properties: {code: {type: 'string', maxLength: 200}},
} as const;

type BusinessParams = {Params: {businessId: string}};

/** the till's QR code: the business and the till it names, or 400 / 404 */
async function tillOf(db: Pick<Db, 'query'>, data: string) {
  const till = parseTillQr(data) ?? fail(400, 'not-till-code');
  // an inactive contractor: its codes give nothing
  const [business] = await db.query<{active: boolean}>('select active from businesses where id = $1', [till.businessId]);
  if (business && !business.active) {
    fail(403, 'business-inactive');
  }
  const found = await findBusiness(db, till.businessId);
  const [row] = found
    ? await db.query<{secret: string}>(
        'select secret from tills where business_id = $1 and id = $2 and removed_at is null',
        [till.businessId, till.locationId],
      )
    : [];
  // the random part must be the till's own: the code of a removed (and added again) till works no more
  if (!found || !row || row.secret !== till.secret) {
    fail(404, 'unknown-till');
  }
  return {found, tillId: till.locationId};
}

/** the customer app: an anonymous account, the card, the scans of the till's code */
export const customerRoutes: FastifyPluginAsync<{db: Db}> = async (app, {db}) => {
  app.post('/customers', async (req, reply) => {
    const token = newToken();
    for (let attempt = 1; ; attempt++) {
      try {
        const [row] = await db.query<{code: string; created_at: Date}>(
          'insert into customers (code, token_hash) values ($1, $2) returning code, created_at',
          [newCode(), hashToken(token)],
        );
        return reply.code(201).send({token, customer: {id: row.code, joinedAt: iso(row.created_at)}});
      } catch (e) {
        // the number is taken (1 in ~887 million per customer) - another one
        if (!isPgError(e, UNIQUE_VIOLATION) || attempt === 5) {
          throw e;
        }
      }
    }
  });

  // the business's images - for anyone, as the app's own; the address changes with the image (?v=)
  app.get<{Params: {businessId: string; kind: string}}>('/businesses/:businessId/assets/:kind', async (req, reply) => {
    const asset = (await loadAsset(db, req.params.businessId, req.params.kind)) ?? fail(404, 'unknown-asset');
    return reply
      .header('content-type', asset.contentType)
      .header('cache-control', 'public, max-age=86400')
      .header('etag', `"${asset.sha256}"`)
      .send(asset.data);
  });

  app.register(async authed => {
    authed.addHook('preHandler', async req => {
      const token = bearer(req.headers.authorization);
      const [customer] = token
        ? await db.query<CustomerRef>('select id, code from customers where token_hash = $1', [hashToken(token)])
        : [];
      req.customer = customer ?? fail(401, 'unauthorized');
    });

    const business = async (businessId: string) =>
      (await findBusiness(db, businessId)) ?? fail(404, 'unknown-business');

    authed.get<BusinessParams>('/businesses/:businessId/card', async req => {
      const found = await business(req.params.businessId);
      await db.transaction(tx => join(tx, req.customer, found));
      return loadCard(db, req.customer, found);
    });

    authed.put<BusinessParams & {Body: {marketingConsent: boolean}}>(
      '/businesses/:businessId/consent',
      {
        schema: {
          body: {
            type: 'object',
            required: ['marketingConsent'],
            properties: {marketingConsent: {type: 'boolean'}},
          },
        },
      },
      async req => {
        const found = await business(req.params.businessId);
        await db.transaction(async tx => {
          await join(tx, req.customer, found);
          await tx.query(
            'update memberships set marketing_consent = $3 where customer_id = $1 and business_id = $2',
            [req.customer.id, found.business.id, req.body.marketingConsent],
          );
        });
        return {card: await loadCard(db, req.customer, found)};
      },
    );

    // one scan of the till's code, one stamp; on a full card - the offer of the reward instead of the 11th stamp
    authed.post<{Body: {code: string}}>('/scans', {schema: {body: TILL_CODE_BODY}}, async (req, reply) => {
      const customer = req.customer;
      const {found, outcome} = await db.transaction(async tx => {
        const {found, tillId} = await tillOf(tx, req.body.code);
        await join(tx, customer, found);
        await lockMembership(tx, customer, found.business.id);
        const events = await cardEvents(tx, found.program, customer);
        if (scanOutcome(found.program, events).kind === 'offer-redeem') {
          return {found, outcome: 'offer-redeem' as const};
        }
        await tx.query(
          "insert into stamp_events (program_id, customer_id, type, source, till_id) values ($1, $2, 'stamp', 'till', $3)",
          [found.program.id, customer.id, tillId],
        );
        if (cardProgress(found.program, await cardEvents(tx, found.program, customer)).full) {
          await sendMessage(tx, found.business.id, customer, 'card-full', fullCardMessage(found.program));
        }
        return {found, outcome: 'stamp' as const};
      });
      const card = await loadCard(db, customer, found);
      return reply.code(outcome === 'stamp' ? 201 : 200).send({outcome, card});
    });

    // the reward, at the till only: the till's code again
    authed.post<{Body: {code: string}}>('/redeems', {schema: {body: TILL_CODE_BODY}}, async (req, reply) => {
      const customer = req.customer;
      const {found, redeemedAt} = await db.transaction(async tx => {
        const {found, tillId} = await tillOf(tx, req.body.code);
        await join(tx, customer, found);
        await lockMembership(tx, customer, found.business.id);
        if (!cardProgress(found.program, await cardEvents(tx, found.program, customer)).full) {
          fail(409, 'card-not-full');
        }
        const [row] = await tx.query<{created_at: Date}>(
          `insert into stamp_events (program_id, customer_id, type, source, till_id)
           values ($1, $2, 'redeem', 'till', $3) returning created_at`,
          [found.program.id, customer.id, tillId],
        );
        return {found, redeemedAt: iso(row.created_at)};
      });
      return reply.code(201).send({redeemedAt, card: await loadCard(db, customer, found)});
    });

    // is it a working till code? - asked before a scan; nothing saved
    authed.post<{Body: {code: string}}>('/tills/check', {schema: {body: TILL_CODE_BODY}}, async req => {
      try {
        await tillOf(db, req.body.code);
        return {ok: true};
      } catch {
        return {ok: false};
      }
    });

    authed.post<{Params: {messageId: string}}>('/messages/:messageId/read', async req => {
      const id = uuidOr404(req.params.messageId, 'unknown-message');
      const [row] = await db.query<{business_id: string}>(
        `update messages set read_at = coalesce(read_at, now())
          where id = $1 and customer_id = $2 returning business_id`,
        [id, req.customer.id],
      );
      if (!row) {
        fail(404, 'unknown-message');
      }
      return {card: await loadCard(db, req.customer, await business(row.business_id))};
    });
  });
};
