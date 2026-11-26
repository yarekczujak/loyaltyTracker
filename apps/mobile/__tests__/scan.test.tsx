import React from 'react';
import {Dimensions, StyleSheet} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {screen} from '@testing-library/react-native';

import {scanLayout} from '../src/utils/layout';
import {orderOf, renderApp, styleOf, withLoyalty} from '../test-utils/loyalty';

const render = () => renderApp('/scan');

beforeEach(() => AsyncStorage.clear());

test('the camera screen has no "point the camera" prompt', async () => {
  await render();
  await screen.findByTestId('camera');
  expect(screen.queryByText(/Skieruj aparat/)).toBeNull();
});

test('the scanner frame is on top and bigger than before (250 dp), the logo under it', async () => {
  await render();
  await screen.findByTestId('camera');
  const {width, height} = Dimensions.get('window');
  const l = scanLayout({width, height, bars: 0});
  expect(l.frame).toBeGreaterThan(250);
  expect(styleOf(screen.getByTestId('scan-frame')).width).toBe(l.frame);
  const logoStyle = styleOf(screen.getByLabelText('Troll Kebab'));
  expect(logoStyle.width).toBe(l.logoWidth);
  expect(logoStyle.height).toBe(l.logoHeight);
  const tree = screen.toJSON();
  const frame = orderOf(tree, {testID: 'scan-frame'});
  const logo = orderOf(tree, {accessibilityLabel: 'Troll Kebab'});
  expect(frame).toBeGreaterThanOrEqual(0);
  expect(logo).toBeGreaterThan(frame);
});

test('the camera screen shows the troll from the app icon, without the icon margin', async () => {
  await render();
  const logo = await screen.findByLabelText('Troll Kebab');
  expect(logo.props.source.testUri).toMatch(/assets\/brand\/troll\.png$/);
  expect(logo.props.resizeMode).toBe('contain');
});
