// The ink stamp look, shared by the stamps' generators: a seeded random, value noise, the grain and the drips.

/** a small seeded random generator (mulberry32), so a stamp is the same on every run */
export function random(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** smooth value noise in 0..1, `cell` px per grid step */
export function noise(width, height, cell, rnd) {
  const gw = Math.ceil(width / cell) + 2;
  const gh = Math.ceil(height / cell) + 2;
  const grid = Float32Array.from({length: gw * gh}, rnd);
  const out = new Float32Array(width * height);
  const smooth = t => t * t * (3 - 2 * t);
  for (let y = 0; y < height; y++) {
    const gy = Math.floor(y / cell);
    const fy = smooth(y / cell - gy);
    for (let x = 0; x < width; x++) {
      const gx = Math.floor(x / cell);
      const fx = smooth(x / cell - gx);
      const v00 = grid[gy * gw + gx];
      const v10 = grid[gy * gw + gx + 1];
      const v01 = grid[(gy + 1) * gw + gx];
      const v11 = grid[(gy + 1) * gw + gx + 1];
      out[y * width + x] = (v00 * (1 - fx) + v10 * fx) * (1 - fy) + (v01 * (1 - fx) + v11 * fx) * fy;
    }
  }
  return out;
}

/**
 * Ink grain on every inked pixel of `bitmap` (RGBA): specks where the ink did not take (fine noise under `speck`),
 * an uneven layer (coarse noise, 1 - `layer`..1).
 */
export function grain(bitmap, rnd, {fineCell = 3, coarseCell = 40, speck = 0.35, layer = 0.3} = {}) {
  const {width, height, data} = bitmap;
  const fine = noise(width, height, fineCell, rnd);
  const coarse = noise(width, height, coarseCell, rnd);
  for (let i = 0; i < width * height; i++) {
    if (data[i * 4 + 3] === 0) {
      continue;
    }
    const s = fine[i] < speck ? fine[i] / speck : 1;
    const l = 1 - layer + layer * coarse[i];
    data[i * 4 + 3] = Math.round(data[i * 4 + 3] * s * l);
  }
}

/**
 * Light drips: from a few bottom edges (inked here, nothing `below` px lower), a thin fading run of the same ink,
 * a bit darker. `chance(i)`: how likely a drip starts at the edge pixel i; `blocked(i)`: no drip ink there.
 * Returns how many drips there are.
 */
export function drips(
  bitmap,
  rnd,
  {chance, blocked = () => false, below = 3, minLength = 6, extraLength = 16, maxWidth = 2},
) {
  const {width: W, height: H, data: D} = bitmap;
  const starts = [];
  for (let y = 0; y < H - below; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (D[i * 4 + 3] > 150 && D[(i + below * W) * 4 + 3] < 30 && !blocked(i + below * W) && rnd() < chance(i)) {
        starts.push([x, y]);
      }
    }
  }
  for (const [x0, y0] of starts) {
    const length = minLength + Math.round(rnd() * extraLength);
    const width = 1 + Math.round(rnd() * maxWidth);
    const k0 = (y0 * W + x0) * 4;
    const colour = [D[k0] * 0.9, D[k0 + 1] * 0.9, D[k0 + 2] * 0.9];
    for (let dy = 1; dy <= length; dy++) {
      const y = y0 + dy;
      if (y >= H) {
        break;
      }
      const fade = (1 - dy / length) ** 1.5;
      // the run narrows to a point and ends in a small drop
      const w = Math.max(0, Math.round(width * (1 - dy / (length * 1.3))));
      for (let dx = -w; dx <= w; dx++) {
        const x = x0 + dx;
        if (x < 0 || x >= W) {
          continue;
        }
        const k = (y * W + x) * 4;
        const a = Math.round(200 * fade);
        if (a > D[k + 3] && !blocked(y * W + x)) {
          D[k] = colour[0];
          D[k + 1] = colour[1];
          D[k + 2] = colour[2];
          D[k + 3] = a;
        }
      }
    }
  }
  return starts.length;
}
