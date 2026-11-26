import AsyncStorage from '@react-native-async-storage/async-storage';
import {fireEvent, screen} from '@testing-library/react-native';

import {PROGRAM} from '../src/data/mock';
import {filledStamps, renderApp, scanTill, seedCard} from '../test-utils/loyalty';

/** the program as the panel set it: 5 stamps for a cola */
const FIVE = {...PROGRAM, stampsRequired: 5, rewardName: 'cola'};

beforeEach(() => AsyncStorage.clear());

test('the card has as many places as the program says', async () => {
  await seedCard(2, 0, {program: FIVE});
  await renderApp('/');
  await screen.findByLabelText('Troll Kebab');
  expect(screen.getAllByTestId('stamp-slot')).toHaveLength(5);
  expect(filledStamps()).toBe(2);
  expect(screen.getByText('Zbierz 5 pieczątek i odbierz cola gratis')).toBeOnTheScreen();
});

test("the program's reward: on the full card, in the dialog, on the reward screen", async () => {
  await seedCard(5, 0, {program: FIVE});
  await renderApp('/');
  expect(await screen.findByText('Karta pełna! Zeskanuj kod przy kasie i odbierz cola.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByLabelText('Troll Kebab'));
  await scanTill();
  expect(await screen.findByText('Wykorzystać 5 pieczątek na cola gratis? Pokaż następny ekran przy kasie.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Wykorzystaj'));
  expect(await screen.findByText('COLA GRATIS')).toBeOnTheScreen();
});
