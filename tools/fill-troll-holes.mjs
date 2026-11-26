// The app icon's trolls (android-icon-foreground.png, android-icon-monochrome.png) had their dark lines cut out
// together with the background, so the camera showed through the eyes and mouth. This fills every hole inside the
// troll's outline - the colour one with the logo's line colour, the monochrome one with black; what is outside the
// outline stays transparent. Safe to run again.
// Usage: node tools/fill-troll-holes.mjs
import {fileURLToPath} from 'node:url';
import {Jimp} from 'jimp';

/** the logo's dark lines (and its background) */
export const LINE = [0x20, 0x13, 0x0b];
export const BLACK = [0, 0, 0];
export const WHITE = [255, 255, 255];

/**
 * In the logo, the logo's ring is the troll's outline under the chin and around the neck; the icon has no ring, so
 * the outline is open there. This line closes it for the fill only - it is not drawn.
 */
export const OPEN_OUTLINE = [
  [561, 626],
  [545, 660],
  [535, 705],
  [520, 750],
  [510, 782],
];

/** the pixels of a polyline, `width` thick */
function rasterize(points, width, imgWidth, imgHeight) {
  const out = new Uint8Array(imgWidth * imgHeight);
  const r = Math.ceil(width / 2);
  for (let p = 0; p < points.length - 1; p++) {
    const [x0, y0] = points[p];
    const [x1, y1] = points[p + 1];
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2);
    for (let s = 0; s <= steps; s++) {
      const x = Math.round(x0 + ((x1 - x0) * s) / steps);
      const y = Math.round(y0 + ((y1 - y0) * s) / steps);
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < imgWidth && yy < imgHeight) {
            out[yy * imgWidth + xx] = 1;
          }
        }
      }
    }
  }
  return out;
}

/** the troll's outline is this thick (at the icon's 1024 px) */
const OUTLINE_WIDTH = 11;

/** `outline`: also draw the closing line in this colour, so the outline is whole */
export async function fillTrollHoles(path, fill = LINE, {closing = OPEN_OUTLINE, outline} = {}) {
  const img = await Jimp.read(path);
  const {width, height, data} = img.bitmap;
  const alpha = i => data[i * 4 + 3];
  const barrier = rasterize(closing, 3, width, height);

  // outside: the transparent area reachable from the image's edges without crossing the troll's outline
  const outside = new Uint8Array(width * height);
  const queue = [];
  const visit = i => {
    if (!outside[i] && !barrier[i] && alpha(i) < 128) {
      outside[i] = 1;
      queue.push(i);
    }
  };
  for (let x = 0; x < width; x++) {
    visit(x);
    visit((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    visit(y * width);
    visit(y * width + width - 1);
  }
  while (queue.length) {
    const i = queue.pop();
    const x = i % width;
    if (x > 0) visit(i - 1);
    if (x < width - 1) visit(i + 1);
    if (i >= width) visit(i - width);
    if (i < width * (height - 1)) visit(i + width);
  }

  // inside: whatever is not fully opaque goes onto the fill colour
  for (let i = 0; i < width * height; i++) {
    const a = alpha(i);
    if (outside[i] || a === 255) {
      continue;
    }
    const k = i * 4;
    for (let c = 0; c < 3; c++) {
      data[k + c] = Math.round((data[k + c] * a + fill[c] * (255 - a)) / 255);
    }
    data[k + 3] = 255;
  }

  if (outline) {
    const stroke = rasterize(closing, OUTLINE_WIDTH, width, height);
    for (let i = 0; i < width * height; i++) {
      if (stroke[i]) {
        data.set([...outline, 255], i * 4);
      }
    }
  }
  await img.write(path);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const asset = name => fileURLToPath(new URL(`../apps/mobile/assets/${name}`, import.meta.url));
  for (const [name, fill, outline] of [
    ['android-icon-foreground.png', LINE, undefined],
    ['android-icon-monochrome.png', BLACK, WHITE],
  ]) {
    await fillTrollHoles(asset(name), fill, {outline});
    console.log(`filled: ${name}`);
  }
}
