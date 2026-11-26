import AsyncStorage from '@react-native-async-storage/async-storage';
import {screen, within} from '@testing-library/react-native';

import {SCREEN_PAD} from '../src/utils/layout';
import {renderApp, seedCard, styleOf} from '../test-utils/loyalty';

beforeEach(() => AsyncStorage.clear());

test('the card screen shows the customer number - the one the staff finds in the panel', async () => {
  await seedCard(3);
  await renderApp('/');
  expect(await screen.findByText('Nr klienta: ABC-DEF')).toBeOnTheScreen();
});

test('upright along the left edge, at the height of the logo that opens the scanner', async () => {
  await seedCard(3);
  await renderApp('/');
  const text = await screen.findByText('Nr klienta: ABC-DEF');
  expect(styleOf(text).transform).toEqual([{rotate: '-90deg'}]);

  const strip = screen.getByTestId('customer-number');
  // by the left edge, a few points off it (at the very edge it can't be read) - nothing on the card moves for it
  expect(styleOf(strip)).toMatchObject({position: 'absolute', left: -SCREEN_PAD + 6, width: SCREEN_PAD, top: 0, bottom: 0});
  // beside the logo: in the same box, as tall as it
  const area = within(screen.getByTestId('logo-area'));
  expect(area.getByTestId('customer-number')).toBe(strip);
  expect(area.getByLabelText('Troll Kebab')).toBeOnTheScreen();
});

test('no number yet (the first start, before the server gave one): nothing shown', async () => {
  await renderApp('/');
  await screen.findByLabelText('Troll Kebab');
  expect(screen.queryByText(/Nr klienta/)).toBeNull();
});
