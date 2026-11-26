import React from 'react';
import {Animated, Dimensions} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {act, fireEvent, screen} from '@testing-library/react-native';

import {DEV_FILL_TO} from '../src/config';
import {LoyaltyProvider} from '../src/context/LoyaltyContext';
import {filledStamps, renderApp, scanTill, seedCard, testService} from '../test-utils/loyalty';

/** the app as it starts: the provider with its default (the config's) top-up; no internet */
function DevApp({children}: {children: React.ReactNode}) {
  const [service] = React.useState(() => testService());
  return <LoyaltyProvider service={service}>{children}</LoyaltyProvider>;
}
const startApp = () => renderApp('/', DevApp);

beforeEach(() => AsyncStorage.clear());

/** the config as a build would load it, with __DEV__ set */
function configWith(dev: boolean) {
  const before = (globalThis as {__DEV__?: boolean}).__DEV__;
  (globalThis as {__DEV__?: boolean}).__DEV__ = dev;
  try {
    let config: typeof import('../src/config') | undefined;
    jest.isolateModules(() => {
      config = require('../src/config');
    });
    return config!;
  } finally {
    (globalThis as {__DEV__?: boolean}).__DEV__ = before;
  }
}

test('in a development build (__DEV__) the app starts with a full card - 10 stamps', () => {
  expect(DEV_FILL_TO).toBe(10);
  expect(configWith(true).DEV_FILL_TO).toBe(10);
});

test('in a release build (not __DEV__) there is no top-up', () => {
  expect(configWith(false).DEV_FILL_TO).toBeNull();
});

test('a new phone: the card starts full', async () => {
  await startApp();
  await screen.findByLabelText('Troll Kebab');
  expect(filledStamps()).toBe(10);
});

test('a card with fewer stamps is filled up at the start', async () => {
  await seedCard(3);
  await startApp();
  await screen.findByLabelText('Troll Kebab');
  expect(filledStamps()).toBe(10);
});

test('a full card stays full - the top-up does not take the reward away', async () => {
  await seedCard(10);
  await startApp();
  await screen.findByLabelText('Troll Kebab');
  expect(filledStamps()).toBe(10);
});

test('after a reward, the next start fills the clean card up again', async () => {
  await seedCard(10, 1);
  await startApp();
  await screen.findByLabelText('Troll Kebab');
  expect(filledStamps()).toBe(10);
});

test('in development the card is never empty - after the reward it is full again', async () => {
  const width = Dimensions.get('window').width;
  const atSlideIn: number[] = [];
  const timing = Animated.timing;
  const spy = jest.spyOn(Animated, 'timing').mockImplementation((value, config) => {
    if (config.toValue === 0 && (value as Animated.Value & {__getValue: () => number}).__getValue() === width) {
      atSlideIn.push(filledStamps());
    }
    return timing(value, config);
  });

  await startApp();
  await fireEvent.press(await screen.findByLabelText('Troll Kebab'));
  await scanTill();
  await fireEvent.press(await screen.findByText('Wykorzystaj'));
  await fireEvent.press(await screen.findByText('Gotowe'));
  await screen.findByTestId('redeem-stamp');
  await act(async () => {
    jest.advanceTimersByTime(5000);
  });
  spy.mockRestore();

  // the card that slides in after the stamp is full, and stays so
  expect(atSlideIn).toEqual([10]);
  expect(screen.queryByTestId('redeem-stamp')).toBeNull();
  expect(filledStamps()).toBe(10);
});
