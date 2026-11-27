// Prints the till's QR code (the one at the till, shown at the payment), with the logo in the middle,
// as SVG + PNG into tools/out/.
// Usage: npm run till-qr -- <businessId> <locationId> <random part> (the panel's Kasy shows the code)
import {mkdirSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

import {tillQrPayload, tillQrPng, tillQrSvg} from './till-qr-lib.mjs';

const [businessId, locationId] = process.argv.slice(2);
const payload = tillQrPayload(process.argv.slice(2));
const logo = fileURLToPath(new URL('../apps/mobile/assets/android-icon-foreground.png', import.meta.url));
const out = new URL('./out/', import.meta.url);
mkdirSync(out, {recursive: true});

const name = `till-${businessId}-${locationId}`;
writeFileSync(new URL(`${name}.svg`, out), await tillQrSvg(payload, logo));
writeFileSync(new URL(`${name}.png`, out), await tillQrPng(payload, logo, 1024));
console.log(`${payload}\n-> tools/out/${name}.svg, tools/out/${name}.png`);
