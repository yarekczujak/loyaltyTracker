import {StyleSheet} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {screen, within} from '@testing-library/react-native';

import {colors} from '../src/theme';
import {renderApp, seedCard, styleOf, withLoyalty} from '../test-utils/loyalty';

const render = () => renderApp('/');

beforeEach(() => AsyncStorage.clear());

test('each stamped slot is stamped with the monochrome troll ink stamp', async () => {
  await seedCard(3);
  await render();
  await screen.findByLabelText('Troll Kebab');
  const slots = screen.getAllByTestId('stamp-slot');
  const stamped = slots.filter(s => s.props.accessibilityState?.selected);
  expect(stamped).toHaveLength(3);
  for (const slot of stamped) {
    expect(within(slot).getByTestId('slot-stamp').props.source.testUri).toMatch(/assets\/brand\/stamp-small\.png$/);
  }
  for (const slot of slots.filter(s => !s.props.accessibilityState?.selected)) {
    expect(within(slot).queryByTestId('slot-stamp')).toBeNull();
  }
});

test('the full card: the reward slot is stamped with the troll too - nothing else in it', async () => {
  await seedCard(10);
  await render();
  await screen.findByLabelText('Troll Kebab');
  const slots = screen.getAllByTestId('stamp-slot');
  expect(within(slots[9]).getByTestId('slot-stamp')).toBeOnTheScreen();
  expect(within(slots[9]).queryByText('GRATIS')).toBeNull();
});

test('the reward slot (10th) is green - just green, no gift, no label', async () => {
  await seedCard(3);
  await render();
  await screen.findByLabelText('Troll Kebab');
  const slots = screen.getAllByTestId('stamp-slot');
  expect(styleOf(slots[9]).backgroundColor).toBe(colors.reward);
  expect(within(slots[9]).queryByText('GRATIS')).toBeNull();
  expect(slots[9].children).toHaveLength(0);
});

test('the reward slot stays green when stamped', async () => {
  await seedCard(10);
  await render();
  await screen.findByLabelText('Troll Kebab');
  const slots = screen.getAllByTestId('stamp-slot');
  expect(styleOf(slots[9]).backgroundColor).toBe(colors.reward);
  expect(styleOf(slots[8]).backgroundColor).toBe(colors.accent);
});

test('an empty slot (1-9) is an orange circle - no number', async () => {
  await seedCard(3);
  await render();
  await screen.findByLabelText('Troll Kebab');
  const empty = screen
    .getAllByTestId('stamp-slot')
    .slice(0, 9)
    .filter(s => !s.props.accessibilityState?.selected);
  for (const slot of empty) {
    expect(styleOf(slot).backgroundColor).toBe(colors.accent);
    expect(within(slot).queryByText(/^\d+$/)).toBeNull();
  }
});

test('a stamped slot: the troll inked on the orange circle - big, tilted, off the centre, cut at the edge', async () => {
  await seedCard(4);
  await render();
  await screen.findByLabelText('Troll Kebab');
  const stamped = screen.getAllByTestId('stamp-slot').filter(s => s.props.accessibilityState?.selected);
  const rotations = new Set<string>();
  for (const slot of stamped) {
    const ring = styleOf(slot);
    expect(ring.backgroundColor).toBe(colors.accent);
    expect(ring.overflow).toBe('hidden');
    const troll = styleOf(within(slot).getByTestId('slot-stamp'));
    // a bit larger than the circle - the circle cuts it
    expect(troll.width as number).toBeGreaterThanOrEqual(1.1 * (ring.width as number));
    const transform = troll.transform as Record<string, string | number>[];
    rotations.add(String(transform.find(t => 'rotate' in t)!.rotate));
    expect(transform.some(t => 'translateX' in t)).toBe(true);
    expect(transform.some(t => 'skewX' in t) && transform.some(t => 'skewY' in t)).toBe(true);
  }
  // not all tilted the same
  expect(rotations.size).toBeGreaterThan(1);
});

test('the 10th stamp is turned by 1-4 quarter turns, plus the usual hand tilt', async () => {
  await seedCard(10);
  await render();
  await screen.findByLabelText('Troll Kebab');
  const slots = screen.getAllByTestId('stamp-slot');
  const angle = (slot: (typeof slots)[number]) => {
    const transform = styleOf(within(slot).getByTestId('slot-stamp')).transform as Record<string, string>[];
    return parseFloat(transform.find(t => 'rotate' in t)!.rotate);
  };
  const tenth = angle(slots[9]);
  const turns = Math.round(tenth / 90);
  expect([1, 2, 3, 4]).toContain(turns);
  expect(Math.abs(tenth - turns * 90)).toBeLessThanOrEqual(18);
  for (const slot of slots.slice(0, 9)) {
    expect(Math.abs(angle(slot))).toBeLessThanOrEqual(18);
  }
});
