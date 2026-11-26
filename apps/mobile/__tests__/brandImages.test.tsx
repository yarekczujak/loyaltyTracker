import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {act, fireEvent, screen} from '@testing-library/react-native';

import {LoyaltyProvider} from '../src/context/LoyaltyContext';
import {createAssetCache, type Files} from '../src/services/assetCache';
import {renderApp, scanTill, seedCard, testService} from '../test-utils/loyalty';

const SERVER = {
  logo: '/app/businesses/troll-kebab/assets/logo?v=aaaaaaaaaaaa',
  scan: '/app/businesses/troll-kebab/assets/scan?v=bbbbbbbbbbbb',
  stamp: '/app/businesses/troll-kebab/assets/stamp?v=cccccccccccc',
  'stamp-small': '/app/businesses/troll-kebab/assets/stamp-small?v=dddddddddddd',
};

/** the phone's files: what was downloaded, where to */
function fakeFiles({failing = false} = {}) {
  const saved = new Set<string>();
  const downloads: string[] = [];
  const files: Files = {
    download: async (url, name) => {
      downloads.push(url);
      if (failing) {
        throw new Error('Network request failed');
      }
      const uri = `file:///data/brand/${name}`;
      saved.add(uri);
      return uri;
    },
    remove: uri => {
      saved.delete(uri);
    },
    exists: uri => saved.has(uri),
  };
  return {files, downloads, saved};
}

/** a card from the server with the business's images */
async function seedCardWithImages(stamps: number, assets: Partial<typeof SERVER> = SERVER) {
  await seedCard(stamps);
  const saved = JSON.parse((await AsyncStorage.getItem('loyalty:remote:v1'))!);
  saved.card.assets = assets;
  await AsyncStorage.setItem('loyalty:remote:v1', JSON.stringify(saved));
}

function appWith(files: Files) {
  function Provider({children}: {children: React.ReactNode}) {
    const [service] = React.useState(() => testService());
    const [images] = React.useState(() => createAssetCache({baseUrl: 'https://api.test', storage: AsyncStorage, files}));
    return (
      <LoyaltyProvider service={service} images={images} devFillTo={null}>
        {children}
      </LoyaltyProvider>
    );
  }
  return Provider;
}

const sourceOf = (node: {props: Record<string, unknown>}) => node.props.source as {uri?: string; testUri?: string};

/** the downloads in the background are done */
const settle = () =>
  act(async () => {
    jest.advanceTimersByTime(100);
  });

beforeEach(() => AsyncStorage.clear());

test('before anything is downloaded the app shows its own images', async () => {
  await seedCardWithImages(3);
  const {files} = fakeFiles({failing: true});
  await renderApp('/', appWith(files));
  await settle();
  expect(sourceOf(await screen.findByLabelText('Troll Kebab')).testUri).toMatch(/assets\/brand\/logo\.jpeg$/);
  expect(sourceOf(screen.getAllByTestId('slot-stamp')[0]).testUri).toMatch(/assets\/brand\/stamp-small\.png$/);
});

test("the business's images are downloaded to the phone and shown from there", async () => {
  await seedCardWithImages(3);
  const {files, downloads} = fakeFiles();
  await renderApp('/', appWith(files));
  await settle();
  expect(downloads.sort()).toEqual(Object.values(SERVER).map(p => `https://api.test${p}`).sort());
  expect(sourceOf(await screen.findByLabelText('Troll Kebab')).uri).toBe('file:///data/brand/logo-aaaaaaaaaaaa');
  expect(sourceOf(screen.getAllByTestId('slot-stamp')[0]).uri).toBe('file:///data/brand/stamp-small-dddddddddddd');
});

test('under the scanner: the downloaded image', async () => {
  await seedCardWithImages(3);
  const {files} = fakeFiles();
  await renderApp('/scan', appWith(files));
  await settle();
  expect(sourceOf(await screen.findByLabelText('Troll Kebab')).uri).toBe('file:///data/brand/scan-bbbbbbbbbbbb');
});

test('the big stamp of the reward: the downloaded image', async () => {
  await seedCardWithImages(10);
  const {files} = fakeFiles();
  await renderApp('/', appWith(files));
  await settle();
  await fireEvent.press(await screen.findByLabelText('Troll Kebab'));
  await scanTill();
  await fireEvent.press(await screen.findByText('Wykorzystaj'));
  await fireEvent.press(await screen.findByText('Gotowe'));
  expect(sourceOf(await screen.findByTestId('redeem-stamp')).uri).toBe('file:///data/brand/stamp-cccccccccccc');
});

test('images already on the phone show at once - before any check with the server', async () => {
  await seedCardWithImages(3, {logo: SERVER.logo});
  const {files} = fakeFiles();
  await createAssetCache({baseUrl: 'https://api.test', storage: AsyncStorage, files}).refresh({logo: SERVER.logo});
  await renderApp('/', appWith(files));
  expect(sourceOf(await screen.findByLabelText('Troll Kebab')).uri).toBe('file:///data/brand/logo-aaaaaaaaaaaa');
});

describe('the images kept on the phone', () => {
  const cache = (files: Files) => createAssetCache({baseUrl: 'https://api.test', storage: AsyncStorage, files});

  test('the next start: there at once, nothing downloaded again', async () => {
    const {files, downloads} = fakeFiles();
    await cache(files).refresh(SERVER);
    downloads.length = 0;
    const again = cache(files);
    expect((await again.current()).logo).toBe('file:///data/brand/logo-aaaaaaaaaaaa');
    await again.refresh(SERVER);
    expect(downloads).toEqual([]);
  });

  test('a new image on the server: downloaded, the old file removed', async () => {
    const {files, saved} = fakeFiles();
    await cache(files).refresh({logo: SERVER.logo});
    const images = await cache(files).refresh({logo: '/app/businesses/troll-kebab/assets/logo?v=eeeeeeeeeeee'});
    expect(images.logo).toBe('file:///data/brand/logo-eeeeeeeeeeee');
    expect([...saved]).toEqual(['file:///data/brand/logo-eeeeeeeeeeee']);
  });

  test('no internet for the new one: the old one stays', async () => {
    const {files} = fakeFiles();
    await cache(files).refresh({logo: SERVER.logo});
    const offline: Files = {...files, download: () => Promise.reject(new Error('Network request failed'))};
    const images = await cache(offline).refresh({logo: '/app/businesses/troll-kebab/assets/logo?v=eeeeeeeeeeee'});
    expect(images.logo).toBe('file:///data/brand/logo-aaaaaaaaaaaa');
  });

  test('removed on the server: deleted - the app shows its own again', async () => {
    const {files, saved} = fakeFiles();
    await cache(files).refresh({logo: SERVER.logo});
    expect(await cache(files).refresh({})).toEqual({});
    expect(saved.size).toBe(0);
  });
});
