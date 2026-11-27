import AsyncStorage from '@react-native-async-storage/async-storage';
import {screen} from '@testing-library/react-native';

import {PROGRAM} from '../src/data/mock';
import {filledStamps, renderApp, seedCard} from '../test-utils/loyalty';

/** a program on the server with other numbers - the app does not take them */
const FIVE = {...PROGRAM, stampsRequired: 5, rewardName: 'cola'};

beforeEach(() => AsyncStorage.clear());

test('10 stamps, fixed - whatever the program on the server says', async () => {
  await seedCard(5, 0, {program: FIVE});
  await renderApp('/');
  await screen.findByLabelText('Troll Kebab');
  expect(screen.getAllByTestId('stamp-slot')).toHaveLength(10);
  expect(filledStamps()).toBe(5);
  // 5 of 10: not full
  expect(screen.queryByText(/Karta pełna/)).toBeNull();
  expect(screen.getByText(/^Zbierz 10 pieczątek/)).toBeOnTheScreen();
});

test("the program's reward name is not shown anywhere", async () => {
  await seedCard(3, 0, {program: FIVE});
  await renderApp('/');
  await screen.findByLabelText('Troll Kebab');
  expect(screen.queryByText(/cola/)).toBeNull();
});
