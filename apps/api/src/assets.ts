import {createHash} from 'node:crypto';

import {Jimp} from 'jimp';
import QRCode from 'qrcode';

import type {Db} from './db.ts';
import {fail} from './errors.ts';

/** the places a business's image goes: in the customer app, and 'qr' - in the till's QR code only */
export const ASSET_KINDS = ['logo', 'scan', 'stamp', 'stamp-small', 'qr'] as const;
/** the ones the app shows */
export const APP_ASSET_KINDS: readonly string[] = ['logo', 'scan', 'stamp', 'stamp-small'];
export type AssetKind = (typeof ASSET_KINDS)[number];

export const isAssetKind = (kind: string): kind is AssetKind => (ASSET_KINDS as readonly string[]).includes(kind);

/** PNG or JPEG, by the first bytes - whatever the header says */
export function imageType(data: Buffer) {
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png';
  }
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
    return 'image/jpeg';
  }
  return fail(400, 'not-an-image');
}

export async function saveAsset(db: Pick<Db, 'query'>, businessId: string, kind: AssetKind, data: Buffer) {
  const contentType = imageType(data);
  const sha256 = createHash('sha256').update(data).digest('hex');
  await db.query(
    `insert into business_assets (business_id, kind, content_type, data, sha256) values ($1, $2, $3, $4, $5)
     on conflict (business_id, kind) do update
       set content_type = excluded.content_type, data = excluded.data, sha256 = excluded.sha256, updated_at = now()`,
    [businessId, kind, contentType, data, sha256],
  );
}

/** the addresses of the business's images; a new image, a new address (?v=) - the phones do not keep the old one */
export async function assetUrls(db: Pick<Db, 'query'>, businessId: string) {
  const rows = await db.query<{kind: AssetKind; sha256: string}>(
    'select kind, sha256 from business_assets where business_id = $1 order by kind',
    [businessId],
  );
  return Object.fromEntries(
    rows.map(r => [r.kind, `/app/businesses/${businessId}/assets/${r.kind}?v=${r.sha256.slice(0, 12)}`]),
  ) as Partial<Record<AssetKind, string>>;
}

export async function loadAsset(db: Pick<Db, 'query'>, businessId: string, kind: string) {
  const [row] = await db.query<{content_type: string; data: Buffer | Uint8Array; sha256: string}>(
    'select content_type, data, sha256 from business_assets where business_id = $1 and kind = $2',
    [businessId, kind],
  );
  return row ? {contentType: row.content_type, data: Buffer.from(row.data), sha256: row.sha256} : null;
}

// ---- the till's QR code with a logo in the middle (as tools/till-qr-lib.mjs: the printed one)

const DARK = '#1E1510';
/** the logo's side, as a part of the code's side - the code's error correction (H) takes ~30% lost */
const LOGO = 0.22;
/** the white field around the logo, as a part of the logo's side */
const FIELD = 0.08;

/** the logo cut to its opaque content, centred in a square */
async function squareLogo(data: Buffer) {
  const img = await Jimp.read(data);
  const {width, height, data: px} = img.bitmap;
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (px[(y * width + x) * 4 + 3] > 0) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
    }
  }
  if (x1 >= x0) {
    img.crop({x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1});
  }
  const side = Math.max(img.bitmap.width, img.bitmap.height);
  const square = new Jimp({width: side, height: side, color: 0x00000000});
  square.composite(img, Math.round((side - img.bitmap.width) / 2), Math.round((side - img.bitmap.height) / 2));
  return square;
}

export async function tillQrPng(payload: string, logo: Buffer | null, size = 1024) {
  const code = await QRCode.toBuffer(payload, {
    errorCorrectionLevel: 'H',
    margin: 2,
    width: size,
    color: {dark: DARK, light: '#FFFFFF'},
  });
  if (!logo) {
    return code;
  }
  const qr = await Jimp.read(code);
  const side = qr.bitmap.width;
  const logoSide = Math.round(side * LOGO);
  const pad = Math.round(logoSide * FIELD);
  const field = new Jimp({width: logoSide + pad * 2, height: logoSide + pad * 2, color: 0xffffffff});
  const square = await squareLogo(logo);
  square.resize({w: logoSide, h: logoSide});
  field.composite(square, pad, pad);
  const at = Math.round((side - field.bitmap.width) / 2);
  qr.composite(field, at, at);
  return qr.getBuffer('image/png');
}
