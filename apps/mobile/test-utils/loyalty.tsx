import React from 'react';
import {StyleSheet} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {act, screen} from '@testing-library/react-native';
import {renderRouter} from 'expo-router/testing-library';
// import {buildTillQr} from '@loyalty/shared';

import TabsLayout from '../src/app/(tabs)/_layout';
import CardScreen from '../src/app/(tabs)/index';
import InboxScreen from '../src/app/(tabs)/inbox';
import ProfileScreen from '../src/app/(tabs)/profile';
import PromosScreen from '../src/app/(tabs)/promos';
import RewardScreen from '../src/app/reward';
import ScanScreen from '../src/app/scan';
import {LoyaltyProvider} from '../src/context/LoyaltyContext';
import {PROGRAM, PROMOTIONS, TROLL_KEBAB} from '../src/data/mock';
import {createLoyaltyService} from '../src/services/loyaltyService';

/** a promotion running all the time: "mały lawasz" - what the card offers */
export const LAWASZ_PROMOTION = [
  {id: 'lawasz', businessId: 'troll-kebab', title: 'mały lawasz', body: '', validFrom: '2026-01-01', validTo: '2099-12-31'},
];

/** the phone's storage with the card the server gave last: `stamps` stamps (and `redeems` rewards taken) */
export async function seedCard(
  stamps: number,
  redeems = 0,
  {
    blocked = false,
    program = PROGRAM,
    promotions = LAWASZ_PROMOTION,
    tills,
  }: {blocked?: boolean; program?: typeof PROGRAM; promotions?: typeof PROMOTIONS; tills?: string[]} = {},
) {
  const at = '2026-11-26T12:00:00.000Z';
  const event = (type: 'stamp' | 'redeem', i: number) => ({
    id: `${type}${i}`,
    programId: program.id,
    customerId: 'ABCDEF',
    type,
    createdAt: at,
    source: 'till',
  });
  await AsyncStorage.setItem(
    'loyalty:remote:v1',
    JSON.stringify({
      token: 'token-of-the-phone',
      card: {
        business: TROLL_KEBAB,
        program,
        state: {
          customer: {id: 'ABCDEF', joinedAt: at, marketingConsent: true, blocked},
          events: [
            ...Array.from({length: stamps}, (_, i) => event('stamp', i)),
            ...Array.from({length: redeems}, (_, i) => event('redeem', i)),
          ],
          messages: [],
        },
        promotions,
        ...(tills ? {tills} : {}),
      },
      queue: [],
    }),
  );
}

type Fetch = typeof fetch;

/** no internet: every request fails, as on a phone without the network */
export const offlineFetch: Fetch = () => Promise.reject(new TypeError('Network request failed'));

/** the app's client over the phone's storage and the given fetch (by default: no internet) */
export const testService = (fetch: Fetch = offlineFetch) =>
  createLoyaltyService({baseUrl: 'https://api.test', businessId: TROLL_KEBAB.id, program: PROGRAM, storage: AsyncStorage, fetch});

/** the app's provider without the internet and without the developer top-up - a test sees exactly what it seeded */
export function withLoyalty({children}: {children: React.ReactNode}) {
  const [service] = React.useState(() => testService());
  return (
    <LoyaltyProvider service={service}>
      {children}
    </LoyaltyProvider>
  );
}

type HostNode = {type: string; props: Record<string, unknown>; children: unknown};

/** the rendered host nodes in drawing order (later = on top), walked without serializing the props */
export function nodesInOrder(root: unknown) {
  const out: HostNode[] = [];
  const walk = (n: unknown) => {
    if (!n || typeof n !== 'object') {
      return;
    }
    if (Array.isArray(n)) {
      n.forEach(walk);
      return;
    }
    const node = n as HostNode;
    out.push(node);
    walk(node.children);
  };
  walk(root);
  return out;
}

/** the position of the first node whose props match `props`, -1 if none */
export function orderOf(root: unknown, props: Record<string, unknown>) {
  return nodesInOrder(root).findIndex(n => Object.entries(props).every(([k, v]) => n.props[k] === v));
}

/** the camera reads the till's QR code - a real scan, as on the phone */
export async function scanTill() {
  const camera = await screen.findByTestId('camera');
  // no backend: the one code that gives a stamp
  await act(async () => camera.props.onBarcodeScanned({data: 'LT1:TILL:troll-kebab:l-1:5JQPX', type: 'qr'}));
  // await act(async () => camera.props.onBarcodeScanned({data: buildTillQr(TILL), type: 'qr'}));
}

/** all the app's screens */
export const APP_ROUTES = {
  '(tabs)/_layout': TabsLayout,
  '(tabs)/index': CardScreen,
  '(tabs)/promos': PromosScreen,
  '(tabs)/inbox': InboxScreen,
  '(tabs)/profile': ProfileScreen,
  scan: ScanScreen,
  reward: RewardScreen,
};

/** the app at `url`; by default without the developer top-up (withLoyalty) */
export function renderApp(url = '/', wrapper: React.ComponentType<{children: React.ReactNode}> = withLoyalty) {
  return renderRouter(APP_ROUTES, {initialUrl: url, wrapper});
}

/** how the camera permission is (granted, unless set) - for the next render */
export function setCameraPermission(permission: {granted: boolean} | null | undefined) {
  (globalThis as {mockCameraPermission?: unknown}).mockCameraPermission = permission;
}

/** how many stamps the card shows */
export const filledStamps = () =>
  screen.getAllByTestId('stamp-slot').filter(s => s.props.accessibilityState?.selected).length;

/** a rendered node's style, flattened */
export const styleOf = (node: {props: Record<string, unknown>}) =>
  StyleSheet.flatten(node.props.style as never) as Record<string, unknown>;
