import type {FastifyPluginAsync} from 'fastify';

import {businessDetail, insertBusiness, normalizeTaxId, type Company} from '../business.ts';
import type {Db} from '../db.ts';
import {fail} from '../errors.ts';
import type {BrandColors} from '../shared.ts';

const str = (maxLength: number, minLength = 1) => ({type: 'string', minLength, maxLength}) as const;
const SLUG = {type: 'string', pattern: '^[a-z0-9-]{1,40}$'} as const;
const COLOR = {type: 'string', pattern: '^#[0-9A-Fa-f]{6}$'} as const;
const COLOR_KEYS = ['background', 'surface', 'text', 'textMuted', 'accent', 'reward'];

const COLORS = {
  type: 'object',
  required: COLOR_KEYS,
  properties: Object.fromEntries(COLOR_KEYS.map(k => [k, COLOR])),
  additionalProperties: false,
} as const;

const COMPANY = {
  type: 'object',
  properties: {
    legalName: str(200, 0),
    taxId: str(20, 0),
    street: str(200, 0),
    postalCode: str(10, 0),
    city: str(100, 0),
    contactName: str(100, 0),
    contactEmail: str(200, 0),
    contactPhone: str(40, 0),
    notes: str(2000, 0),
  },
  additionalProperties: false,
} as const;

type NewContractor = {
  id: string;
  name: string;
  tagline?: string;
  colors?: BrandColors;
  company?: Partial<Company>;
  program?: {stampsRequired: number; rewardName: string};
  till: {id: string; label: string};
  owner?: {email: string; name: string; password: string};
};

type ContractorChange = {
  name?: string;
  tagline?: string;
  colors?: BrandColors;
  company?: Partial<Company>;
  active?: boolean;
};

/** the admin of the whole system: the contractors (the businesses) - in each of them all the owner can, too */
export const adminRoutes: FastifyPluginAsync<{db: Db}> = async (app, {db}) => {
  app.addHook('preHandler', async req => {
    if (!req.staff.isAdmin) {
      fail(403, 'forbidden');
    }
  });

  const detailOr404 = async (id: string) => (await businessDetail(db, id)) ?? fail(404, 'unknown-business');

  app.get('/businesses', async () => {
    const ids = await db.query<{id: string}>("select id from businesses where is_deleted = 'N' order by name");
    return {businesses: await Promise.all(ids.map(({id}) => detailOr404(id)))};
  });

  app.get<{Params: {businessId: string}}>('/businesses/:businessId', async req => ({
    business: await detailOr404(req.params.businessId),
  }));

  app.post<{Body: NewContractor}>(
    '/businesses',
    {
      schema: {
        body: {
          type: 'object',
          required: ['id', 'name', 'till'],
          additionalProperties: false,
          properties: {
            id: SLUG,
            name: str(100),
            tagline: str(100, 0),
            colors: COLORS,
            company: COMPANY,
            program: {
              type: 'object',
              required: ['stampsRequired', 'rewardName'],
              properties: {stampsRequired: {type: 'integer', minimum: 1, maximum: 100}, rewardName: str(100)},
            },
            till: {type: 'object', required: ['id', 'label'], properties: {id: SLUG, label: str(100)}},
            owner: {
              type: 'object',
              required: ['email', 'name', 'password'],
              properties: {email: {type: 'string', format: 'email'}, name: str(100), password: str(200, 8)},
            },
          },
        },
      },
    },
    async (req, reply) => {
      const b = req.body;
      await db.transaction(tx =>
        insertBusiness(tx, {
          business: {id: b.id, name: b.name, tagline: b.tagline ?? '', colors: b.colors},
          company: b.company,
          // not given: 10 stamps, as the app has them
          program: {id: `${b.id}-stamps`, ...(b.program ?? {stampsRequired: 10, rewardName: ''})},
          tills: [b.till],
          owner: b.owner,
        }),
      );
      return reply.code(201).send({business: await detailOr404(b.id)});
    },
  );

  app.put<{Params: {businessId: string}; Body: ContractorChange}>(
    '/businesses/:businessId',
    {
      schema: {
        body: {
          type: 'object',
          additionalProperties: false,
          properties: {name: str(100), tagline: str(100, 0), colors: COLORS, company: COMPANY, active: {type: 'boolean'}},
        },
      },
    },
    async req => {
      const current = await detailOr404(req.params.businessId);
      const {name = current.name, tagline = current.tagline, colors = current.colors, active = current.active} = req.body;
      const c = {...current.company, ...req.body.company};
      c.taxId = normalizeTaxId(c.taxId);
      await db.query(
        `update businesses set name = $2, tagline = $3, colors = $4::jsonb, legal_name = $5, tax_id = $6,
                street = $7, postal_code = $8, city = $9, contact_name = $10, contact_email = $11, contact_phone = $12,
                notes = $13, active = $14
          where id = $1`,
        [
          current.id,
          name,
          tagline,
          JSON.stringify(colors),
          c.legalName,
          c.taxId,
          c.street,
          c.postalCode,
          c.city,
          c.contactName,
          c.contactEmail,
          c.contactPhone,
          c.notes,
          active,
        ],
      );
      return {business: await detailOr404(current.id)};
    },
  );

  // removed softly: is_deleted = 'Y' - its data stays in the database, it is gone for the panel, the app, the scans
  app.delete<{Params: {businessId: string}}>('/businesses/:businessId', async (req, reply) => {
    const removed = await db.query(
      "update businesses set is_deleted = 'Y' where id = $1 and is_deleted = 'N' returning 1",
      [req.params.businessId],
    );
    if (!removed.length) {
      fail(404, 'unknown-business');
    }
    return reply.code(204).send();
  });

  // the removed ones (is_deleted = 'Y'): to bring back
  // the same data as the list of contractors
  app.get('/businesses/deleted', async () => {
    const ids = await db.query<{id: string}>("select id from businesses where is_deleted = 'Y' order by name");
    return {businesses: await Promise.all(ids.map(({id}) => businessDetail(db, id, {removed: true})))};
  });

  app.post<{Params: {businessId: string}}>('/businesses/:businessId/undelete', async req => {
    const back = await db.query(
      "update businesses set is_deleted = 'N' where id = $1 and is_deleted = 'Y' returning 1",
      [req.params.businessId],
    );
    if (!back.length) {
      fail(404, 'unknown-business');
    }
    return {business: await detailOr404(req.params.businessId)};
  });
};
