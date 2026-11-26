import React from 'react';
import {StyleSheet} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {screen} from '@testing-library/react-native';

import {renderApp, seedCard, setCameraPermission, styleOf, withLoyalty} from '../test-utils/loyalty';

/** the status bar on top, the navigation bar at the bottom */
const BARS = {top: 40, bottom: 30, left: 0, right: 0};

jest.mock('react-native-safe-area-context', () => {
  const actual = jest.requireActual('react-native-safe-area-context');
  return {...actual, useSafeAreaInsets: () => ({top: 40, bottom: 30, left: 0, right: 0})};
});

const render = (url: string) => renderApp(url);

const style = (testID: string) => styleOf(screen.getByTestId(testID));

function expectClearOfBars(testID = 'safe-area') {
  const s = style(testID);
  expect(s.paddingTop).toBeGreaterThanOrEqual(BARS.top);
  expect(s.paddingBottom).toBeGreaterThanOrEqual(BARS.bottom);
}

beforeEach(async () => {
  setCameraPermission({granted: true});
  await AsyncStorage.clear();
  await seedCard(10, 1);
});

test.each(['/', '/promos', '/inbox', '/profile', '/reward'])('the screen %s keeps its texts off the system bars', async url => {
  await render(url);
  await screen.findByTestId('safe-area');
  expectClearOfBars();
});

test('the scanner keeps its texts off the system bars', async () => {
  await render('/scan');
  await screen.findByTestId('camera');
  expectClearOfBars();
  expect(styleOf(screen.getByLabelText('Zamknij')).top).toBeGreaterThanOrEqual(BARS.top);
});

test('the scanner without the camera permission keeps its texts off the system bars', async () => {
  setCameraPermission({granted: false});
  await render('/scan');
  await screen.findByText('Włącz aparat');
  expectClearOfBars();
});
