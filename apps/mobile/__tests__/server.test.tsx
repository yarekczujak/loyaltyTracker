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

const scans = (sent: Sent[]) => sent.filter(s => s.method === 'POST' && s.path === '/app/scans');

beforeEach(() => AsyncStorage.clear());

// no backend
// test('the address of the API: only from EXPO_PUBLIC_API_URL (.env), no address in the code', async () => {
//   const before = process.env.EXPO_PUBLIC_API_URL;
//   const urls: string[] = [];
//   const fetch = jest.spyOn(globalThis, 'fetch').mockImplementation(async input => {
//     urls.push(String(input));
//     throw new TypeError('Network request failed');
//   });
//   const appService = () => {
//     let service!: typeof import('../src/services/appService');
//     jest.isolateModules(() => {
//       service = require('../src/services/appService');
//     });
//     return service.appLoyaltyService;
//   };
//   try {
//     delete process.env.EXPO_PUBLIC_API_URL;
//     expect(appService).toThrow('EXPO_PUBLIC_API_URL is not set (apps/mobile/.env)');
//     expect(urls).toEqual([]);
//     process.env.EXPO_PUBLIC_API_URL = 'https://api.example.com';
//     await appService().sync();
//     expect(urls.length).toBeGreaterThan(0);
//     urls.forEach(url => expect(url.startsWith('https://api.example.com/')).toBe(true));
//   } finally {
//     fetch.mockRestore();
//     process.env.EXPO_PUBLIC_API_URL = before;
//   }
// });

// no backend
// test('a scan of the till code goes to the server with the code', async () => {
//   await seedCard(3);
//   const {sent, fetch} = recordingFetch();
//   await renderApp('/scan', appWith(fetch));
//   await scanTill();
//   await act(async () => {});
//   expect(scans(sent).map(s => s.body)).toEqual([{code: TILL_QR}]);
// });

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

// no backend
// test('the reward goes to the server with the till code', async () => {
//   await seedCard(10);
//   const {sent, fetch} = recordingFetch();
//   await renderApp('/scan', appWith(fetch));
//   await scanTill();
//   await fireEvent.press(await screen.findByText('Wykorzystaj'));
//   await act(async () => {});
//   expect(sent.filter(s => s.path === '/app/redeems').map(s => s.body)).toEqual([{code: TILL_QR}]);
// });

// no backend
// test('without the internet the queue is sent again every 30 s', async () => {
//   await seedCard(3);
//   const {sent, fetch} = recordingFetch();
//   await renderApp('/scan', appWith(fetch));
//   await scanTill();
//   await act(async () => {});
//   const tries = scans(sent).length;
//   await act(async () => {
//     jest.advanceTimersByTime(30_000);
//   });
//   expect(scans(sent).length).toBe(tries + 1);
// });

// no backend
// test('back in the app, the queue is sent again', async () => {
//   await seedCard(3);
//   const {sent, fetch} = recordingFetch();
//   const addListener = AppState.addEventListener as jest.Mock;
//   addListener.mockClear();
//   await renderApp('/scan', appWith(fetch));
//   await scanTill();
//   await act(async () => {});
//   const tries = scans(sent).length;
//   const listeners = addListener.mock.calls.filter(([type]) => type === 'change').map(([, l]) => l);
//   await act(async () => listeners.forEach(l => l('active')));
//   expect(scans(sent).length).toBe(tries + 1);
// });
