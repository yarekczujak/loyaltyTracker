/**
 * How a stamp lies in its circle, as if pressed by hand: tilted up to 18°, skewed up to 8° each way (pressed
 * unevenly), off the centre up to 12% of the circle (dx, dy: parts of the circle's size). `quarterTurns` (1-4): how
 * far the reward stamp is turned round. Random, but fixed by `seed` - the same stamp lies the same way every time.
 */
export function stampPose(seed: string) {
  // FNV-1a of the seed, then mulberry32
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 0x01000193);
  }
  let a = h | 0;
  const rnd = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const spread = (max: number) => (rnd() * 2 - 1) * max;
  const pose = {rotate: spread(18), dx: spread(0.12), dy: spread(0.12), skewX: spread(8), skewY: spread(8)};
  // drawn last, so the values above stay what they were
  return {...pose, quarterTurns: 1 + Math.floor(rnd() * 4)};
}
