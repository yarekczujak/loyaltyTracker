import {pgDb} from './db.ts';
import {migrate} from './migrate.ts';
import {createAdmin, seedTrollKebab} from './seed.ts';

/**
 * npm run seed: the admin of the panel (ADMIN_EMAIL, ADMIN_PASSWORD) and Troll Kebab, with its owner if
 * OWNER_EMAIL and OWNER_PASSWORD are set. Run again: nothing changes, the passwords stay.
 */
const {DATABASE_URL, ADMIN_EMAIL, ADMIN_PASSWORD, OWNER_EMAIL, OWNER_PASSWORD} = process.env;
const strong = (password: string | undefined) => (password?.length ?? 0) >= 8;
if (!DATABASE_URL || !ADMIN_EMAIL || !strong(ADMIN_PASSWORD) || (OWNER_EMAIL && !strong(OWNER_PASSWORD))) {
  console.error('Set DATABASE_URL, ADMIN_EMAIL and ADMIN_PASSWORD (8 characters at least); OWNER_* are optional');
  process.exit(1);
}

const db = pgDb(DATABASE_URL);
await migrate(db);
await createAdmin(db, {email: ADMIN_EMAIL, name: 'Admin', password: ADMIN_PASSWORD!});
await seedTrollKebab(db, OWNER_EMAIL ? {email: OWNER_EMAIL, password: OWNER_PASSWORD!} : undefined);
await db.close();
console.log(`The admin logs in as ${ADMIN_EMAIL.toLowerCase()}; Troll Kebab is in`);
