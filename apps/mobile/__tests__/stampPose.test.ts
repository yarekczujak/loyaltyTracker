import {stampPose} from '../src/utils/stampPose';

const SEEDS = Array.from({length: 10}, (_, i) => `ABCDEF:0:${i}`);

test('a stamp lies the same way every time - it does not jump between renders', () => {
  expect(stampPose('ABCDEF:0:3')).toEqual(stampPose('ABCDEF:0:3'));
});

test('pressed by hand: tilted up to 18°, off the centre up to 12% of the slot', () => {
  for (const seed of SEEDS) {
    const {rotate, dx, dy} = stampPose(seed);
    expect(Math.abs(rotate)).toBeLessThanOrEqual(18);
    expect(Math.abs(dx)).toBeLessThanOrEqual(0.12);
    expect(Math.abs(dy)).toBeLessThanOrEqual(0.12);
  }
});

test('not two the same: the stamps of a card lie differently, and not all in the middle', () => {
  const poses = SEEDS.map(stampPose);
  expect(new Set(poses.map(p => Math.round(p.rotate))).size).toBeGreaterThanOrEqual(6);
  expect(poses.filter(p => Math.hypot(p.dx, p.dy) > 0.03).length).toBeGreaterThanOrEqual(5);
});

test('pressed unevenly: skewed up to 8° each way, differently for each stamp', () => {
  const poses = SEEDS.map(stampPose);
  for (const {skewX, skewY} of poses) {
    expect(Math.abs(skewX)).toBeLessThanOrEqual(8);
    expect(Math.abs(skewY)).toBeLessThanOrEqual(8);
  }
  expect(new Set(poses.map(p => Math.round(p.skewX))).size).toBeGreaterThanOrEqual(5);
});

test('quarter turns for the reward stamp: 1 to 4 (x 90°), not always the same', () => {
  const turns = SEEDS.map(seed => stampPose(seed).quarterTurns);
  for (const t of turns) {
    expect([1, 2, 3, 4]).toContain(t);
  }
  expect(new Set(turns).size).toBeGreaterThanOrEqual(3);
});
