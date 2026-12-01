import React from 'react';
import {Alert, StyleSheet} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {act, fireEvent, screen} from '@testing-library/react-native';
import {cardProgress} from '@loyalty/shared';

import {LoyaltyProvider, STAMPS_REQUIRED} from '../src/context/LoyaltyContext';
import {colors} from '../src/theme';
import {filledStamps, renderApp, scanTill, seedCard, testService, withLoyalty} from '../test-utils/loyalty';

/** the full card's dialog (the scanner's and the logo's) - its lines broken (\n), matched with the white space collapsed */
const MESSAGE = 'Wykorzystaj pieczątki i odbierz mały lawasz Pokaż następny ekran przy kasie.';

async function scanFullCard() {
  await seedCard(10);
  const router = await renderApp('/scan');
  await scanTill();
  return router;
}

let alert: jest.SpyInstance;
beforeEach(async () => {
  await AsyncStorage.clear();
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => alert.mockRestore());

test('a full card opens the app’s own dialog, not the system one', async () => {
  await scanFullCard();
  expect(await screen.findByText('Masz pełną kartę!')).toBeOnTheScreen();
  expect(screen.getByText(MESSAGE)).toBeOnTheScreen();
  expect(alert).not.toHaveBeenCalled();
});

test('the dialog has no "not now" button - an X in its corner instead', async () => {
  await scanFullCard();
  await screen.findByText('Masz pełną kartę!');
  expect(screen.queryByText('Nie teraz')).toBeNull();
  expect(screen.getByLabelText('Zamknij okno')).toBeOnTheScreen();
  expect(StyleSheet.flatten(screen.getByText('Masz pełną kartę!').props.style).color).toBe(colors.reward);
});

test('the X closes the dialog and goes back to the card', async () => {
  const router = await scanFullCard();
  await fireEvent.press(await screen.findByLabelText('Zamknij okno'));
  expect(screen.queryByText('Masz pełną kartę!')).toBeNull();
  expect(router.getPathname()).toBe('/');
});

test('"Wykorzystaj" takes the reward and shows the reward screen', async () => {
  const router = await scanFullCard();
  await fireEvent.press(await screen.findByText('Wykorzystaj'));
  expect(await screen.findByText('MAŁY LAWASZ GRATIS')).toBeOnTheScreen();
  expect(router.getPathname()).toBe('/reward');
});

describe('a code that is not the till code', () => {
  async function scanOtherCode() {
    const router = await renderApp('/scan');
    const camera = await screen.findByTestId('camera');
    await act(async () => camera.props.onBarcodeScanned({data: 'https://example.com', type: 'qr'}));
    return router;
  }

  test('opens the app’s own dialog, not the system one', async () => {
    await scanOtherCode();
    expect(await screen.findByText('To nie ten kod')).toBeOnTheScreen();
    expect(screen.getByText('Zeskanuj kod Troll Kebab, który pokażemy Ci przy kasie.')).toBeOnTheScreen();
    expect(alert).not.toHaveBeenCalled();
  });

  test('its title is in the warning colour (the orange of "KEBAB"), not the reward green', async () => {
    await scanOtherCode();
    const title = await screen.findByText('To nie ten kod');
    expect(StyleSheet.flatten(title.props.style).color).toBe(colors.accent);
  });

  test('the X closes it, the scanner stays open and scans again', async () => {
    const router = await scanOtherCode();
    await fireEvent.press(await screen.findByLabelText('Zamknij okno'));
    expect(screen.queryByText('To nie ten kod')).toBeNull();
    expect(router.getPathname()).toBe('/scan');
    await scanTill();
    // the stamp is taken: the frame turns green
    expect(StyleSheet.flatten(screen.getByTestId('scan-frame').props.style).borderColor).toBe(colors.reward);
  });
});

describe('a good scan', () => {
  test('shows no text under the frame - the green frame says it', async () => {
    await seedCard(3);
    await renderApp('/scan');
    await scanTill();
    expect(StyleSheet.flatten(screen.getByTestId('scan-frame').props.style).borderColor).toBe(colors.reward);
    expect(screen.queryByText(/Pieczątka|Jeszcze|Karta pełna|Tapnij logo/)).toBeNull();
  });
});

test('the scanner has no demo button - a stamp comes only from scanning the till code', async () => {
  await seedCard(3);
  await renderApp('/scan');
  await screen.findByTestId('camera');
  expect(screen.queryByText('Symuluj skan kodu z kasy')).toBeNull();
  expect(screen.queryByText(/DEMO/)).toBeNull();
  expect(screen.queryByTestId('demo-panel')).toBeNull();
});

describe('a till removed in the panel', () => {
  // no backend
  // test('its code: "To nie ten kod", no stamp', async () => {
  //   await seedCard(3, 0, {tills: ['lokal-2']});
  //   await renderApp('/scan');
  //   await scanTill();
  //   expect(await screen.findByText('To nie ten kod')).toBeOnTheScreen();
  //   expect(StyleSheet.flatten(screen.getByTestId('scan-frame').props.style).borderColor).toBe(colors.accent);
  // });

  test('a till that works: the stamp, as ever', async () => {
    await seedCard(3, 0, {tills: ['lokal-1']});
    await renderApp('/scan');
    await scanTill();
    expect(StyleSheet.flatten(screen.getByTestId('scan-frame').props.style).borderColor).toBe(colors.reward);
  });
});

// no backend
// test('an old code (of a till added again, or printed before): the server says so - "To nie ten kod", no stamp', async () => {
//   await seedCard(3);
//   const sent: string[] = [];
//   const fetch: typeof globalThis.fetch = async (input, init = {}) => {
//     const path = new URL(String(input)).pathname;
//     sent.push(`${init.method ?? 'GET'} ${path}`);
//     if (path === '/app/tills/check') {
//       return new Response(JSON.stringify({ok: false}), {status: 200});
//     }
//     throw new TypeError('Network request failed');
//   };
//   function Provider({children}: {children: React.ReactNode}) {
//     const [service] = React.useState(() => testService(fetch));
//     return (
//       <LoyaltyProvider service={service}>
//         {children}
//       </LoyaltyProvider>
//     );
//   }
//   await renderApp('/scan', Provider);
//   await scanTill();
//   expect(await screen.findByText('To nie ten kod')).toBeOnTheScreen();
//   expect(sent).not.toContain('POST /app/scans');
//   expect(StyleSheet.flatten(screen.getByTestId('scan-frame').props.style).borderColor).toBe(colors.accent);
// });

describe('a full card (10 stamps): the logo asks first - the scanner does not open', () => {
  async function tapLogo() {
    await seedCard(10);
    const router = await renderApp('/');
    await fireEvent.press(await screen.findByLabelText('Troll Kebab'));
    return router;
  }

  test('the dialog of the full card, on the card - no scanner', async () => {
    const router = await tapLogo();
    expect(await screen.findByText('Masz pełną kartę!')).toBeOnTheScreen();
    expect(screen.getByText(MESSAGE)).toBeOnTheScreen();
    expect(router.getPathname()).toBe('/');
    expect(screen.queryByTestId('camera')).toBeNull();
  });

  test('its text is centred', async () => {
    await tapLogo();
    const message = await screen.findByText(MESSAGE);
    expect(StyleSheet.flatten(message.props.style).textAlign).toBe('center');
  });

  test('"Wykorzystaj": the reward screen at once, the card is empty after it', async () => {
    const router = await tapLogo();
    await fireEvent.press(await screen.findByText('Wykorzystaj'));
    expect(await screen.findByText('MAŁY LAWASZ GRATIS')).toBeOnTheScreen();
    expect(router.getPathname()).toBe('/reward');
    const {program, state} = await testService().load();
    expect(cardProgress({...program, stampsRequired: STAMPS_REQUIRED}, state.events).filled).toBe(0);
  });

  test('after the reward ("Gotowe"): the card is empty, the logo opens the scanner again', async () => {
    const router = await tapLogo();
    await fireEvent.press(await screen.findByText('Wykorzystaj'));
    await fireEvent.press(await screen.findByText('Gotowe'));
    expect(router.getPathname()).toBe('/');
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    expect(filledStamps()).toBe(0);
    await fireEvent.press(screen.getByLabelText('Troll Kebab'));
    expect(screen.queryByText('Masz pełną kartę!')).toBeNull();
    expect(await screen.findByTestId('camera')).toBeOnTheScreen();
    expect(router.getPathname()).toBe('/scan');
  });

  test('the X: no reward - the dialog closes, the card stays full, no scanner', async () => {
    const router = await tapLogo();
    await fireEvent.press(await screen.findByLabelText('Zamknij okno'));
    expect(screen.queryByText('Masz pełną kartę!')).toBeNull();
    expect(router.getPathname()).toBe('/');
    expect(filledStamps()).toBe(10);
  });
});

test('a card that is not full (9 stamps): the logo opens the scanner, as ever', async () => {
  await seedCard(9);
  const router = await renderApp('/');
  await fireEvent.press(await screen.findByLabelText('Troll Kebab'));
  expect(await screen.findByTestId('camera')).toBeOnTheScreen();
  expect(router.getPathname()).toBe('/scan');
});
