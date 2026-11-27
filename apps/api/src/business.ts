import {assetUrls} from './assets.ts';
import {randomInt} from 'node:crypto';

import {hashPassword} from './auth.ts';
import {findBusiness} from './card.ts';
import {UNIQUE_VIOLATION, isPgError, type Db} from './db.ts';
import {fail} from './errors.ts';
import type {Business, BrandColors} from './shared.ts';

/** the contractor's company data - for the admin, the app does not show it */
export type Company = {
  legalName: string;
  /** NIP, digits only */
  taxId: string;
  /** the address, line 1: the street and number */
  street: string;
  /** line 2: the postal code and the city */
  postalCode: string;
  city: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  notes: string;
};

export const EMPTY_COMPANY: Company = {
  legalName: '',
  taxId: '',
  street: '',
  postalCode: '',
  city: '',
  contactName: '',
  contactEmail: '',
  contactPhone: '',
  notes: '',
};

/** a new business's colours until the admin sets its own */
export const DEFAULT_COLORS: BrandColors = {
  background: '#1E1E1E',
  surface: '#2A2A2A',
  text: '#F2F2F2',
  textMuted: '#A0A0A0',
  accent: '#E0662F',
  reward: '#4C9A52',
};

const NIP_WEIGHTS = [6, 5, 7, 2, 3, 4, 5, 6, 7];

/** "526-025-09-95" → "5260250995"; '' stays ''; a NIP with a wrong check digit: 400 */
export function normalizeTaxId(taxId: string) {
  const digits = taxId.replace(/[\s-]/g, '');
  if (digits === '') {
    return '';
  }
  const sum = NIP_WEIGHTS.reduce((s, w, i) => s + w * Number(digits[i]), 0);
  if (!/^\d{10}$/.test(digits) || sum % 11 !== Number(digits[9])) {
    fail(400, 'invalid-tax-id');
  }
  return digits;
}

/** no 0/O, 1/I/L - as the customer numbers */
const SECRET_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** a till's random part of its QR code: 5 characters */
export const newTillSecret = () =>
  Array.from({length: 5}, () => SECRET_ALPHABET[randomInt(SECRET_ALPHABET.length)]).join('');

export type NewBusiness = {
  business: Omit<Business, 'colors'> & {colors?: BrandColors};
  company?: Partial<Company>;
  program: {id: string; stampsRequired: number; rewardName: string};
  /** secret: the random part of the till's code - drawn when not given */
  tills: {id: string; label: string; secret?: string}[];
  owner?: {email: string; name: string; password: string};
};

/** the business with its program, its tills and its owner - in the transaction given: 409 on a taken id or e-mail */
export async function insertBusiness(tx: Db, {business, company = {}, program, tills, owner}: NewBusiness) {
  const c = {...EMPTY_COMPANY, ...company, taxId: normalizeTaxId(company.taxId ?? '')};
  try {
    await tx.query(
      `insert into businesses (id, name, tagline, colors, legal_name, tax_id, street, postal_code, city, contact_name,
                               contact_email, contact_phone, notes)
       values ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [
        business.id,
        business.name,
        business.tagline,
        JSON.stringify(business.colors ?? DEFAULT_COLORS),
        c.legalName,
        c.taxId,
        c.street,
        c.postalCode,
        c.city,
        c.contactName,
        c.contactEmail,
        c.contactPhone,
        c.notes,
      ],
    );
  } catch (e) {
    if (isPgError(e, UNIQUE_VIOLATION)) {
      fail(409, 'business-exists');
    }
    throw e;
  }
  await tx.query(
    'insert into loyalty_programs (id, business_id, stamps_required, reward_name) values ($1, $2, $3, $4)',
    [program.id, business.id, program.stampsRequired, program.rewardName],
  );
  for (const till of tills) {
    await tx.query('insert into tills (business_id, id, label, secret) values ($1, $2, $3, $4)', [
      business.id,
      till.id,
      till.label,
      till.secret ?? newTillSecret(),
    ]);
  }
  if (owner) {
    try {
      const [user] = await tx.query<{id: string}>(
        'insert into staff_users (email, name, password_hash) values (lower($1), $2, $3) returning id',
        [owner.email, owner.name, await hashPassword(owner.password)],
      );
      await tx.query("insert into business_staff (business_id, user_id, role) values ($1, $2, 'owner')", [
        business.id,
        user.id,
      ]);
    } catch (e) {
      if (isPgError(e, UNIQUE_VIOLATION)) {
        fail(409, 'email-taken');
      }
      throw e;
    }
  }
}

export async function businessStats(db: Pick<Db, 'query'>, businessId: string, programId: string) {
  const [row] = await db.query<{customers: number; stamps: number; voided: number; redeems: number}>(
    `select (select count(*)::int from memberships where business_id = $1) as customers,
            count(*) filter (where type = 'stamp')::int as stamps,
            count(*) filter (where type = 'void')::int as voided,
            count(*) filter (where type = 'redeem')::int as redeems
       from stamp_events where program_id = $2`,
    [businessId, programId],
  );
  return row;
}

/** a contractor as the admin sees it: the business, the company data, the program, the owners, the numbers */
export async function businessDetail(db: Pick<Db, 'query'>, businessId: string, {removed = false} = {}) {
  const found = await findBusiness(db, businessId, {removed});
  if (!found) {
    return null;
  }
  const [{active, ...company}] = await db.query<Company & {active: boolean}>(
    `select legal_name as "legalName", tax_id as "taxId", street, postal_code as "postalCode", city,
            contact_name as "contactName",
            contact_email as "contactEmail", contact_phone as "contactPhone", notes, active
       from businesses where id = $1`,
    [businessId],
  );
  const owners = await db.query<{email: string; name: string}>(
    `select u.email, u.name from business_staff s join staff_users u on u.id = s.user_id
      where s.business_id = $1 and s.role = 'owner' order by u.email`,
    [businessId],
  );
  return {
    ...found.business,
    active,
    company,
    program: found.program,
    owners,
    stats: await businessStats(db, businessId, found.program.id),
    assets: await assetUrls(db, businessId),
  };
}
