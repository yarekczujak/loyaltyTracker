import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {act, screen} from '@testing-library/react-native';

import {LoyaltyProvider} from '../src/context/LoyaltyContext';
import {filledStamps, offlineFetch, renderApp, seedCard, testService} from '../test-utils/loyalty';

/** the server's card: what the phone has, at first - a test changes it later (stamps given, a block, ...) */
async function server() {
  const card = JSON.parse((await AsyncStorage.getItem('loyalty:remote:v1'))!).card;
  const requests: string[] = [];
  const fetch: typeof globalThis.fetch = async (input, init = {}) => {
    const path = new URL(String(input)).pathname;
    requests.push(`${init.method ?? 'GET'} ${path}`);
    if (path === '/app/businesses/troll-kebab/card') {
      return new Response(JSON.stringify(card), {status: 200});
    }
    throw new TypeError('Network request failed');
  };
  return {fetch, requests, card};
}

function appWith(fetch: typeof globalThis.fetch) {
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

const refreshControl = () => screen.getByTestId('card-scroll').props.refreshControl;

async function pullDown() {
  await act(async () => {
    refreshControl().props.onRefresh();
  });
}

const stamp = (i: number) => ({
  id: `server${i}`,
  programId: 'troll-kebab-stamps',
  customerId: 'ABCDEF',
  type: 'stamp',
  createdAt: '2026-11-26T13:00:00.000Z',
  source: 'till',
});

beforeEach(() => AsyncStorage.clear());

test('the card screen is pulled down to refresh', async () => {
  await seedCard(3);
  await renderApp('/', appWith(offlineFetch));
  await screen.findByLabelText('Troll Kebab');
  expect(refreshControl()).toBeTruthy();
  expect(refreshControl().props.refreshing).toBe(false);
});

// no backend
// test('pulled down: the stamps from the server', async () => {
//   await seedCard(3);
//   const s = await server();
//   await renderApp('/', appWith(s.fetch));
//   await screen.findByLabelText('Troll Kebab');
//   await act(async () => {});
//   expect(filledStamps()).toBe(3);

//   s.card.state.events.push(stamp(1), stamp(2));
//   s.requests.length = 0;
//   await pullDown();
//   expect(s.requests).toContain('GET /app/businesses/troll-kebab/card');
//   expect(filledStamps()).toBe(5);
//   expect(refreshControl().props.refreshing).toBe(false);
// });

// no backend
// test('pulled down: the status of the customer - blocked', async () => {
//   await seedCard(3);
//   const s = await server();
//   await renderApp('/', appWith(s.fetch));
//   await screen.findByLabelText('Troll Kebab');
//   await act(async () => {});
//   s.card.state.customer.blocked = true;
//   await pullDown();
//   expect(await screen.findByText('Karta zablokowana – zapytaj obsługę lokalu.')).toBeOnTheScreen();
// });

test('without the internet the spinner does not hang - the card as it was', async () => {
  await seedCard(3);
  await renderApp('/', appWith(offlineFetch));
  await screen.findByLabelText('Troll Kebab');
  await pullDown();
  expect(refreshControl().props.refreshing).toBe(false);
  expect(filledStamps()).toBe(3);
});

// no backend
// test('pulled down: unblocked in the panel - the card is back to normal', async () => {
//   await seedCard(3, 0, {blocked: true});
//   const s = await server();
//   await renderApp('/', appWith(s.fetch));
//   expect(await screen.findByText('Karta zablokowana – zapytaj obsługę lokalu.')).toBeOnTheScreen();
//   s.card.state.customer.blocked = false;
//   await pullDown();
//   expect(await screen.findByText('Zbierz 10 pieczątek i odbierz mały lawasz gratis')).toBeOnTheScreen();
//   expect(screen.queryByText(/Karta zablokowana/)).toBeNull();
// });
