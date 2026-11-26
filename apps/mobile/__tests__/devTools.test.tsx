import AsyncStorage from '@react-native-async-storage/async-storage';
import {screen} from '@testing-library/react-native';

import {renderApp, withLoyalty} from '../test-utils/loyalty';

const dev = globalThis as {__DEV__?: boolean};
const before = dev.__DEV__;

beforeEach(() => AsyncStorage.clear());
afterEach(() => {
  dev.__DEV__ = before;
});

const renderProfile = () => renderApp('/profile');

test('a development build (__DEV__) has the "clear the demo data" button', async () => {
  dev.__DEV__ = true;
  await renderProfile();
  expect(await screen.findByText('Wyczyść dane demo')).toBeOnTheScreen();
});

test('a release build has no demo tools', async () => {
  dev.__DEV__ = false;
  await renderProfile();
  await screen.findByText('TWÓJ NUMER KLIENTA');
  expect(screen.queryByText('Wyczyść dane demo')).toBeNull();
});
