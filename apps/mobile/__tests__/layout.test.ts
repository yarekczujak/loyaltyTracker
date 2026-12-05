import {FOOTER_TEXT} from '../src/data/mock';
import {FIT_DESIGN, fitScreen, FOOTER, holePath, homeLayout, LOGO_MIN, scanLayout, SCAN_LOGO_MIN} from '../src/utils/layout';

// width x height in dp, the system bars, the font scale (Android "font size" setting)
const FOOTER_LINES = Object.values(FOOTER_TEXT);

const SCREENS = [
  {name: 'OnePlus 9 Pro', width: 412, height: 919, insetTop: 32, insetBottom: 24, fontScale: 1, footer: FOOTER_LINES},
  {name: 'a typical phone', width: 393, height: 852, insetTop: 48, insetBottom: 34, fontScale: 1, footer: FOOTER_LINES},
  {name: 'a small phone', width: 360, height: 640, insetTop: 24, insetBottom: 48, fontScale: 1, footer: FOOTER_LINES},
  {name: 'a small phone, big font', width: 360, height: 640, insetTop: 24, insetBottom: 48, fontScale: 1.3, footer: FOOTER_LINES},
  {name: 'a tiny phone', width: 320, height: 568, insetTop: 20, insetBottom: 0, fontScale: 1, footer: FOOTER_LINES},
];

test.each(SCREENS)('everything fits on $name without scrolling', screen => {
  const l = homeLayout(screen);
  expect(l.used).toBeLessThanOrEqual(screen.height);
  // the logo still gets at least its smallest size
  expect(screen.height - l.used + LOGO_MIN).toBeGreaterThanOrEqual(LOGO_MIN);
});

test.each(SCREENS)('the stamps on $name are between 28 and 64 dp', screen => {
  const {slot} = homeLayout(screen);
  expect(slot).toBeGreaterThanOrEqual(28);
  expect(slot).toBeLessThanOrEqual(64);
});

test('every footer text is counted - one more text, at least one more line of room', () => {
  const s = SCREENS[0];
  const one = homeLayout({...s, footer: [FOOTER_TEXT.place]});
  const two = homeLayout({...s, footer: [FOOTER_TEXT.place, FOOTER_TEXT.terms]});
  expect(two.footer - one.footer).toBeGreaterThanOrEqual(FOOTER.lineHeight);
});

test('a tall phone keeps the full-size stamps', () => {
  expect(homeLayout(SCREENS[0]).slot).toBe(64);
});

test('a small phone gets smaller stamps rather than a scroll', () => {
  expect(homeLayout(SCREENS[2]).slot).toBeLessThan(64);
});

describe('the camera screen', () => {
  test.each(SCREENS)('on $name the logo fills the space from under the frame down to the bottom', screen => {
    const bars = screen.insetTop + screen.insetBottom;
    const l = scanLayout({width: screen.width, height: screen.height, bars});
    expect(l.used).toBe(screen.height);
    expect(l.logoHeight).toBeGreaterThanOrEqual(SCAN_LOGO_MIN);
    expect(l.logoWidth).toBe(screen.width);
  });

  test('a tall phone gets a frame bigger than the old 250 dp', () => {
    const s = SCREENS[0];
    expect(scanLayout({width: s.width, height: s.height, bars: s.insetTop + s.insetBottom}).frame).toBeGreaterThan(250);
  });
});

describe('the whole screen scaled down on a lower phone', () => {
  // the room between the system bars
  const safe = (s: (typeof SCREENS)[number]) => ({width: s.width, height: s.height - s.insetTop - s.insetBottom});
  const onePlus = homeLayout({...SCREENS[0], width: FIT_DESIGN.width, height: FIT_DESIGN.height, insetTop: 0, insetBottom: 0});

  test('the design: the OnePlus 9 Pro - shown as it is, not scaled', () => {
    expect(FIT_DESIGN).toEqual(safe(SCREENS[0]));
    expect(fitScreen(safe(SCREENS[0]))).toEqual({k: 1, ...FIT_DESIGN});
  });

  test('a taller phone - not scaled, its own size', () => {
    expect(fitScreen({width: 430, height: 1000})).toEqual({k: 1, width: 430, height: 1000});
  });

  test('a small phone: the design, smaller by its height - the same picture, narrower', () => {
    const fit = fitScreen({width: 360, height: 568});
    expect(fit.k).toBeCloseTo(568 / 863);
    expect(fit.width).toBe(412);
    expect(fit.height).toBeCloseTo(863);
  });

  test.each(SCREENS)('on $name the scaled screen fills the height and fits the width', s => {
    const fit = fitScreen(safe(s));
    expect(fit.height * fit.k).toBeCloseTo(safe(s).height);
    expect(fit.width * fit.k).toBeLessThanOrEqual(safe(s).width + 0.001);
  });

  test.each(SCREENS.filter(s => s.fontScale === 1))('on $name the card is laid out as on the OnePlus', s => {
    const fit = fitScreen(safe(s));
    const l = homeLayout({...s, width: fit.width, height: fit.height, insetTop: 0, insetBottom: 0});
    expect(l.slot).toBe(onePlus.slot);
    expect(l.used).toBeLessThanOrEqual(fit.height);
  });

  test('the scanner on a small phone: the OnePlus frame, scaled; the logo down to the bottom', () => {
    const fit = fitScreen({width: 360, height: 568});
    const l = scanLayout({width: 360, height: 640, bars: 72, fit});
    const design = scanLayout({width: 412, height: 919, bars: 56});
    expect(l.frame).toBeCloseTo(design.frame * fit.k);
    expect(l.top).toBeCloseTo(design.top * fit.k);
    expect(l.gap).toBeCloseTo(design.gap * fit.k);
    expect(l.logoWidth).toBe(360);
    expect(l.used).toBeCloseTo(640);
  });
});

describe('the blur mask', () => {
  test('covers everything, with a rounded hole: frame at (40, 100), 300 wide, radius 24', () => {
    expect(holePath(40, 100, 300, 24)).toBe(
      'M0 0H10000V10000H0Z' +
        'M64 100H316A24 24 0 0 1 340 124V376A24 24 0 0 1 316 400H64A24 24 0 0 1 40 376V124A24 24 0 0 1 64 100Z',
    );
  });
});
