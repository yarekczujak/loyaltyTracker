// The stamp the card is stamped with: the app's monochrome troll (android-icon-monochrome.png) as an ink stamp -
// grain all over, a few light drips under it. -> assets/brand/stamp-small.png (256 px, square)
// Usage: node tools/make-card-stamp.mjs
import {fileURLToPath} from 'node:url';
import {Jimp} from 'jimp';

import {trimToContent} from './image.mjs';
import {drips, grain, random} from './ink.mjs';

const asset = name => fileURLToPath(new URL(`../apps/mobile/assets/${name}`, import.meta.url));

const SIZE = 256;
/** the troll's height; the space under it is for the drips */
const TROLL = 220;
const TOP = 8;

const troll = await Jimp.read(asset('android-icon-monochrome.png'));
trimToContent(troll);
troll.resize({h: TROLL, w: Math.round((troll.bitmap.width * TROLL) / troll.bitmap.height)});

const stamp = new Jimp({width: SIZE, height: SIZE, color: 0x00000000});
stamp.composite(troll, Math.round((SIZE - troll.bitmap.width) / 2), TOP);

const rnd = random(11);
grain(stamp.bitmap, rnd, {fineCell: 2, coarseCell: 24});
const count = drips(stamp.bitmap, rnd, {chance: () => 0.08, minLength: 10, extraLength: 12, maxWidth: 1});

await stamp.write(asset('brand/stamp-small.png'));
console.log(`brand/stamp-small.png: ${SIZE}x${SIZE}, ${count} drips`);
