import React from 'react';
import {Dimensions, StyleSheet} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {screen, within} from '@testing-library/react-native';

import {SCAN_FRAME_RADIUS, holePath, scanLayout} from '../src/utils/layout';
import {nodesInOrder, orderOf, renderApp, styleOf, withLoyalty} from '../test-utils/loyalty';

jest.mock('react-native-safe-area-context', () => {
  const actual = jest.requireActual('react-native-safe-area-context');
  return {...actual, useSafeAreaInsets: () => ({top: 40, bottom: 30, left: 0, right: 0})};
});

const render = () => renderApp('/scan');

beforeEach(() => AsyncStorage.clear());

const style = (testID: string) => styleOf(screen.getByTestId(testID));

test('the camera is what gets blurred', async () => {
  await render();
  const target = await screen.findByTestId('blur-target');
  expect(within(target).getByTestId('camera')).toBeOnTheScreen();
});

test('one blur over the whole screen, masked: a hole shaped like the frame - rounded the same', async () => {
  await render();
  await screen.findByTestId('blur-target');
  const {width, height} = Dimensions.get('window');
  const l = scanLayout({width, height, bars: 70});
  const top = 40 + l.top;
  const left = (width - l.frame) / 2;

  expect(screen.getAllByTestId('blur')).toHaveLength(1);
  expect(screen.queryByTestId('blur-top')).toBeNull();
  expect(screen.getByTestId('blur-mask').props.d).toBe(holePath(left, top, l.frame, SCAN_FRAME_RADIUS));
  expect(style('scan-frame').borderRadius).toBe(SCAN_FRAME_RADIUS);
});

test('the blur is a strong Gaussian blur on Android - radius 50', async () => {
  await render();
  await screen.findByTestId('blur-target');
  const blur = screen.getByTestId('blur');
  expect(blur.props.blurMethod).toBe('dimezisBlurViewSdk31Plus');
  expect(blur.props.blurTarget).toBeTruthy();
  // BlurView hands its strength to the native view inside it; on Android 12+ the Gaussian blur's radius is
  // intensity / blurReductionFactor
  const native = nodesInOrder(screen.toJSON()).find(n => n.props.intensity !== undefined)!;
  expect((native.props.intensity as number) / (native.props.blurReductionFactor as number)).toBe(50);
});

test('the troll is on top of the blur, sharp', async () => {
  await render();
  await screen.findByTestId('blur-target');
  const tree = screen.toJSON();
  expect(orderOf(tree, {testID: 'blur'})).toBeGreaterThanOrEqual(0);
  expect(orderOf(tree, {accessibilityLabel: 'Troll Kebab'})).toBeGreaterThan(orderOf(tree, {testID: 'blur'}));
});

test('outside the frame is hardly visible: over the blur, a 60% dark layer - under the same mask', async () => {
  await render();
  await screen.findByTestId('blur-target');
  const masked = screen.getByTestId('blur-masked');
  const dim = within(masked).getByTestId('blur-dim');
  const colour = styleOf(dim).backgroundColor as string;
  const alpha = Number(colour.match(/rgba\(\d+,\s*\d+,\s*\d+,\s*([\d.]+)\)/)![1]);
  expect(alpha).toBeGreaterThanOrEqual(0.6);
  const tree = screen.toJSON();
  expect(orderOf(tree, {testID: 'blur-dim'})).toBeGreaterThan(orderOf(tree, {testID: 'blur'}));
});
