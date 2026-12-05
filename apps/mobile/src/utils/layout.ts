/**
 * The card screen has no scroll: everything is sized from the screen's height. The texts' heights are set by
 * lineHeight (StampCard, the card screen use these numbers), the font scale is the phone's "font size" setting.
 */

export const SCREEN_PAD = 12;

/** the gap between the stamps: a sixth of a stamp, 4..10 */
const GAP_MAX = 10;
const GAP_MIN = 4;
export const PER_ROW = 2;
export const ROWS = 5;
const SLOT_MAX = 64;
const SLOT_MIN = 28;

/** the card's two frames, vertically: border + padding of each */
const CARD_FRAMES = (2 + 6) * 2 + (1 + 16) * 2;
export const TITLE = {fontSize: 24, lineHeight: 29, marginBottom: 12};
export const STATUS = {fontSize: 18, lineHeight: 26, marginTop: 14, chars: 64, charWidth: 0.45};

/** the logo is the scanner's button: never smaller than a finger's target (44) */
export const LOGO_MIN = 44;
export const LOGO_PAD = 8;

export const FOOTER = {fontSize: 13, lineHeight: 18, padding: 8, charWidth: 0.5};

type Screen = {
  width: number;
  height: number;
  insetTop: number;
  insetBottom: number;
  fontScale: number;
  /** the footer's texts, as shown - each may take more than one line */
  footer: string[];
};

const lines = (chars: number, charPx: number, available: number) => Math.max(1, Math.ceil((chars * charPx) / available));

export function homeLayout({width, height, insetTop, insetBottom, fontScale, footer: texts}: Screen) {
  const inner = Math.min(width, 520) - SCREEN_PAD * 2;
  const statusLines = Math.max(2, lines(STATUS.chars, STATUS.fontSize * STATUS.charWidth * fontScale, inner - 50));
  const cardFixed =
    CARD_FRAMES +
    TITLE.lineHeight * fontScale +
    TITLE.marginBottom +
    STATUS.lineHeight * fontScale * statusLines +
    STATUS.marginTop;
  const footerLines = texts.reduce(
    (sum, text) => sum + lines(text.length, FOOTER.fontSize * FOOTER.charWidth * fontScale, inner),
    0,
  );
  const footer = FOOTER.lineHeight * fontScale * footerLines + FOOTER.padding * 2;
  const fixed = insetTop + insetBottom + SCREEN_PAD * 2 + cardFixed + LOGO_MIN + LOGO_PAD * 2 + footer;

  const byHeight = Math.floor((height - fixed) / (ROWS + (ROWS - 1) / 6));
  const byWidth = Math.floor((inner - 50 - GAP_MAX * (PER_ROW - 1)) / PER_ROW);
  const slot = Math.max(SLOT_MIN, Math.min(SLOT_MAX, byHeight, byWidth));
  const gap = Math.max(GAP_MIN, Math.min(GAP_MAX, Math.floor(slot / 6)));

  return {slot, gap, footer, used: fixed + slot * ROWS + gap * (ROWS - 1)};
}

/** the screen the app is designed on: the OnePlus 9 Pro's room between the system bars */
export const FIT_DESIGN = {width: 412, height: 863};

/** a screen drawn at `width` x `height`, then scaled by `k` to the phone */
export type Fit = {k: number; width: number; height: number};

/**
 * The whole screen scaled down on a phone lower than the design: drawn as on the design (its height, at most its
 * width), then made smaller by `k` - the same picture, nothing scrolls. A phone as high or higher: as it is.
 * `width` x `height`: the room between the system bars.
 */
export function fitScreen({width, height}: {width: number; height: number}): Fit {
  if (height >= FIT_DESIGN.height) {
    return {k: 1, width, height};
  }
  const k = height / FIT_DESIGN.height;
  return {k, width: Math.min(width / k, FIT_DESIGN.width), height: FIT_DESIGN.height};
}

/** room above the frame for the close (✕) button */
const SCAN_TOP = 12 + 44 + 12;
const SCAN_SIDE = 32;
const SCAN_FRAME_MAX = 360;
/** between the frame and the logo */
const SCAN_GAP = 60;
export const SCAN_LOGO_MIN = 100;

/**
 * The camera screen: the scanner frame on top (as big as fits), the logo under it filling the space down to the
 * bottom, the whole width. `bars`: the status + navigation bars' height. `fit` (fitScreen): on a lower phone the
 * frame and the space around it are the design's, scaled down - the camera and the logo still take the whole screen.
 */
export function scanLayout({
  width,
  height,
  bars,
  fit = {k: 1, width, height: height - bars},
}: {
  width: number;
  height: number;
  bars: number;
  fit?: Fit;
}) {
  const {k} = fit;
  const frame =
    k * Math.max(0, Math.min(fit.width - SCAN_SIDE * 2, SCAN_FRAME_MAX, fit.height - SCAN_TOP - SCAN_GAP - SCAN_LOGO_MIN));
  const top = SCAN_TOP * k;
  const gap = SCAN_GAP * k;
  const fixed = bars + top + gap;
  const logoHeight = Math.max(0, height - fixed - frame);
  return {frame, logoWidth: width, logoHeight, top, gap, used: fixed + frame + logoHeight};
}

/** the scanner frame's corners - the blur's hole is rounded the same */
export const SCAN_FRAME_RADIUS = 24;

/**
 * The blur mask's shape (an SVG path, even-odd): everything, less a rounded square hole - the scanner frame at
 * (x, y), `size` wide, corners of `radius`.
 */
export function holePath(x: number, y: number, size: number, radius: number) {
  const r = radius;
  const x1 = x + size;
  const y1 = y + size;
  return (
    'M0 0H10000V10000H0Z' +
    `M${x + r} ${y}H${x1 - r}A${r} ${r} 0 0 1 ${x1} ${y + r}V${y1 - r}A${r} ${r} 0 0 1 ${x1 - r} ${y1}` +
    `H${x + r}A${r} ${r} 0 0 1 ${x} ${y1 - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`
  );
}
