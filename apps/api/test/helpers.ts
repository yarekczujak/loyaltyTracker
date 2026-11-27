import {after} from 'node:test';

import {PGlite} from '@electric-sql/pglite';
import type {FastifyInstance} from 'fastify';

import {buildApp} from '../src/app.ts';
import {pgDb, type Db} from '../src/db.ts';
import {migrate} from '../src/migrate.ts';
import {createBusiness} from '../src/seed.ts';
import {pgliteDb} from './pglite.ts';

export {pgliteDb};

/**
 * One database per test file, emptied before each test. PGlite (Postgres in memory) by default; with
 * TEST_DATABASE_URL a real Postgres - its schema is dropped and made again (npm run test:pg).
 */
let shared: Promise<Db> | null = null;

async function openDb() {
  const url = process.env.TEST_DATABASE_URL;
  const db = url ? pgDb(url) : pgliteDb(new PGlite());
  if (url) {
    await db.exec('drop schema if exists public cascade; create schema public;');
  }
  await migrate(db);
  return db;
}

after(async () => {
  if (shared) {
    await (await shared).close();
  }
});

export async function freshDb() {
  shared ??= openDb();
  const db = await shared;
  await db.exec('truncate businesses, customers, staff_users restart identity cascade');
  return db;
}

export const TROLL = {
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
  tills: [{id: 'lokal-1', label: 'Dębe Wielkie, ul. Skrzyneckiego 2', secret: 'K7QX2'}],
  owner: {email: 'wlasciciel@trollkebab.pl', name: 'Właściciel', password: 'tajne-haslo-1'},
};

export const TILL_QR = 'LT1:TILL:troll-kebab:lokal-1:K7QX2';

export type Api = {
  app: FastifyInstance;
  db: Db;
  call: (method: string, url: string, opts?: {token?: string; body?: unknown}) => Promise<{status: number; body: any}>;
  close: () => Promise<void>;
};

/** the API over a fresh database with Troll Kebab in it */
export async function testApi({withTroll = true} = {}): Promise<Api> {
  const db = await freshDb();
  if (withTroll) {
    await createBusiness(db, TROLL);
  }
  const app = buildApp({db});
  const call: Api['call'] = async (method, url, {token, body} = {}) => {
    const res = await app.inject({
      method: method as 'GET',
      url,
      headers: token ? {authorization: `Bearer ${token}`} : {},
      ...(body === undefined ? {} : {payload: body as object}),
    });
    return {status: res.statusCode, body: res.body ? res.json() : null};
  };
  return {
    app,
    db,
    call,
    close: () => app.close(),
  };
}

/** a new customer of the app: its token and its code */
export async function newCustomer(api: Api) {
  const res = await api.call('POST', '/app/customers');
  return {token: res.body.token as string, code: res.body.customer.id as string};
}

export async function scan(api: Api, token: string, code = TILL_QR) {
  return api.call('POST', '/app/scans', {token, body: {code}});
}

export async function stamps(api: Api, token: string, count: number) {
  for (let i = 0; i < count; i++) {
    await scan(api, token);
  }
}

export async function card(api: Api, token: string, business = 'troll-kebab') {
  return (await api.call('GET', `/app/businesses/${business}/card`, {token})).body;
}

export async function ownerLogin(api: Api) {
  const res = await api.call('POST', '/panel/login', {body: {email: TROLL.owner.email, password: TROLL.owner.password}});
  return res.body.token as string;
}
