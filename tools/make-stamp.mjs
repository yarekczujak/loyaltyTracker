// The big stamp shown when the reward is taken: the logo as a coloured ink stamp - its brown background gone,
// an ink grain all over (the troll too - it is a stamp), a few drips under the lettering and the troll; the troll
// whole. -> assets/brand/stamp.png
// The logo's troll outline is not closed (its ring closes it), so the troll's shape is taken from the app icon
// (android-icon-foreground.png), where the outline is closed and the inside filled.
// Usage: node tools/make-stamp.mjs
import {fileURLToPath} from 'node:url';
import {Jimp} from 'jimp';

import {drips, grain, random} from './ink.mjs';

const asset = name => fileURLToPath(new URL(`../apps/mobile/assets/${name}`, import.meta.url));

const BG = [32, 19, 11];
const SIZE = 800;

/**
 * Where the icon's troll is in the logo: the icon was cut from the logo at (60, 160), its troll box starts at
 * (21, 32) there, and it was scaled to 600 px high at (312, 212) on the 1024 px icon.
 */
const ICON = {originX: 60 + 21, originY: 160 + 32, scale: 600 / 736, atX: 312, atY: 212};

const logo = await Jimp.read(asset('brand/logo.jpeg'));
const icon = await Jimp.read(asset('android-icon-foreground.png'));
const L = logo.bitmap;
const I = icon.bitmap;

// 1. the logo without its background; inside the troll everything stays
const troll = new Uint8Array(L.width * L.height);
for (let y = 0; y < L.height; y++) {
  for (let x = 0; x < L.width; x++) {
    const ix = Math.round((x - ICON.originX) * ICON.scale + ICON.atX);
    const iy = Math.round((y - ICON.originY) * ICON.scale + ICON.atY);
    const i = y * L.width + x;
    if (ix >= 0 && iy >= 0 && ix < I.width && iy < I.height && I.data[(iy * I.width + ix) * 4 + 3] >= 128) {
      troll[i] = 1;
      continue;
    }
    const k = i * 4;
    const d = Math.abs(L.data[k] - BG[0]) + Math.abs(L.data[k + 1] - BG[1]) + Math.abs(L.data[k + 2] - BG[2]);
    // up to 30 is the JPEG's noise in the brown - fully transparent, no haze
    const a = Math.max(0, Math.min(255, Math.round(((d - 30) * 255) / 45)));
    // the colour without the brown mixed into the soft edges
    for (let c = 0; c < 3 && a > 0; c++) {
      L.data[k + c] = Math.max(0, Math.min(255, Math.round((L.data[k + c] - BG[c] * (1 - a / 255)) / (a / 255))));
    }
    L.data[k + 3] = a;
  }
}

// the troll's mask at the stamp's size
const mask = new Jimp({width: L.width, height: L.height, color: 0x00000000});
for (let i = 0; i < troll.length; i++) {
  mask.bitmap.data[i * 4 + 3] = troll[i] ? 255 : 0;
}
logo.resize({w: SIZE, h: SIZE});
mask.resize({w: SIZE, h: SIZE});
const inTroll = i => mask.bitmap.data[i * 4 + 3] >= 128;

// 2. ink grain all over: specks where the ink did not take, an uneven layer
const rnd = random(7);
grain(logo.bitmap, rnd);

// 3. light drips: from a few bottom edges - of the lettering, the ring and the troll; the troll's bottom edges are
// short, so more of them drip
const dripCount = drips(logo.bitmap, rnd, {
  chance: i => (inTroll(i) ? 0.06 : 0.012),
  blocked: inTroll,
});

await logo.write(asset('brand/stamp.png'));
console.log(`brand/stamp.png: ${SIZE}x${SIZE}, ${dripCount} drips`);
