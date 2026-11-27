import {readFileSync} from 'node:fs';
import {join} from 'node:path';

import {screen, waitFor} from '@testing-library/react';
import {describe, expect, test} from 'vitest';

import {ADMIN, OWNER, login, renderPanel} from './util.tsx';

const TROLL = '/firmy/troll-kebab';
// the tests run in apps/panel
const TROLL_PNG = readFileSync(join(process.cwd(), '../mobile/assets/brand/troll.png'));
const trollFile = () => new File([TROLL_PNG], 'troll.png', {type: 'image/png'});

describe('my password', () => {
  test('changed: the next login takes the new one', async () => {
    const user = await login(OWNER);
    await user.click(await screen.findByRole('link', {name: 'Zmień hasło'}));
    await user.type(await screen.findByLabelText('Obecne hasło'), OWNER.password);
    await user.type(screen.getByLabelText('Nowe hasło'), 'nowe-haslo-123');
    await user.type(screen.getByLabelText('Powtórz nowe hasło'), 'nowe-haslo-123');
    await user.click(screen.getByRole('button', {name: 'Zmień hasło'}));
    expect(await screen.findByText('Zapisano')).toBeInTheDocument();

    await user.click(screen.getByRole('button', {name: 'Wyloguj'}));
    document.body.innerHTML = '';
    await login({email: OWNER.email, password: 'nowe-haslo-123'});
    expect(await screen.findByRole('heading', {name: 'Troll Kebab'})).toBeInTheDocument();
  });

  test('the current one wrong, or the new ones not the same: the message', async () => {
    const user = await login(ADMIN, '/haslo');
    await user.type(await screen.findByLabelText('Obecne hasło'), 'zle-haslo');
    await user.type(screen.getByLabelText('Nowe hasło'), 'nowe-haslo-123');
    await user.type(screen.getByLabelText('Powtórz nowe hasło'), 'nowe-haslo-124');
    await user.click(screen.getByRole('button', {name: 'Zmień hasło'}));
    expect(await screen.findByText('Nowe hasła się różnią')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Powtórz nowe hasło'));
    await user.type(screen.getByLabelText('Powtórz nowe hasło'), 'nowe-haslo-123');
    await user.click(screen.getByRole('button', {name: 'Zmień hasło'}));
    expect(await screen.findByText('Złe obecne hasło')).toBeInTheDocument();
  });
});

describe('the logos', () => {
  test('the four places the app uses; one uploaded shows, removed goes', async () => {
    const user = await login(ADMIN, `${TROLL}/logo`);
    for (const place of ['Logo na karcie', 'Logo pod skanerem', 'Duży stempel nagrody', 'Pieczątka na karcie', 'Logo w QR']) {
      expect(await screen.findByRole('heading', {name: place})).toBeInTheDocument();
    }
    await user.upload(screen.getByLabelText('Wgraj: Logo pod skanerem'), trollFile());
    const img = await screen.findByRole('img', {name: 'Logo pod skanerem'});
    expect(img.getAttribute('src')).toMatch(/\/app\/businesses\/troll-kebab\/assets\/scan\?v=/);
    await user.click(screen.getByRole('button', {name: 'Usuń: Logo pod skanerem'}));
    await waitFor(() => expect(screen.queryByRole('img', {name: 'Logo pod skanerem'})).toBeNull());
  });

  test('the previews line up: right under the title, before the text of any length', async () => {
    await login(ADMIN, `${TROLL}/logo`);
    await screen.findByRole('heading', {name: 'Logo na karcie'});
    for (const card of document.querySelectorAll('.logos .card')) {
      const parts = [...card.children].map(el => el.className || el.tagName.toLowerCase());
      expect(parts.slice(0, 2)).toEqual(['header', 'logo-preview']);
    }
  });

  test('the owner has them too', async () => {
    await login(OWNER);
    expect(await screen.findByRole('link', {name: 'Logo'})).toBeInTheDocument();
  });
});

describe("the till's QR code", () => {
  test('"Brak logo" on the list - chosen when there is no logo', async () => {
    await login(ADMIN, `${TROLL}/kasy`);
    const select = await screen.findByLabelText('Logo w kodzie QR');
    expect(select).toHaveValue('none');
    expect(screen.getByRole('option', {name: 'Brak logo'})).toBeInTheDocument();
  });

  test('from the server, with the logo chosen in the middle', async () => {
    const user = await login(ADMIN, `${TROLL}/logo`);
    await user.upload(await screen.findByLabelText('Wgraj: Logo pod skanerem'), trollFile());
    await screen.findByRole('img', {name: 'Logo pod skanerem'});
    await user.click(screen.getByRole('link', {name: 'Kasy'}));
    const qr = await screen.findByRole('img', {name: 'Kod QR: Dębe Wielkie, ul. Skrzyneckiego 2'});
    // the server draws the code with the logo in it: a second or so
    await waitFor(() => expect(qr.getAttribute('src')).toMatch(/^data:image\/png;base64,/), {timeout: 5000});
    expect(screen.getByLabelText('Logo w kodzie QR')).toHaveValue('scan');
    expect(screen.getByRole('link', {name: 'Pobierz kod (PNG)'})).toBeInTheDocument();
  });
});

test('without a session the password page is the login', async () => {
  renderPanel('/haslo');
  expect(await screen.findByRole('heading', {name: 'Logowanie'})).toBeInTheDocument();
});

test('a password field: the eye on its right shows the password, and hides it again', async () => {
  const user = renderPanel();
  const password = await screen.findByLabelText('Hasło');
  expect(password).toHaveAttribute('type', 'password');
  await user.click(screen.getByRole('button', {name: 'Pokaż hasło'}));
  expect(password).toHaveAttribute('type', 'text');
  await user.click(screen.getByRole('button', {name: 'Ukryj hasło'}));
  expect(password).toHaveAttribute('type', 'password');
});
