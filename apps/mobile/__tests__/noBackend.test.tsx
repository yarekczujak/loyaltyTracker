import React from 'react';
import {StyleSheet} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {act, fireEvent, screen} from '@testing-library/react-native';
import {cardProgress} from '@loyalty/shared';

import {LoyaltyProvider, STAMPS_REQUIRED} from '../src/context/LoyaltyContext';
import {colors} from '../src/theme';
import {renderApp, seedCard, testService} from '../test-utils/loyalty';

/** the one code that gives a stamp - no backend */
const TILL_QR = 'LT1:TILL:troll-kebab:l-1:5JQPX';

/** the app with a fetch that records every request - and answers none */
function app() {
  const sent: string[] = [];
  const fetch: typeof globalThis.fetch = async input => {
    sent.push(String(input));
    throw new TypeError('Network request failed');
  };
  function Provider({children}: {children: React.ReactNode}) {
    const [service] = React.useState(() => testService(fetch));
    return <LoyaltyProvider service={service}>{children}</LoyaltyProvider>;
  }
  return {sent, Provider};
}

async function scan(data: string, Provider: React.ComponentType<{children: React.ReactNode}>) {
  const router = await renderApp('/scan', Provider);
  const camera = await screen.findByTestId('camera');
  await act(async () => camera.props.onBarcodeScanned({data, type: 'qr'}));
  await act(async () => {});
  return router;
}

const frameColor = () => StyleSheet.flatten(screen.getByTestId('scan-frame').props.style).borderColor;

/** the stamps on the card kept on the phone - as the next start of the app reads them */
async function stampsOnThePhone() {
  const {program, state} = await testService().load();
  return cardProgress({...program, stampsRequired: STAMPS_REQUIRED}, state.events).filled;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  // the scanner closes itself 1.4 s after a stamp - not in the next test
  jest.useFakeTimers();
});
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

test('no backend: the app sends nothing to the server', async () => {
  await seedCard(3);
  const {sent, Provider} = app();
  await renderApp('/', Provider);
  await screen.findByLabelText('Troll Kebab');
  await act(async () => {});
  expect(sent).toEqual([]);
});

test(`${TILL_QR}: a stamp, kept on the phone - nothing sent to the server`, async () => {
  await seedCard(3);
  const {sent, Provider} = app();
  await scan(TILL_QR, Provider);
  expect(frameColor()).toBe(colors.reward);
  expect(await stampsOnThePhone()).toBe(4);
  expect(sent).toEqual([]);
});

test(`${TILL_QR} on a new phone (no card yet): the first stamp`, async () => {
  const {sent, Provider} = app();
  await scan(TILL_QR, Provider);
  expect(frameColor()).toBe(colors.reward);
  expect(await stampsOnThePhone()).toBe(1);
  expect(sent).toEqual([]);
});

test(`${TILL_QR}: a stamp also on a card blocked in the panel - the customer's status is not checked`, async () => {
  await seedCard(3, 0, {blocked: true});
  const {Provider} = app();
  await scan(TILL_QR, Provider);
  expect(screen.queryByText('Karta zablokowana')).toBeNull();
  expect(frameColor()).toBe(colors.reward);
});

test('a card blocked in the panel (kept on the phone): the card as ever, the logo opens the scanner', async () => {
  await seedCard(3, 0, {blocked: true});
  const {Provider} = app();
  const router = await renderApp('/', Provider);
  const button = await screen.findByRole('button', {name: 'Troll Kebab'});
  expect(screen.queryByText(/Karta zablokowana/)).toBeNull();
  await fireEvent.press(button);
  expect(router.getPathname()).toBe('/scan');
});

test(`${TILL_QR}: a stamp also when the till is not on the server's list - the code is not checked`, async () => {
  await seedCard(3, 0, {tills: ['lokal-2']});
  const {Provider} = app();
  await scan(TILL_QR, Provider);
  expect(screen.queryByText('To nie ten kod')).toBeNull();
  expect(frameColor()).toBe(colors.reward);
});

test.each(['LT1:TILL:troll-kebab:lokal-1', 'LT1:TILL:troll-kebab:l-1:XXXXX', 'https://example.com'])(
  'any other code (%s): "To nie ten kod", no stamp',
  async data => {
    await seedCard(3);
    const {sent, Provider} = app();
    await scan(data, Provider);
    expect(await screen.findByText('To nie ten kod')).toBeOnTheScreen();
    expect(frameColor()).toBe(colors.accent);
    expect(await stampsOnThePhone()).toBe(3);
    expect(sent).toEqual([]);
  },
);

test(`${TILL_QR} on a full card: the reward, as ever - the card is empty after it, nothing sent`, async () => {
  await seedCard(10);
  const {sent, Provider} = app();
  const router = await scan(TILL_QR, Provider);
  await fireEvent.press(await screen.findByText('Wykorzystaj'));
  expect(router.getPathname()).toBe('/reward');
  expect(await stampsOnThePhone()).toBe(0);
  expect(sent).toEqual([]);
});
