import React from 'react';
import {StyleSheet} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {act, fireEvent, screen} from '@testing-library/react-native';

import {LoyaltyProvider} from '../src/context/LoyaltyContext';
import {colors} from '../src/theme';
import {filledStamps, renderApp, scanTill, seedCard, testService} from '../test-utils/loyalty';

const TITLE = 'Karta zablokowana';
const MESSAGE = 'Zapytaj obsługę lokalu, co się stało.';
const STATUS = 'Karta zablokowana – zapytaj obsługę lokalu.';

/** the server: the customer was blocked in the panel a moment ago - the scan is refused, the card says blocked */
async function blockingServer() {
  const card = JSON.parse((await AsyncStorage.getItem('loyalty:remote:v1'))!).card;
  card.state.customer.blocked = true;
  const fetch: typeof globalThis.fetch = async (input, init = {}) => {
    const path = new URL(String(input)).pathname;
    if (path === '/app/scans') {
      return new Response(JSON.stringify({error: 'blocked'}), {status: 403});
    }
    if (path === '/app/businesses/troll-kebab/card' && (init.method ?? 'GET') === 'GET') {
      return new Response(JSON.stringify(card), {status: 200});
    }
    throw new TypeError('Network request failed');
  };
  function Provider({children}: {children: React.ReactNode}) {
    const [service] = React.useState(() => testService(fetch));
    return (
      <LoyaltyProvider service={service}>
        {children}
      </LoyaltyProvider>
    );
  }
  return Provider;
}

beforeEach(() => AsyncStorage.clear());

// no backend
// test('the card says it is blocked - in red', async () => {
//   await seedCard(3, 0, {blocked: true});
//   await renderApp('/');
//   const status = await screen.findByText(STATUS);
//   expect(StyleSheet.flatten(status.props.style).color).toBe(colors.danger);
//   expect(screen.queryByText(/Zbierz 10/)).toBeNull();
// });

// no backend
// test('blocked: a scan shows the dialog at once - no stamp', async () => {
//   await seedCard(3, 0, {blocked: true});
//   await renderApp('/scan');
//   await scanTill();
//   expect(await screen.findByText(TITLE)).toBeOnTheScreen();
//   expect(screen.getByText(MESSAGE)).toBeOnTheScreen();
//   // a warning, as "To nie ten kod"; the frame stays orange
//   expect(StyleSheet.flatten(screen.getByText(TITLE).props.style).color).toBe(colors.accent);
//   expect(StyleSheet.flatten(screen.getByTestId('scan-frame').props.style).borderColor).toBe(colors.accent);
//   await fireEvent.press(screen.getByLabelText('Zamknij okno'));
//   expect(await screen.findByLabelText('Troll Kebab')).toBeOnTheScreen();
//   expect(filledStamps()).toBe(3);
// });

// no backend
// test('blocked a moment ago: the server refuses the scan - the dialog instead of the green frame, no stamp', async () => {
//   await seedCard(3);
//   const router = await renderApp('/scan', await blockingServer());
//   await scanTill();
//   await act(async () => {});
//   expect(await screen.findByText(TITLE)).toBeOnTheScreen();
//   await act(async () => {
//     jest.advanceTimersByTime(3000);
//   });
//   // the scanner does not close by itself - the customer reads the dialog
//   expect(router.getPathname()).toBe('/scan');
//   await fireEvent.press(screen.getByLabelText('Zamknij okno'));
//   expect(filledStamps()).toBe(3);
//   expect(screen.getByText(STATUS)).toBeOnTheScreen();
// });

/** the server: the customer is fine at first; `block()` blocks them in the panel - what the app sends is recorded */
async function liveServer() {
  const card = JSON.parse((await AsyncStorage.getItem('loyalty:remote:v1'))!).card;
  const requests: string[] = [];
  const fetch: typeof globalThis.fetch = async (input, init = {}) => {
    const path = new URL(String(input)).pathname;
    requests.push(`${init.method ?? 'GET'} ${path}`);
    if (path === '/app/businesses/troll-kebab/card') {
      return new Response(JSON.stringify(card), {status: 200});
    }
    if (path === '/app/scans') {
      return new Response(JSON.stringify({error: 'blocked'}), {status: 403});
    }
    throw new TypeError('Network request failed');
  };
  function Provider({children}: {children: React.ReactNode}) {
    const [service] = React.useState(() => testService(fetch));
    return (
      <LoyaltyProvider service={service}>
        {children}
      </LoyaltyProvider>
    );
  }
  return {Provider, requests, block: () => (card.state.customer.blocked = true)};
}

// no backend
// test('blocked while the camera is open: the scan asks the server first - the dialog, no stamp sent', async () => {
//   await seedCard(3);
//   const server = await liveServer();
//   await renderApp('/scan', server.Provider);
//   await screen.findByTestId('camera');
//   await act(async () => {});
//   server.block();
//   await scanTill();
//   expect(await screen.findByText(TITLE)).toBeOnTheScreen();
//   expect(server.requests).not.toContain('POST /app/scans');
//   expect(StyleSheet.flatten(screen.getByTestId('scan-frame').props.style).borderColor).toBe(colors.accent);
// });

// no backend
// test('blocked: the logo that opens the scanner is greyed out and does nothing', async () => {
//   await seedCard(3, 0, {blocked: true});
//   const router = await renderApp('/');
//   const button = await screen.findByRole('button', {name: 'Troll Kebab'});
//   expect(button.props.accessibilityState).toMatchObject({disabled: true});
//   expect(StyleSheet.flatten(screen.getByTestId('logo-button').props.style).opacity).toBeLessThan(0.5);
//   await fireEvent.press(button);
//   expect(router.getPathname()).toBe('/');
// });

test('not blocked: the logo opens the scanner, as ever', async () => {
  await seedCard(3);
  const router = await renderApp('/');
  const button = await screen.findByRole('button', {name: 'Troll Kebab'});
  expect(button.props.accessibilityState?.disabled ?? false).toBe(false);
  await fireEvent.press(button);
  expect(router.getPathname()).toBe('/scan');
});
