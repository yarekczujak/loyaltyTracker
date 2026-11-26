// The troll for the camera screen: the app icon's troll (android-icon-foreground.png) without the icon's margin
// (the margin is the adaptive icon's safe zone - on a screen it only makes the troll small).
// Usage: node tools/trim-troll.mjs
import {fileURLToPath} from 'node:url';
import {Jimp} from 'jimp';

import {trimToContent} from './image.mjs';

const asset = name => fileURLToPath(new URL(`../apps/mobile/assets/${name}`, import.meta.url));

const img = await Jimp.read(asset('android-icon-foreground.png'));
trimToContent(img);
await img.write(asset('brand/troll.png'));
console.log(`brand/troll.png: ${img.bitmap.width}x${img.bitmap.height}`);
