import React from 'react';
import {Text} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {act, fireEvent, screen} from '@testing-library/react-native';

import {renderApp, scanTill, seedCard, withLoyalty} from '../test-utils/loyalty';

const render = (url: string) => renderApp(url);

beforeEach(() => AsyncStorage.clear());

/** the running promotion: its title is what the full card offers */
const LAWASZ = [{id: 'p1', businessId: 'troll-kebab', title: 'mały lawasz', body: '', validFrom: '2026-01-01', validTo: '2099-12-31'}];

test('a full card offers the small lavash', async () => {
  await seedCard(10, 0, {promotions: LAWASZ});
  await render('/');
  expect(await screen.findByText('Karta pełna! Zeskanuj kod przy kasie i odbierz mały lawasz.')).toBeOnTheScreen();
});

test('the 10th stamp: no text under the frame, the card then offers the small lavash', async () => {
  await seedCard(9, 0, {promotions: LAWASZ});
  await render('/scan');
  await scanTill();
  expect(screen.queryByText(/Karta pełna|Pieczątka/)).toBeNull();
  await act(async () => {
    jest.advanceTimersByTime(2000);
  });
  expect(await screen.findByText('Karta pełna! Zeskanuj kod przy kasie i odbierz mały lawasz.')).toBeOnTheScreen();
});

test('the reward screen shows the small lavash', async () => {
  await seedCard(10, 1);
  await render('/reward');
  expect(await screen.findByText('MAŁY LAWASZ GRATIS')).toBeOnTheScreen();
  expect(screen.queryByText(/KEBAB/)).toBeNull();
});

test('the profile counts the lavashes taken', async () => {
  await seedCard(10, 1);
  await render('/profile');
  expect(await screen.findByText('darmowych lawaszy')).toBeOnTheScreen();
  expect(screen.getByText('Odebrany lawasz')).toBeOnTheScreen();
  // the brand "Troll Kebab" stays - no kebab as the reward
  expect(screen.queryByText(/(?<!Troll )kebab/i)).toBeNull();
});

test('the camera view shows the Troll Kebab logo, so a screenshot shows it is the app', async () => {
  await render('/scan');
  expect(await screen.findByTestId('camera')).toBeOnTheScreen();
  const logo = screen.getByLabelText('Troll Kebab');
  expect(logo.props.source.testUri).toMatch(/assets\/brand\/troll\.png$/);
});
