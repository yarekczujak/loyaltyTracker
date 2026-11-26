import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {Jimp} from 'jimp';

import {opaqueBox} from '../image.mjs';

const FOREGROUND = fileURLToPath(new URL('../../apps/mobile/assets/android-icon-foreground.png', import.meta.url));

const pixel = (img, x, y) => {
  const i = (y * img.bitmap.width + x) * 4;
  return [...img.bitmap.data.slice(i, i + 4)];
};

test('the troll icon: transparent outside the troll outline', async () => {
  const img = await Jimp.read(FOREGROUND);
  const {width, height} = img.bitmap;
  for (const [x, y] of [[5, 5], [width - 6, 5], [5, height - 6], [width - 6, height - 6]]) {
    assert.equal(pixel(img, x, y)[3], 0, `(${x}, ${y})`);
  }
});

test('the troll icon: no hole inside the troll - its dark lines are solid, nothing shows through', async () => {
  const img = await Jimp.read(FOREGROUND);
  const [r, g, b, a] = pixel(img, 588, 512); // in the mouth
  assert.equal(a, 255);
  assert.ok(r + g + b < 100, `mouth colour ${[r, g, b]}`);
});

const MONOCHROME = fileURLToPath(new URL('../../apps/mobile/assets/android-icon-monochrome.png', import.meta.url));

test('the monochrome troll: transparent outside the troll outline', async () => {
  const img = await Jimp.read(MONOCHROME);
  const {width, height} = img.bitmap;
  for (const [x, y] of [[5, 5], [width - 6, 5], [5, height - 6], [width - 6, height - 6]]) {
    assert.equal(pixel(img, x, y)[3], 0, `(${x}, ${y})`);
  }
});

test('the monochrome troll: the white is solid white, the holes inside are solid black', async () => {
  const img = await Jimp.read(MONOCHROME);
  assert.deepEqual(pixel(img, 530, 470), [255, 255, 255, 255]); // the face
  assert.deepEqual(pixel(img, 588, 512), [0, 0, 0, 255]); // in the mouth
});

test('the monochrome troll: its outline is closed in white where the logo ring was', async () => {
  const img = await Jimp.read(MONOCHROME);
  for (const [x, y] of [[545, 660], [535, 705], [520, 750]]) {
    assert.deepEqual(pixel(img, x, y), [255, 255, 255, 255], `(${x}, ${y})`);
  }
});

const TROLL = fileURLToPath(new URL('../../apps/mobile/assets/brand/troll.png', import.meta.url));

test('the troll for the camera screen: the icon troll without the icon margin', async () => {
  const troll = await Jimp.read(TROLL);
  const icon = await Jimp.read(FOREGROUND);
  const box = opaqueBox(icon.bitmap);
  assert.equal(troll.bitmap.width, box.x1 - box.x0 + 1);
  assert.equal(troll.bitmap.height, box.y1 - box.y0 + 1);
  assert.deepEqual(opaqueBox(troll.bitmap), {x0: 0, y0: 0, x1: troll.bitmap.width - 1, y1: troll.bitmap.height - 1});
  assert.deepEqual(pixel(troll, 588 - box.x0, 512 - box.y0), pixel(icon, 588, 512));
});

const STAMP = fileURLToPath(new URL('../../apps/mobile/assets/brand/stamp.png', import.meta.url));
/** stamp.png is the 1181 px logo at 800 px */
const S = 800 / 1181;
const at = (img, x, y) => pixel(img, Math.round(x * S), Math.round(y * S));

test('the stamp: the logo without its brown background - around it, inside the ring, inside the letters', async () => {
  const img = await Jimp.read(STAMP);
  assert.equal(img.bitmap.width, 800);
  for (const [x, y] of [[5, 5], [1175, 1175], [760, 390], [700, 920], [780, 515]]) {
    assert.equal(at(img, x, y)[3], 0, `logo (${x}, ${y})`);
  }
});

/** the mean colour and alpha of a box given in logo pixels */
function meanIn(img, x0, y0, x1, y1) {
  const sum = [0, 0, 0, 0];
  let n = 0;
  for (let y = Math.round(y0 * S); y < Math.round(y1 * S); y++) {
    for (let x = Math.round(x0 * S); x < Math.round(x1 * S); x++) {
      pixel(img, x, y).forEach((v, c) => (sum[c] += v));
      n++;
    }
  }
  return sum.map(v => v / n);
}

test('the stamp: the troll is whole - its dark lines stay inked, it is not cut out like the background', async () => {
  const img = await Jimp.read(STAMP);
  const [r, g, b, a] = meanIn(img, 420, 560, 432, 572); // in the mouth, all dark in the logo
  assert.ok(a > 120, `mouth alpha ${a}`);
  assert.ok(r + g + b < 120, `mouth ${[r, g, b]}`);
});

test('the stamp: the troll has the same ink grain as the rest - it is a stamp too', async () => {
  const img = await Jimp.read(STAMP);
  let inked = 0;
  let partly = 0;
  // the face
  for (let y = Math.round(330 * S); y < Math.round(600 * S); y++) {
    for (let x = Math.round(300 * S); x < Math.round(520 * S); x++) {
      const a = pixel(img, x, y)[3];
      if (a > 0) {
        inked++;
        partly += a < 200 ? 1 : 0;
      }
    }
  }
  const share = partly / inked;
  assert.ok(share > 0.25 && share < 0.6, `partly inked share ${share}`);
});

test('the stamp: in colour - the cream "TROLL", the orange "KEBAB"', async () => {
  const img = await Jimp.read(STAMP);
  const t = at(img, 612, 560);
  const k = at(img, 700, 700);
  assert.ok(t[3] > 200 && t[0] > 180 && t[1] > 160, `T ${t}`);
  assert.ok(k[3] > 200 && k[0] > 170 && k[1] < 130, `K ${k}`);
});

test('the stamp: ink grain - some of the lettering is only partly inked', async () => {
  const img = await Jimp.read(STAMP);
  let inked = 0;
  let partly = 0;
  for (let y = Math.round(430 * S); y < Math.round(600 * S); y++) {
    for (let x = Math.round(585 * S); x < Math.round(1045 * S); x++) {
      const a = pixel(img, x, y)[3];
      if (a > 0) {
        inked++;
        partly += a < 200 ? 1 : 0;
      }
    }
  }
  const share = partly / inked;
  assert.ok(share > 0.25 && share < 0.6, `partly inked share ${share}`);
});

/** the share of clearly inked pixels (alpha > 40) in a box given in logo pixels */
async function inkIn(x0, y0, x1, y1) {
  const img = await Jimp.read(STAMP);
  let ink = 0;
  let all = 0;
  for (let y = Math.round(y0 * S); y < Math.round(y1 * S); y++) {
    for (let x = Math.round(x0 * S); x < Math.round(x1 * S); x++) {
      all++;
      ink += pixel(img, x, y)[3] > 40 ? 1 : 0;
    }
  }
  return ink / all;
}

test('the stamp: the brown background is gone completely - no faint haze left from the JPEG', async () => {
  const img = await Jimp.read(STAMP);
  // places where nothing is drawn and nothing runs down
  for (const [x0, y0, x1, y1] of [[20, 20, 160, 160], [700, 360, 820, 410], [1000, 1000, 1160, 1160]]) {
    for (let y = Math.round(y0 * S); y < Math.round(y1 * S); y++) {
      for (let x = Math.round(x0 * S); x < Math.round(x1 * S); x++) {
        const a = pixel(img, x, y)[3];
        assert.equal(a, 0, `logo (${Math.round(x / S)}, ${Math.round(y / S)}): alpha ${a}`);
      }
    }
  }
});

test('the stamp: light drips run down under "KEBAB" (empty there in the logo)', async () => {
  const share = await inkIn(600, 868, 1000, 890);
  assert.ok(share > 0, 'no drips');
  assert.ok(share < 0.15, `too much: ${share}`);
});

test('the stamp: light drips run down under the troll too (empty there in the logo)', async () => {
  const share = await inkIn(180, 930, 340, 965);
  assert.ok(share > 0, 'no drips');
  assert.ok(share < 0.15, `too much: ${share}`);
});

const SMALL = fileURLToPath(new URL('../../apps/mobile/assets/brand/stamp-small.png', import.meta.url));

/** the share of partly inked pixels (0 < alpha < 200) among the inked ones, in a box */
function grainIn(img, x0, y0, x1, y1) {
  let inked = 0;
  let partly = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const a = pixel(img, x, y)[3];
      if (a > 0) {
        inked++;
        partly += a < 200 ? 1 : 0;
      }
    }
  }
  return partly / inked;
}

test('the card stamp: the monochrome troll, square, on nothing', async () => {
  const img = await Jimp.read(SMALL);
  assert.equal(img.bitmap.width, 256);
  assert.equal(img.bitmap.height, 256);
  for (const [x, y] of [[1, 1], [254, 1], [1, 254], [254, 254]]) {
    assert.equal(pixel(img, x, y)[3], 0, `(${x}, ${y})`);
  }
  // only white, black and the greys between - it is the monochrome troll
  for (let y = 0; y < 256; y += 3) {
    for (let x = 0; x < 256; x += 3) {
      const [r, g, b, a] = pixel(img, x, y);
      if (a > 0) {
        assert.ok(Math.abs(r - g) < 12 && Math.abs(g - b) < 12, `(${x}, ${y}) ${[r, g, b]}`);
      }
    }
  }
});

test('the card stamp: ink grain all over the troll', async () => {
  const img = await Jimp.read(SMALL);
  const share = grainIn(img, 70, 40, 186, 200);
  assert.ok(share > 0.15 && share < 0.6, `partly inked share ${share}`);
});

test('the card stamp: light drips under the troll', async () => {
  const img = await Jimp.read(SMALL);
  // the troll ends above this band; only drips reach into it
  let ink = 0;
  let all = 0;
  for (let y = 236; y < 252; y++) {
    for (let x = 0; x < 256; x++) {
      all++;
      ink += pixel(img, x, y)[3] > 40 ? 1 : 0;
    }
  }
  assert.ok(ink > 0, 'no drips');
  assert.ok(ink / all < 0.15, `too much: ${ink / all}`);
});
