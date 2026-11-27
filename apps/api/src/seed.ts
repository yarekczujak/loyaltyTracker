import {hashPassword} from './auth.ts';
import {insertBusiness, type NewBusiness} from './business.ts';
import type {Db} from './db.ts';

export type {NewBusiness};

/** a business, unless it is there already - so the seed can run again */
export async function createBusiness(db: Db, spec: NewBusiness) {
  await db.transaction(async tx => {
    if ((await tx.query('select 1 from businesses where id = $1', [spec.business.id])).length) {
      return;
    }
    await insertBusiness(tx, spec);
  });
}

/** the admin of the whole system; an account that is there already becomes the admin, its password stays */
export async function createAdmin(db: Db, {email, name, password}: {email: string; name: string; password: string}) {
  await db.query(
    `insert into staff_users (email, name, password_hash, is_admin) values (lower($1), $2, $3, true)
     on conflict (email) do update set is_admin = true`,
    [email, name, await hashPassword(password)],
  );
}

/** the first client - the same as the app shows now (apps/mobile/src/data/mock.ts) */
export const TROLL_KEBAB: NewBusiness = {
  business: {
    id: 'troll-kebab',
    name: 'Troll Kebab',
    tagline: 'Siła smaku!',
    colors: {
      background: '#1E1510',
      surface: '#2B1F18',
      text: '#EAD9AC',
      textMuted: '#A8987A',
      accent: '#D4622F',
      reward: '#6E8B3D',
    },
  },
  program: {id: 'troll-kebab-stamps', stampsRequired: 10, rewardName: 'mały lawasz'},
  // its code gets a random part (LT1:TILL:troll-kebab:lokal-1:XXXXX) - printed from the panel
  tills: [{id: 'lokal-1', label: 'Dębe Wielkie, ul. Skrzyneckiego 2'}],
};

/** Troll Kebab, with its owner if given; `tillSecret`: the till code's random part (tests), drawn if not given */
export function seedTrollKebab(db: Db, owner?: {email: string; password: string}, {tillSecret}: {tillSecret?: string} = {}) {
  return createBusiness(db, {
    ...TROLL_KEBAB,
    tills: TROLL_KEBAB.tills.map(t => ({...t, ...(tillSecret ? {secret: tillSecret} : {})})),
    ...(owner ? {owner: {...owner, name: 'Właściciel'}} : {}),
  });
}
