import AsyncStorage from '@react-native-async-storage/async-storage';
import {fireEvent, screen} from '@testing-library/react-native';

import {renderApp, seedCard} from '../test-utils/loyalty';

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

const promo = (over = {}) => ({
  id: 'p1',
  businessId: 'troll-kebab',
  title: 'Trollowy wtorek - XXL w cenie dużego',
  body: 'W każdy wtorek kebab XXL w cenie dużego.',
  validFrom: day(-1),
  validTo: day(5),
  ...over,
});

beforeEach(() => AsyncStorage.clear());

test('the full card: "Tapnij logo i odbierz nagrodę!" - not the promotion\'s title', async () => {
  await seedCard(10, 0, {promotions: [promo()]});
  await renderApp('/');
  expect(await screen.findByText('Tapnij logo i odbierz nagrodę!')).toBeOnTheScreen();
  expect(screen.queryByText(/Trollowy wtorek/)).toBeNull();
});

test('no promotion running (over, or not yet): "MAŁY LAWASZ :)" there', async () => {
  await seedCard(10, 0, {promotions: [promo({validFrom: day(-10), validTo: day(-1)}), promo({id: 'p2', validFrom: day(2), validTo: day(9)})]});
  await renderApp('/');
  await fireEvent.press(await screen.findByLabelText('Troll Kebab'));
  expect(
    await screen.findByText('Wykorzystaj pieczątki i odbierz MAŁY LAWASZ :) Pokaż następny ekran przy kasie.'),
  ).toBeOnTheScreen();
});

test("no promotion's title under the stamps", async () => {
  await seedCard(3, 0, {promotions: [promo()]});
  await renderApp('/');
  await screen.findByLabelText('Troll Kebab');
  expect(screen.queryByTestId('promo-title')).toBeNull();
  expect(screen.queryByText('Trollowy wtorek - XXL w cenie dużego')).toBeNull();
});

test("the reward screen: the promotion's title once - in the big text, no line of it under", async () => {
  await seedCard(10, 1, {promotions: [promo()]});
  await renderApp('/reward');
  expect(await screen.findByText('TROLLOWY WTOREK - XXL W CENIE DUŻEGO GRATIS')).toBeOnTheScreen();
  expect(screen.queryByTestId('reward-promo')).toBeNull();
  expect(screen.queryByText('Trollowy wtorek - XXL w cenie dużego')).toBeNull();
});

test("instead of the program's reward - the promotion's title: on the card", async () => {
  await seedCard(3, 0, {promotions: [promo({title: 'cola dla trolla'})]});
  await renderApp('/');
  expect(await screen.findByText('Zbierz 10 pieczątek i odbierz cola dla trolla gratis')).toBeOnTheScreen();
});

test("instead of the program's reward - the promotion's title: in the full card dialog and on the reward screen", async () => {
  await seedCard(10, 0, {promotions: [promo({title: 'cola dla trolla'})]});
  await renderApp('/');
  await fireEvent.press(await screen.findByLabelText('Troll Kebab'));
  expect(
    await screen.findByText('Wykorzystaj pieczątki i odbierz cola dla trolla Pokaż następny ekran przy kasie.'),
  ).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Wykorzystaj'));
  expect(await screen.findByText('COLA DLA TROLLA GRATIS')).toBeOnTheScreen();
});
