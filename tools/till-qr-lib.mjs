// The till's QR code with the logo in the middle. The logo hides part of the code, so the code uses the highest
// error correction (H: up to ~30% of it can be lost) and the logo stays small: 22% of the side, on a white field.
// The logo is the app icon's troll (transparent around it), cut to its outline.
import QRCode from 'qrcode';
import {Jimp} from 'jimp';

import {buildTillQr} from '../packages/shared/src/qr.ts';
import {trimToContent} from './image.mjs';

const DARK = '#1E1510';
const LIGHT = '#FFFFFF';
/** the logo's side, as a part of the code's side */
const LOGO = 0.22;
/** the white field around the logo, as a part of the logo's side */
const FIELD = 0.08;

const QR_OPTIONS = {errorCorrectionLevel: 'H', margin: 2, color: {dark: DARK, light: LIGHT}};

/** the logo cut to its outline, in a square (centred) */
async function trimmedLogo(logoPath) {
  const img = trimToContent(await Jimp.read(logoPath));
  const c = img.bitmap;
  const side = Math.max(c.width, c.height);
  const square = new Jimp({width: side, height: side, color: 0x00000000});
  square.composite(img, Math.round((side - c.width) / 2), Math.round((side - c.height) / 2));
  return square;
}

export async function tillQrPng(payload, logoPath, size = 1024) {
  const qr = await Jimp.read(await QRCode.toBuffer(payload, {...QR_OPTIONS, width: size}));
  const side = qr.bitmap.width;
  const logoSide = Math.round(side * LOGO);
  const pad = Math.round(logoSide * FIELD);

  const field = new Jimp({width: logoSide + pad * 2, height: logoSide + pad * 2, color: 0xffffffff});
  const logo = await trimmedLogo(logoPath);
  logo.resize({w: logoSide, h: logoSide});
  field.composite(logo, pad, pad);

  const at = Math.round((side - field.bitmap.width) / 2);
  qr.composite(field, at, at);
  return qr.getBuffer('image/png');
}

export async function tillQrSvg(payload, logoPath) {
  const svg = await QRCode.toString(payload, {...QR_OPTIONS, type: 'svg'});
  const size = Number(svg.match(/viewBox="0 0 (\d+) \d+"/)[1]);
  const logoSide = size * LOGO;
  const pad = logoSide * FIELD;
  const at = (size - logoSide) / 2;
  const logo = (await (await trimmedLogo(logoPath)).getBuffer('image/png')).toString('base64');
  const field =
    `<rect x="${at - pad}" y="${at - pad}" width="${logoSide + pad * 2}" height="${logoSide + pad * 2}" fill="${LIGHT}"/>` +
    `<image x="${at}" y="${at}" width="${logoSide}" height="${logoSide}" href="data:image/png;base64,${logo}"/>`;
  return svg.replace('</svg>', `${field}</svg>`);
}

/** the till's code from the command line: <business> <till> <random part> - the panel's Kasy shows all three */
export function tillQrPayload([businessId, locationId, secret]) {
  if (!businessId || !locationId || !secret) {
    throw new Error('Give the business, the till and its random part, e.g.: npm run till-qr -- troll-kebab l-1 5JQPX');
  }
  return buildTillQr({businessId, locationId, secret});
}
