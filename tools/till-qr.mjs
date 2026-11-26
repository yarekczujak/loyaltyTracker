// Prints the till's QR code (the one at the till, shown at the payment), with the logo in the middle,
// as SVG + PNG into tools/out/.
// Usage: npm run till-qr [-- <businessId> <locationId>]
import {mkdirSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

import {buildTillQr} from '../packages/shared/src/qr.ts';
import {tillQrPng, tillQrSvg} from './till-qr-lib.mjs';

const [businessId = 'troll-kebab', locationId = 'lokal-1'] = process.argv.slice(2);
const payload = buildTillQr({businessId, locationId});
const logo = fileURLToPath(new URL('../apps/mobile/assets/android-icon-foreground.png', import.meta.url));
const out = new URL('./out/', import.meta.url);
mkdirSync(out, {recursive: true});

const name = `till-${businessId}-${locationId}`;
writeFileSync(new URL(`${name}.svg`, out), await tillQrSvg(payload, logo));
writeFileSync(new URL(`${name}.png`, out), await tillQrPng(payload, logo, 1024));
console.log(`${payload}\n-> tools/out/${name}.svg, tools/out/${name}.png`);
