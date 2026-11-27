import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {act, screen} from '@testing-library/react-native';

import * as config from '../src/config';
import {LoyaltyProvider} from '../src/context/LoyaltyContext';
import {filledStamps, renderApp, testService} from '../test-utils/loyalty';

beforeEach(() => AsyncStorage.clear());

test('no top-up at all - also in development (__DEV__) a new card starts empty, no scan is sent', async () => {
  expect('DEV_FILL_TO' in config).toBe(false);
  const sent: string[] = [];
  const fetch: typeof globalThis.fetch = async (input, init = {}) => {
    sent.push(`${init.method ?? 'GET'} ${new URL(String(input)).pathname}`);
    throw new TypeError('Network request failed');
  };
  function Provider({children}: {children: React.ReactNode}) {
    const [service] = React.useState(() => testService(fetch));
    return <LoyaltyProvider service={service}>{children}</LoyaltyProvider>;
  }
  await renderApp('/', Provider);
  await screen.findByLabelText('Troll Kebab');
  await act(async () => {});
  expect(filledStamps()).toBe(0);
  expect(sent).not.toContain('POST /app/scans');
});
