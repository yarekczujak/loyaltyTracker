/** the places in the app a business's image goes (as the API's) */
export type AssetKind = 'logo' | 'scan' | 'stamp' | 'stamp-small';

/** the images kept on the phone: where each is */
export type BrandImages = Partial<Record<AssetKind, string>>;

/** the phone's files, as the cache needs them */
export type Files = {
  /** downloads into the app's own folder under `name`; the file's uri */
  download(url: string, name: string): Promise<string>;
  remove(uri: string): void;
  exists(uri: string): boolean;
};

export type Storage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<unknown>;
};

export type AssetCache = {
  /** what is on the phone - at once, without the internet */
  current(): Promise<BrandImages>;
  /** the server's images (their addresses, ?v= the version): the new ones downloaded, the removed ones deleted */
  refresh(server: Partial<Record<string, string>>): Promise<BrandImages>;
};

const KEY = 'loyalty:assets:v1';

type Index = Partial<Record<string, {url: string; uri: string}>>;

/**
 * The business's images on the phone: shown from there - nothing waits for the network; the server is checked in the
 * background and an image is downloaded only when its version changes.
 */
export function createAssetCache({baseUrl, storage, files}: {baseUrl: string; storage: Storage; files: Files}): AssetCache {
  // one refresh at a time
  let running: Promise<unknown> = Promise.resolve();

  const read = async (): Promise<Index> => JSON.parse((await storage.getItem(KEY)) ?? '{}');
  const write = (index: Index) => storage.setItem(KEY, JSON.stringify(index));

  const images = (index: Index): BrandImages =>
    Object.fromEntries(
      Object.entries(index)
        .filter(([, e]) => e && files.exists(e.uri))
        .map(([kind, e]) => [kind, e!.uri]),
    );

  async function refreshOnce(server: Partial<Record<string, string>>) {
    const index = await read();
    for (const [kind, url] of Object.entries(server)) {
      const had = index[kind];
      if (!url || (had?.url === url && files.exists(had.uri))) {
        continue;
      }
      const version = url.match(/[?&]v=([^&]+)/)?.[1] ?? Date.now().toString(36);
      try {
        const uri = await files.download(baseUrl + url, `${kind}-${version}`);
        index[kind] = {url, uri};
        await write(index);
        if (had && had.uri !== uri) {
          files.remove(had.uri);
        }
      } catch {
        // no internet - the image on the phone (or the app's own) stays; tried again with the next card
      }
    }
    // removed on the server: the app's own again
    for (const kind of Object.keys(index)) {
      if (!(kind in server)) {
        files.remove(index[kind]!.uri);
        delete index[kind];
        await write(index);
      }
    }
    return images(index);
  }

  return {
    current: async () => images(await read()),
    refresh: server => {
      const next = running.then(
        () => refreshOnce(server),
        () => refreshOnce(server),
      );
      running = next;
      return next;
    },
  };
}
