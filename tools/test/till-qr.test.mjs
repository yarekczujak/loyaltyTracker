import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {Jimp} from 'jimp';
import jsQR from 'jsqr';

import {tillQrPayload, tillQrPng, tillQrSvg} from '../till-qr-lib.mjs';

const PAYLOAD = 'LT1:TILL:troll-kebab:l-1:5JQPX';
const LOGO = fileURLToPath(new URL('../../apps/mobile/assets/android-icon-foreground.png', import.meta.url));

async function decode(png) {
  const img = await Jimp.read(png);
  const {data, width, height} = img.bitmap;
  return jsQR(new Uint8ClampedArray(data), width, height)?.data;
}

/** the average colour of a square in the middle, `frac` of the side */
function centreColour(img, frac) {
  const {width, height, data} = img.bitmap;
  const s = Math.round(width * frac);
  const x0 = Math.round((width - s) / 2);
  const y0 = Math.round((height - s) / 2);
  const sum = [0, 0, 0];
  for (let y = y0; y < y0 + s; y++) {
    for (let x = x0; x < x0 + s; x++) {
      const i = (y * width + x) * 4;
      sum[0] += data[i];
      sum[1] += data[i + 1];
      sum[2] += data[i + 2];
    }
  }
  return sum.map(v => v / (s * s));
}

test('the till code with the logo still reads as the till code', async () => {
  assert.equal(await decode(await tillQrPng(PAYLOAD, LOGO)), PAYLOAD);
});

const isDark = (data, i) => data[i] + data[i + 1] + data[i + 2] < 200;

/** the troll's olive skin, e.g. (102, 105, 50) - not the cream outline (234, 215, 182) */
const isGreen = (data, i) => data[i + 1] > data[i + 2] + 40 && data[i + 1] >= data[i] - 5 && data[i + 1] > 70;

test('the troll sits in the middle of the PNG code, in colour on white - no brown square', async () => {
  const qr = await Jimp.read(await tillQrPng(PAYLOAD, LOGO, 1024));
  const {width, data} = qr.bitmap;
  const logoSide = Math.round(width * 0.22);
  const at = Math.round((width - logoSide) / 2);
  // the corners of the logo's square are white: the troll's outline is not square
  for (const [x, y] of [[at + 3, at + 3], [at + logoSide - 4, at + 3], [at + 3, at + logoSide - 4]]) {
    assert.ok(!isDark(data, (y * width + x) * 4), `(${x}, ${y}) is dark`);
  }
  // in colour: a good part of the square is the troll's green
  let green = 0;
  for (let y = at; y < at + logoSide; y++) {
    for (let x = at; x < at + logoSide; x++) {
      green += isGreen(data, (y * width + x) * 4) ? 1 : 0;
    }
  }
  const share = green / (logoSide * logoSide);
  assert.ok(share > 0.1, `green share ${share}`);
});

test('the SVG code carries the logo, centred', async () => {
  const svg = await tillQrSvg(PAYLOAD, LOGO);
  const size = Number(svg.match(/viewBox="0 0 (\d+) \d+"/)[1]);
  const img = svg.match(/<image [^>]*x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"[^>]*href="data:image\/png;base64,/);
  assert.ok(img, 'no embedded logo');
  const [x, y, w, h] = img.slice(1).map(Number);
  assert.ok(Math.abs(x + w / 2 - size / 2) < 0.01);
  assert.ok(Math.abs(y + h / 2 - size / 2) < 0.01);
});

test("the code from the business, the till and its random part (the panel's Kasy shows it)", () => {
  assert.equal(tillQrPayload(['troll-kebab', 'l-1', '5JQPX']), 'LT1:TILL:troll-kebab:l-1:5JQPX');
});

test('without the random part: no code - the server takes none without it', () => {
  assert.throws(() => tillQrPayload(['troll-kebab', 'l-1']), /random part/);
  assert.throws(() => tillQrPayload([]), /random part/);
});
