import {Directory, File, Paths} from 'expo-file-system';

import type {Files} from './assetCache';

/** the business's images in the app's own documents folder (kept, not a cache the system may empty) */
const folder = () => {
  const dir = new Directory(Paths.document, 'brand');
  if (!dir.exists) {
    dir.create({intermediates: true, idempotent: true});
  }
  return dir;
};

export const expoFiles: Files = {
  download: async (url, name) => {
    const file = await File.downloadFileAsync(url, new File(folder(), name), {
      idempotent: true,
      // the dev tunnel's warning page is for the browsers
      headers: {'X-Tunnel-Skip-AntiPhishing-Page': 'true'},
    });
    return file.uri;
  },
  remove: uri => {
    const file = new File(uri);
    if (file.exists) {
      file.delete();
    }
  },
  exists: uri => new File(uri).exists,
};
