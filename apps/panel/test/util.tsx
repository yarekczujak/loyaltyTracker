import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {MemoryRouter} from 'react-router';
import {inject} from 'vitest';

import {App} from '../src/App.tsx';
import {createApi} from '../src/api.ts';
import {ADMIN, OWNER} from './global-setup.ts';

export {ADMIN, OWNER};

export function renderPanel(url = '/') {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={[url]}>
      <App api={createApi(inject('apiUrl'))} />
    </MemoryRouter>,
  );
  return user;
}

export async function login(who: {email: string; password: string} = ADMIN, url = '/') {
  const user = renderPanel(url);
  await user.type(await screen.findByLabelText('E-mail'), who.email);
  await user.type(screen.getByLabelText('Hasło'), who.password);
  await user.click(screen.getByRole('button', {name: 'Zaloguj'}));
  return user;
}

/** a customer of the app with stamps from the Troll Kebab till: their number */
export async function customerWithStamps(stamps: number) {
  const base = inject('apiUrl');
  const {token, customer} = await (await fetch(`${base}/app/customers`, {method: 'POST'})).json();
  for (let i = 0; i < stamps; i++) {
    await fetch(`${base}/app/scans`, {
      method: 'POST',
      headers: {'content-type': 'application/json', authorization: `Bearer ${token}`},
      body: JSON.stringify({code: 'LT1:TILL:troll-kebab:lokal-1:K7QX2'}),
    });
  }
  if (stamps === 0) {
    await fetch(`${base}/app/businesses/troll-kebab/card`, {headers: {authorization: `Bearer ${token}`}});
  }
  return {code: customer.id as string, token: token as string};
}
