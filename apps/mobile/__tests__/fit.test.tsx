import {Dimensions} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {fireEvent, screen} from '@testing-library/react-native';

import {FIT_DESIGN, fitScreen, scanLayout} from '../src/utils/layout';
import {renderApp, seedCard, styleOf} from '../test-utils/loyalty';

/** a phone lower than the design (no system bars in the tests): the screen scaled by its height */
const SMALL = {width: 360, height: 640};
const k = SMALL.height / FIT_DESIGN.height;

const original = Dimensions.get('window');
/** before the render: the window's size */
function setWindow({width, height}: {width: number; height: number}) {
  Dimensions.set({window: {...original, width, height}, screen: {...original, width, height}});
}

const scaleOf = (node: {props: Record<string, unknown>}) =>
  (styleOf(node).transform as {scale: number}[]).find(t => 'scale' in t)?.scale;

beforeEach(() => AsyncStorage.clear());
afterEach(() => setWindow(original));

test('a small phone: the card screen is the design, scaled down to the screen - nothing to scroll', async () => {
  setWindow(SMALL);
  await seedCard(3);
  await renderApp('/');
  const canvas = await screen.findByTestId('fit-canvas');
  expect(styleOf(canvas).width).toBe(FIT_DESIGN.width);
  expect(styleOf(canvas).height).toBeCloseTo(FIT_DESIGN.height);
  expect(scaleOf(canvas)).toBeCloseTo(k);
});

test('a phone as high as the design or higher: the card screen as it is', async () => {
  await seedCard(3);
  await renderApp('/');
  const canvas = await screen.findByTestId('fit-canvas');
  expect(styleOf(canvas).width).toBe(original.width);
  expect(styleOf(canvas).height).toBe(original.height);
  expect(scaleOf(canvas)).toBe(1);
});

test('a small phone: the reward screen scaled down the same', async () => {
  setWindow(SMALL);
  await seedCard(0, 1);
  await renderApp('/reward');
  const canvas = await screen.findByTestId('fit-canvas');
  expect(styleOf(canvas).width).toBe(FIT_DESIGN.width);
  expect(styleOf(canvas).height).toBeCloseTo(FIT_DESIGN.height);
  expect(scaleOf(canvas)).toBeCloseTo(k);
});

test('a small phone: the full card dialog is the design\'s, scaled down the same', async () => {
  setWindow(SMALL);
  await seedCard(10);
  await renderApp('/');
  await fireEvent.press(await screen.findByLabelText('Troll Kebab'));
  const box = await screen.findByTestId('dialog-box');
  // as wide as on the design: its width less the backdrop's margins (24 each side)
  expect(styleOf(box).width).toBe(FIT_DESIGN.width - 48);
  expect(scaleOf(box)).toBeCloseTo(k);
});

test('a small phone: the scanner frame and the close button scaled down the same', async () => {
  setWindow(SMALL);
  await renderApp('/scan');
  await screen.findByTestId('camera');
  const l = scanLayout({...SMALL, bars: 0, fit: fitScreen(SMALL)});
  expect(styleOf(screen.getByTestId('scan-frame')).width).toBeCloseTo(l.frame);
  expect(scaleOf(screen.getByLabelText('Zamknij'))).toBeCloseTo(k);
});
