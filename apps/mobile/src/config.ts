// Everything that is not for the release depends on __DEV__ - never on a switch to remember before a release.

/**
 * Development builds only (__DEV__): at every start (and after a reward) the card is filled up to this many stamps
 * by scans of the mock till code (data/mock.ts TILL) - the server takes them as any scan. A full card, so the first
 * scan offers the reward. A release build has no top-up (null).
 */
export const DEV_FILL_TO: number | null = __DEV__ ? 10 : null;

/** the API: the dev tunnel to the local docker compose (apps/api), unless EXPO_PUBLIC_API_URL is set at the build */
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'https://n5xf425v-443.eun1.devtunnels.ms';
