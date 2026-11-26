import React from 'react';
import {AppState} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {act, fireEvent, screen} from '@testing-library/react-native';

import {LoyaltyProvider} from '../src/context/LoyaltyContext';
import {filledStamps, renderApp, scanTill, seedCard, testService} from '../test-utils/loyalty';

const TILL_QR = 'LT1:TILL:troll-kebab:lokal-1';

type Sent = {method: string; path: string; body: unknown};

/**
 * A server that gives an account, then has no internet for the rest: what the app tried to send is recorded,
 * everything stays in the queue.
 */
function recordingFetch() {
  const sent: Sent[] = [];
  const fetch: typeof globalThis.fetch = async (input, init = {}) => {
    const path = new URL(String(input)).pathname;
    sent.push({method: init.method ?? 'GET', path, body: init.body ? JSON.parse(String(init.body)) : undefined});
    if (path === '/app/customers') {
      return new Response(JSON.stringify({token: 't', customer: {id: 'ABCDEF', joinedAt: '2026-11-26T12:00:00Z'}}), {
        status: 201,
      });
    }
    throw new TypeError('Network request failed');
  };
  return {sent, fetch};
}

function appWith(fetch: typeof globalThis.fetch, devFillTo: number | null = null) {
  function Provider({children}: {children: React.ReactNode}) {
    const [service] = React.useState(() => testService(fetch));
    return (
      <LoyaltyProvider service={service} devFillTo={devFillTo}>
        {children}
      </LoyaltyProvider>
    );
  }
  return Provider;
}

const scans = (sent: Sent[]) => sent.filter(s => s.method === 'POST' && s.path === '/app/scans');

beforeEach(() => AsyncStorage.clear());

test('the address of the API: the dev tunnel, unless EXPO_PUBLIC_API_URL says otherwise', () => {
  const before = process.env.EXPO_PUBLIC_API_URL;
  try {
    delete process.env.EXPO_PUBLIC_API_URL;
    jest.isolateModules(() => {
      expect(require('../src/config').API_URL).toBe('https://n5xf425v-443.eun1.devtunnels.ms');
    });
    process.env.EXPO_PUBLIC_API_URL = 'https://api.example.com';
    jest.isolateModules(() => {
      expect(require('../src/config').API_URL).toBe('https://api.example.com');
    });
  } finally {
    process.env.EXPO_PUBLIC_API_URL = before;
  }
});

test('a scan of the till code goes to the server with the code', async () => {
  await seedCard(3);
  const {sent, fetch} = recordingFetch();
  await renderApp('/scan', appWith(fetch));
  await scanTill();
  await act(async () => {});
  expect(scans(sent).map(s => s.body)).toEqual([{code: TILL_QR}]);
});

test('without the internet the stamp is on the card at once', async () => {
  await seedCard(3);
  const {fetch} = recordingFetch();
  await renderApp('/scan', appWith(fetch));
  await scanTill();
  await act(async () => {
    jest.advanceTimersByTime(2000);
  });
  await screen.findByLabelText('Troll Kebab');
  expect(filledStamps()).toBe(4);
});

test('the reward goes to the server with the till code', async () => {
  await seedCard(10);
  const {sent, fetch} = recordingFetch();
  await renderApp('/scan', appWith(fetch));
  await scanTill();
  await fireEvent.press(await screen.findByText('Wykorzystaj'));
  await act(async () => {});
  expect(sent.filter(s => s.path === '/app/redeems').map(s => s.body)).toEqual([{code: TILL_QR}]);
});

test('without the internet the queue is sent again every 30 s', async () => {
  await seedCard(3);
  const {sent, fetch} = recordingFetch();
  await renderApp('/scan', appWith(fetch));
  await scanTill();
  await act(async () => {});
  const tries = scans(sent).length;
  await act(async () => {
    jest.advanceTimersByTime(30_000);
  });
  expect(scans(sent).length).toBe(tries + 1);
});

test('back in the app, the queue is sent again', async () => {
  await seedCard(3);
  const {sent, fetch} = recordingFetch();
  const addListener = AppState.addEventListener as jest.Mock;
  addListener.mockClear();
  await renderApp('/scan', appWith(fetch));
  await scanTill();
  await act(async () => {});
  const tries = scans(sent).length;
  const listeners = addListener.mock.calls.filter(([type]) => type === 'change').map(([, l]) => l);
  await act(async () => listeners.forEach(l => l('active')));
  expect(scans(sent).length).toBe(tries + 1);
});

test('in development the card is filled up by scans of the mock till code - the server takes them as any scan', async () => {
  const {sent, fetch} = recordingFetch();
  await renderApp('/', appWith(fetch, 10));
  await screen.findByLabelText('Troll Kebab');
  await act(async () => {});
  expect(filledStamps()).toBe(10);
  // the first one sent; without the internet the other 9 wait in the queue behind it
  expect(scans(sent)[0].body).toEqual({code: TILL_QR});
});
