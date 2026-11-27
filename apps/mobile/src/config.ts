// Everything that is not for the release depends on __DEV__ - never on a switch to remember before a release.

/** the API: the dev tunnel to the local docker compose (apps/api), unless EXPO_PUBLIC_API_URL is set at the build */
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'https://n5xf425v-443.eun1.devtunnels.ms';
