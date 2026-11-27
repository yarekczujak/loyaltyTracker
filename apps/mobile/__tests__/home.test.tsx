import {Linking} from 'react-native';
import {fireEvent, screen, within} from '@testing-library/react-native';

import {FOOTER_TEXT} from '../src/data/mock';
import {nodesInOrder as hostNodes, renderApp, styleOf} from '../test-utils/loyalty';

const renderHome = () => renderApp('/');

/** the host nodes on the screen, top to bottom */
const nodesInOrder = () => hostNodes(screen.toJSON());

test('the home screen has the stamps', async () => {
  await renderHome();
  expect(await screen.findByText('KARTA STAŁEGO TROLLA')).toBeOnTheScreen();
});

test('there is no scan button', async () => {
  await renderHome();
  await screen.findByLabelText('Troll Kebab');
  expect(screen.queryByText('Skanuj kod przy kasie')).toBeNull();
  expect(screen.queryByText('Odbierz darmowego kebaba')).toBeNull();
});

test('a tap on the logo opens the scanner', async () => {
  const router = await renderHome();
  await fireEvent.press(await screen.findByLabelText('Troll Kebab'));
  expect(await screen.findByTestId('camera')).toBeOnTheScreen();
  expect(router.getPathname()).toBe('/scan');
});

test('the home screen shows the Troll Kebab logo', async () => {
  await renderHome();
  const logo = await screen.findByLabelText('Troll Kebab');
  expect(logo.props.source.testUri).toMatch(/assets\/brand\/logo\.jpeg$/);
});

test('the logo is under the stamps, in the middle of the screen', async () => {
  await renderHome();
  await screen.findByLabelText('Troll Kebab');
  const nodes = nodesInOrder();
  const grid = nodes.findIndex(n => n.props.testID === 'stamp-grid');
  const logo = nodes.findIndex(n => n.props.accessibilityLabel === 'Troll Kebab');
  expect(grid).toBeGreaterThanOrEqual(0);
  expect(logo).toBeGreaterThan(grid);
  expect(screen.getByLabelText('Troll Kebab')).toHaveStyle({alignSelf: 'center'});
});

test('the home screen shows no promotion', async () => {
  await renderHome();
  await screen.findByLabelText('Troll Kebab');
  expect(screen.queryByText('PROMOCJA')).toBeNull();
  expect(screen.queryByText('Trollowy wtorek')).toBeNull();
});

test('there is no bottom tab bar', async () => {
  await renderHome();
  await screen.findByLabelText('Troll Kebab');
  for (const label of ['Karta', 'Promocje', 'Wiadomości', 'Profil']) {
    expect(screen.queryByText(label)).toBeNull();
  }
});

test('the stamps are in 5 rows of 2', async () => {
  await renderHome();
  await screen.findByLabelText('Troll Kebab');
  const rows = screen.getAllByTestId('stamp-row');
  expect(rows).toHaveLength(5);
  for (const row of rows) {
    expect(within(row).getAllByTestId('stamp-slot')).toHaveLength(2);
  }
});

test('there is no top bar with "TROLL KEBAB"', async () => {
  await renderHome();
  await screen.findByLabelText('Troll Kebab');
  expect(screen.queryByText('TROLL KEBAB')).toBeNull();
});

test('the card says what to collect for the reward', async () => {
  await renderHome();
  // a new phone: no card from the server yet, no promotion - the word of thanks in its place
  expect(
    await screen.findByText('Zbierz 10 pieczątek i odbierz Kebab dla najlepszego klienta :) gratis'),
  ).toBeOnTheScreen();
  expect(screen.queryByText(/^Jeszcze/)).toBeNull();
});

const PLACE = 'Karta honorowana w punkcie Dębe Wielkie, ul. Skrzyneckiego 2';

test('under the place: the terms note', async () => {
  await renderHome();
  await screen.findByText(PLACE);
  const nodes = nodesInOrder();
  const place = nodes.findIndex(n => Array.isArray(n.children) && n.children.includes(PLACE));
  const terms = nodes.findIndex(n => Array.isArray(n.children) && n.children.includes(FOOTER_TEXT.terms));
  expect(terms).toBeGreaterThan(place);
});

test('the bottom of the screen names the place, under the logo', async () => {
  await renderHome();
  await screen.findByText(PLACE);
  const nodes = nodesInOrder();
  const logo = nodes.findIndex(n => n.props.accessibilityLabel === 'Troll Kebab');
  const place = nodes.findIndex(n => Array.isArray(n.children) && n.children.includes(PLACE));
  expect(place).toBeGreaterThan(logo);
});

test('a tap on the place opens it in Google Maps', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await renderHome();
  await fireEvent.press(await screen.findByText(PLACE));
  expect(open).toHaveBeenCalledWith('https://maps.app.goo.gl/DNTZVMPrwJ79A1GYA');
  open.mockRestore();
});

test('the home screen does not scroll - its scroll view is only for the pull down (refresh)', async () => {
  await renderHome();
  await screen.findByLabelText('Troll Kebab');
  const scroll = screen.getByTestId('card-scroll');
  // the content is the screen's height, laid out to fit (homeLayout) - nothing below to scroll to, no scroll bar
  expect(styleOf({props: {style: scroll.props.contentContainerStyle}})).toMatchObject({flexGrow: 1});
  expect(scroll.props.showsVerticalScrollIndicator).toBe(false);
  expect(scroll.props.refreshControl).toBeTruthy();
});

test('the logo shrinks into the space left, up to 200 dp', async () => {
  await renderHome();
  expect(await screen.findByLabelText('Troll Kebab')).toHaveStyle({flex: 1, aspectRatio: 1, maxHeight: 200});
});
