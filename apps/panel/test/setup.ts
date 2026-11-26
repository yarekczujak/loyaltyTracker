import '@testing-library/jest-dom/vitest';
import {cleanup} from '@testing-library/react';
import {afterEach, beforeEach, inject} from 'vitest';

beforeEach(async () => {
  localStorage.clear();
  await fetch(`${inject('apiUrl')}/__test/reset`, {method: 'POST'});
});
afterEach(cleanup);
