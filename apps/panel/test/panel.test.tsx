import {screen, waitFor, within} from '@testing-library/react';
import {describe, expect, test} from 'vitest';

import {ADMIN, OWNER, customerWithStamps, login, renderPanel} from './util.tsx';

const TROLL = '/firmy/troll-kebab';

describe('logging in', () => {
  test('without a session: the login form', async () => {
    renderPanel();
    expect(await screen.findByRole('heading', {name: 'Logowanie'})).toBeInTheDocument();
  });

  test('a wrong password: the message, still the form', async () => {
    await login({email: ADMIN.email, password: 'zle-haslo'});
    expect(await screen.findByText('Zły e-mail lub hasło')).toBeInTheDocument();
    expect(screen.getByRole('heading', {name: 'Logowanie'})).toBeInTheDocument();
  });

  test('the admin: the contractors', async () => {
    await login();
    expect(await screen.findByRole('heading', {name: 'Kontrahenci'})).toBeInTheDocument();
    expect(screen.getByText(ADMIN.email)).toBeInTheDocument();
  });

  test('the bar: "Loyalty panel" leads home - no second link to the same place', async () => {
    await login();
    await screen.findByRole('heading', {name: 'Kontrahenci'});
    expect(screen.getByRole('link', {name: 'Loyalty panel'})).toHaveAttribute('href', '/');
    expect(screen.queryByRole('link', {name: 'Kontrahenci'})).toBeNull();
  });

  test('the session stays after a reload; logging out ends it', async () => {
    const user = await login();
    await screen.findByRole('heading', {name: 'Kontrahenci'});
    document.body.innerHTML = '';
    renderPanel();
    expect(await screen.findByRole('heading', {name: 'Kontrahenci'})).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', {name: 'Wyloguj'})[0]);
    expect(await screen.findByRole('heading', {name: 'Logowanie'})).toBeInTheDocument();
  });

  test("the owner of a business: straight to it - no contractors, no company data", async () => {
    await login(OWNER);
    expect(await screen.findByRole('heading', {name: 'Troll Kebab'})).toBeInTheDocument();
    expect(screen.queryByRole('link', {name: 'Kontrahenci'})).toBeNull();
    expect(screen.queryByRole('link', {name: 'Dane firmy'})).toBeNull();
  });
});

describe('the contractors', () => {
  test('the list with the numbers', async () => {
    await customerWithStamps(3);
    await login();
    const row = (await screen.findByText('Troll Kebab')).closest('tr')!;
    expect(within(row).getByText('troll-kebab')).toBeInTheDocument();
    // customers, stamps, rewards
    expect(within(row).getByText('1')).toBeInTheDocument();
    expect(within(row).getByText('3')).toBeInTheDocument();
  });

  test('a new one: it is on the list', async () => {
    const user = await login();
    await user.click(await screen.findByRole('link', {name: 'Dodaj kontrahenta'}));
    await user.type(screen.getByLabelText('Nazwa'), 'Kebab Bis');
    await user.type(screen.getByLabelText('Identyfikator (w kodzie QR)'), 'kebab-bis');
    await user.type(screen.getByLabelText('NIP'), '5260250995');
    await user.type(screen.getByLabelText('Nagroda'), 'cola');
    await user.clear(screen.getByLabelText('Pieczątek na nagrodę'));
    await user.type(screen.getByLabelText('Pieczątek na nagrodę'), '8');
    await user.type(screen.getByLabelText('Kasa'), 'Warszawa, Długa 1');
    await user.click(screen.getByRole('button', {name: 'Zapisz kontrahenta'}));
    expect(await screen.findByRole('heading', {name: 'Kebab Bis'})).toBeInTheDocument();
    await user.click(screen.getByRole('link', {name: 'Loyalty panel'}));
    expect(await screen.findByText('kebab-bis')).toBeInTheDocument();
  });

  test('a wrong NIP: the message', async () => {
    const user = await login(ADMIN, '/kontrahenci/nowy');
    await user.type(await screen.findByLabelText('Nazwa'), 'Kebab Bis');
    await user.type(screen.getByLabelText('Identyfikator (w kodzie QR)'), 'kebab-bis');
    await user.type(screen.getByLabelText('NIP'), '1234567890');
    await user.type(screen.getByLabelText('Nagroda'), 'cola');
    await user.type(screen.getByLabelText('Kasa'), 'Warszawa');
    await user.click(screen.getByRole('button', {name: 'Zapisz kontrahenta'}));
    expect(await screen.findByText('Nieprawidłowy NIP')).toBeInTheDocument();
  });

  test('the company data changed', async () => {
    const user = await login(ADMIN, `${TROLL}/dane`);
    const nip = await screen.findByLabelText('NIP');
    await user.clear(nip);
    await user.type(nip, '526-025-09-95');
    await user.click(screen.getByRole('button', {name: 'Zapisz'}));
    expect(await screen.findByText('Zapisano')).toBeInTheDocument();
    expect(screen.getByLabelText('NIP')).toHaveValue('5260250995');
  });
});

describe('the customers of a business', () => {
  test('the list: the number and the card', async () => {
    const {code} = await customerWithStamps(3);
    await login(ADMIN, TROLL);
    const row = (await screen.findByText(code)).closest('tr')!;
    expect(within(row).getByText('3/10')).toBeInTheDocument();
  });

  test('found by the number', async () => {
    const a = await customerWithStamps(1);
    const b = await customerWithStamps(2);
    const user = await login(ADMIN, TROLL);
    await screen.findByText(a.code);
    await user.type(screen.getByLabelText('Numer klienta'), b.code.toLowerCase());
    await user.click(screen.getByRole('button', {name: 'Szukaj'}));
    await waitFor(() => expect(screen.queryByText(a.code)).toBeNull());
    expect(screen.getByText(b.code)).toBeInTheDocument();
  });

  test('one customer: the history; a stamp voided; blocked', async () => {
    const {code} = await customerWithStamps(3);
    const user = await login(ADMIN, TROLL);
    await user.click(await screen.findByRole('link', {name: code}));
    expect(await screen.findByText('3/10')).toBeInTheDocument();
    expect(screen.getAllByText('Pieczątka')).toHaveLength(3);
    await user.click(screen.getAllByRole('button', {name: 'Anuluj'})[0]);
    expect(await screen.findByText('2/10')).toBeInTheDocument();
    expect(screen.getByText('Anulowanie')).toBeInTheDocument();
    await user.click(screen.getByRole('button', {name: 'Zablokuj'}));
    expect(await screen.findByText('Zablokowany')).toBeInTheDocument();
  });
});

describe('a business', () => {
  test('no program tab - the program is set when the contractor is made; the head shows it', async () => {
    await login(ADMIN, TROLL);
    expect(await screen.findByText('10 pieczątek → mały lawasz')).toBeInTheDocument();
    expect(screen.queryByRole('link', {name: 'Program'})).toBeNull();
  });

  test('the tills with their QR codes; a new one', async () => {
    const user = await login(ADMIN, `${TROLL}/kasy`);
    expect(await screen.findByText('LT1:TILL:troll-kebab:lokal-1')).toBeInTheDocument();
    expect(screen.getByRole('img', {name: 'Kod QR: Dębe Wielkie, ul. Skrzyneckiego 2'})).toBeInTheDocument();
    await user.type(screen.getByLabelText('Identyfikator kasy'), 'lokal-2');
    await user.type(screen.getByLabelText('Opis'), 'Warszawa');
    await user.click(screen.getByRole('button', {name: 'Dodaj kasę'}));
    expect(await screen.findByText('LT1:TILL:troll-kebab:lokal-2')).toBeInTheDocument();
  });

  test('a promotion added and removed', async () => {
    const user = await login(ADMIN, `${TROLL}/promocje`);
    await user.type(await screen.findByLabelText('Tytuł'), 'Trollowy wtorek');
    await user.type(screen.getByLabelText('Treść'), 'Kebab XXL w cenie dużego.');
    await user.type(screen.getByLabelText('Od'), '2026-11-01');
    await user.type(screen.getByLabelText('Do'), '2026-12-31');
    await user.click(screen.getByRole('button', {name: 'Dodaj promocję'}));
    expect(await screen.findByText('Trollowy wtorek')).toBeInTheDocument();
    await user.click(screen.getByRole('button', {name: 'Usuń'}));
    await waitFor(() => expect(screen.queryByText('Trollowy wtorek')).toBeNull());
  });

  test('a message to the customers', async () => {
    await customerWithStamps(0);
    const user = await login(ADMIN, `${TROLL}/wiadomosci`);
    await user.type(await screen.findByLabelText('Tytuł'), 'Nowość!');
    await user.type(screen.getByLabelText('Treść'), 'Lawasz z serem już jest.');
    await user.click(screen.getByRole('button', {name: 'Wyślij'}));
    const row = (await screen.findByText('Nowość!')).closest('tr')!;
    expect(within(row).getByText('1')).toBeInTheDocument();
  });

  test('a cashier added to the staff', async () => {
    const user = await login(ADMIN, `${TROLL}/pracownicy`);
    // the login form has an "E-mail" too - wait till it is gone
    await screen.findByRole('heading', {name: 'Nowy pracownik'});
    await user.type(screen.getByLabelText('E-mail'), 'kasjer@trollkebab.pl');
    await user.type(screen.getByLabelText('Imię'), 'Kasjer');
    await user.type(screen.getByLabelText('Hasło'), 'haslo-kasjera');
    await user.click(screen.getByRole('button', {name: 'Dodaj pracownika'}));
    expect(await screen.findByText('kasjer@trollkebab.pl')).toBeInTheDocument();
  });
});
