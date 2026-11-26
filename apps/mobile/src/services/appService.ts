import AsyncStorage from '@react-native-async-storage/async-storage';

import {API_URL} from '../config';
import {PROGRAM, TROLL_KEBAB} from '../data/mock';
import {createAssetCache} from './assetCache';
import {expoFiles} from './expoFiles';
import {createLoyaltyService} from './loyaltyService';

/** the app's client: Troll Kebab's card on the server, the queue in the phone's storage */
export const appLoyaltyService = createLoyaltyService({
  baseUrl: API_URL,
  businessId: TROLL_KEBAB.id,
  program: PROGRAM,
  storage: AsyncStorage,
});

/** Troll Kebab's images from the server, kept on the phone */
export const appAssetCache = createAssetCache({baseUrl: API_URL, storage: AsyncStorage, files: expoFiles});
