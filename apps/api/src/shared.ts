/**
 * @loyalty/shared for the API. The package is CommonJS (no "type": "module" - the app's bundler reads it as it is),
 * so Node gives its functions to an ES module as the default export only; Vite (the panel's tests) as named ones.
 */
import * as namespace from '@loyalty/shared';

export type * from '@loyalty/shared';

const shared = (namespace as typeof namespace & {default?: typeof namespace}).default ?? namespace;

export const {buildTillQr, cardProgress, parseTillQr, scanOutcome} = shared;
