import React from 'react';
import {Animated, Dimensions} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {act, fireEvent, screen} from '@testing-library/react-native';

import {filledStamps, renderApp, seedCard, withLoyalty} from '../test-utils/loyalty';

/** the full card, a tap on the logo - the full card's dialog, the reward screen, "Gotowe" - back on the card */
async function takeReward() {
  await seedCard(10);
  const router = await renderApp('/');
  await fireEvent.press(await screen.findByLabelText('Troll Kebab'));
  await fireEvent.press(await screen.findByText('Wykorzystaj'));
  await fireEvent.press(await screen.findByText('Gotowe'));
  return router;
}

beforeEach(() => AsyncStorage.clear());

test('back on the card after the reward: the big stamp lands on the still full card', async () => {
  const router = await takeReward();
  expect(router.getPathname()).toBe('/');
  const stamp = await screen.findByTestId('redeem-stamp');
  expect(stamp.props.source.testUri).toMatch(/assets\/brand\/stamp\.png$/);
  expect(filledStamps()).toBe(10);
});

test('the stamp waits behind the reward screen - however long the reward screen is shown', async () => {
  await seedCard(10);
  await renderApp('/');
  await fireEvent.press(await screen.findByLabelText('Troll Kebab'));
  await fireEvent.press(await screen.findByText('Wykorzystaj'));
  await screen.findByText('Gotowe');
  await act(async () => {
    jest.advanceTimersByTime(5000);
  });
  await fireEvent.press(screen.getByText('Gotowe'));
  await screen.findByTestId('redeem-stamp');
  expect(filledStamps()).toBe(10);
});

test('then the clean card comes in, the stamp is gone', async () => {
  await takeReward();
  await screen.findByTestId('redeem-stamp');
  await act(async () => {
    jest.advanceTimersByTime(5000);
  });
  expect(screen.queryByTestId('redeem-stamp')).toBeNull();
  expect(filledStamps()).toBe(0);
  expect(screen.getByText('Zbierz 10 pieczątek i odbierz mały lawasz gratis')).toBeOnTheScreen();
});

test('the stamp comes once - not again on the next visit to the card', async () => {
  await takeReward();
  await screen.findByTestId('redeem-stamp');
  await act(async () => {
    jest.advanceTimersByTime(5000);
  });
  await fireEvent.press(screen.getByLabelText('Troll Kebab'));
  await fireEvent.press(await screen.findByLabelText('Zamknij'));
  await screen.findByLabelText('Troll Kebab');
  expect(screen.queryByTestId('redeem-stamp')).toBeNull();
});

test('no reward taken - no stamp on the card', async () => {
  await seedCard(3);
  await renderApp('/');
  await screen.findByLabelText('Troll Kebab');
  expect(screen.queryByTestId('redeem-stamp')).toBeNull();
  expect(filledStamps()).toBe(3);
});

test('the card that slides in is already the clean one - the full card never comes back', async () => {
  const width = Dimensions.get('window').width;
  const atSlideIn: number[] = [];
  const timing = Animated.timing;
  const spy = jest.spyOn(Animated, 'timing').mockImplementation((value, config) => {
    // the slide in: from the right edge (width) to 0 - what is on the card at that moment?
    if (config.toValue === 0 && (value as Animated.Value & {__getValue: () => number}).__getValue() === width) {
      atSlideIn.push(filledStamps());
    }
    return timing(value, config);
  });
  await takeReward();
  await screen.findByTestId('redeem-stamp');
  await act(async () => {
    jest.advanceTimersByTime(5000);
  });
  spy.mockRestore();
  expect(atSlideIn).toEqual([0]);
});
