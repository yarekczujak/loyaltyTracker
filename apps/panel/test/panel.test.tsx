import {readFileSync} from 'node:fs';
import {join} from 'node:path';

import {screen, waitFor, within} from '@testing-library/react';
import {describe, expect, inject, test} from 'vitest';

import {ADMIN, OWNER, customerWithStamps, login, renderPanel} from './util.tsx';

const TROLL = '/firmy/troll-kebab';

describe('logging in', () => {
  test('without a session: the login form', async () => {
    renderPanel();
    expect(await screen.findByRole('heading', {name: 'Logowanie'})).toBeInTheDocument();
  });

  test('the login screen: the stamp logo and "Loyalty"', async () => {
    renderPanel();
    await screen.findByRole('heading', {name: 'Logowanie'});
    expect(screen.getByRole('img', {name: 'LOYALTY 4 LIFE'})).toBeInTheDocument();
    expect(screen.getByText('Loyalty')).toBeInTheDocument();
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

  test('the bar: the logo - a stamp "LOYALTY 4 LIFE" - leads home; no second link to the same place', async () => {
    await login();
    await screen.findByRole('heading', {name: 'Kontrahenci'});
    const logo = screen.getByRole('img', {name: 'LOYALTY 4 LIFE'});
    // the stamp's SVG (a small file: built into the page as data:)
    expect(logo.getAttribute('src')).toMatch(/^data:image\/svg\+xml|loyalty-stamp\.svg$/);
    const bar = within(document.querySelector('header.topbar') as HTMLElement);
    expect(bar.getByRole('link', {name: 'LOYALTY 4 LIFE Loyalty'})).toHaveAttribute('href', '/');
    expect(bar.queryByRole('link', {name: 'Kontrahenci'})).toBeNull();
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

  test("left of the name: its 'Logo na karcie'", async () => {
    const base = inject('apiUrl');
    const {token} = await (
      await fetch(`${base}/panel/login`, {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({email: ADMIN.email, password: ADMIN.password}),
      })
    ).json();
    const png = readFileSync(join(process.cwd(), '../mobile/assets/brand/troll.png'));
    await fetch(`${base}/panel/businesses/troll-kebab/assets/logo`, {
      method: 'PUT',
      headers: {'content-type': 'image/png', authorization: `Bearer ${token}`},
      body: png,
    });
    await login();
    const name = await screen.findByRole('link', {name: 'Troll Kebab'});
    const logo = name.closest('td')!.querySelector('img')!;
    expect(logo.getAttribute('src')).toMatch(/\/app\/businesses\/troll-kebab\/assets\/logo\?v=/);
    // left of the name
    expect(logo.nextElementSibling).toBe(name);
  });

  test('a new one: it is on the list', async () => {
    const user = await login();
    await user.click(await screen.findByRole('link', {name: 'Dodaj kontrahenta'}));
    await user.type(screen.getByLabelText('Nazwa'), 'Kebab Bis');
    await user.type(screen.getByLabelText('Identyfikator (w kodzie QR)'), 'kebab-bis');
    await user.type(screen.getByLabelText('NIP'), '5260250995');
    // 10 stamps, fixed: no program fields
    expect(screen.queryByLabelText('Pieczątek na nagrodę')).toBeNull();
    expect(screen.queryByLabelText('Nagroda')).toBeNull();
    await user.type(screen.getByLabelText('Kasa'), 'Warszawa, Długa 1');
    await user.click(screen.getByRole('button', {name: 'Zapisz kontrahenta'}));
    expect(await screen.findByRole('heading', {name: 'Kebab Bis'})).toBeInTheDocument();
    await user.click(screen.getByRole('link', {name: 'LOYALTY 4 LIFE Loyalty'}));
    expect(await screen.findByText('kebab-bis')).toBeInTheDocument();
  });

  test('the legal name: "Pełna nazwa firmy"', async () => {
    await login(ADMIN, '/kontrahenci/nowy');
    expect(await screen.findByLabelText('Pełna nazwa firmy')).toBeInTheDocument();
    expect(screen.queryByLabelText('Nazwa firmy')).toBeNull();
  });

  test('no tagline field in the new contractor form', async () => {
    await login(ADMIN, '/kontrahenci/nowy');
    await screen.findByLabelText('NIP');
    expect(screen.queryByLabelText('Hasło reklamowe')).toBeNull();
  });

  test('a wrong NIP: the message', async () => {
    const user = await login(ADMIN, '/kontrahenci/nowy');
    await user.type(await screen.findByLabelText('Nazwa'), 'Kebab Bis');
    await user.type(screen.getByLabelText('Identyfikator (w kodzie QR)'), 'kebab-bis');
    await user.type(screen.getByLabelText('NIP'), '1234567890');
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

describe('the status of a contractor', () => {
  test('in the list: "Dezaktywuj" for an active one, "Aktywuj" for an inactive one', async () => {
    const user = await login();
    const row = () => screen.getByText('troll-kebab').closest('tr')!;
    await screen.findByText('troll-kebab');
    // no status column: the button says it
    expect(screen.queryByRole('columnheader', {name: /Status/})).toBeNull();
    await user.click(within(row()).getByRole('button', {name: 'Dezaktywuj'}));
    expect(await within(row()).findByRole('button', {name: 'Aktywuj'})).toBeInTheDocument();
    expect(within(row()).queryByText('nieaktywny')).toBeNull();
    expect(within(row()).queryByRole('button', {name: 'Dezaktywuj'})).toBeNull();
    // as wide as "Dezaktywuj" either way: the column does not jump
    const button = within(row()).getByRole('button', {name: 'Aktywuj'});
    expect(button.querySelector('.toggle-sizer')?.textContent).toBe('Dezaktywuj');
    await user.click(button);
    expect(await within(row()).findByRole('button', {name: 'Dezaktywuj'})).toBeInTheDocument();
  });

  test('"Usuń" next to it: asked first, then the contractor is gone', async () => {
    const user = await login();
    await screen.findByText('troll-kebab');
    const row = screen.getByText('troll-kebab').closest('tr')!;
    await user.click(within(row).getByRole('button', {name: 'Usuń'}));
    const dialog = await screen.findByRole('dialog', {name: 'Czy na pewno chcesz usunąć?'});
    await user.click(within(dialog).getByRole('button', {name: 'Anuluj'}));
    expect(screen.getByText('troll-kebab')).toBeInTheDocument();
    await user.click(within(row).getByRole('button', {name: 'Usuń'}));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', {name: 'Usuń'}));
    expect(await screen.findByText('Nie ma jeszcze kontrahentów.')).toBeInTheDocument();
  });

  test('tabs: "Kontrahenci" and "Usunięci kontrahenci" - a removed one brought back from there', async () => {
    const user = await login();
    await screen.findByText('troll-kebab');
    await user.click(within(screen.getByText('troll-kebab').closest('tr')!).getByRole('button', {name: 'Usuń'}));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', {name: 'Usuń'}));
    await screen.findByText('Nie ma jeszcze kontrahentów.');

    await user.click(screen.getByRole('link', {name: 'Usunięci kontrahenci'}));
    const row = (await screen.findByText('troll-kebab')).closest('tr')!;
    await user.click(within(row).getByRole('button', {name: 'Przywróć'}));
    expect(await screen.findByText('Nie ma usuniętych kontrahentów.')).toBeInTheDocument();

    await user.click(screen.getByRole('link', {name: 'Kontrahenci'}));
    expect(await screen.findByText('troll-kebab')).toBeInTheDocument();
  });

  test('the removed ones: the same as the list - the logo before the name, the owner, the numbers', async () => {
    await customerWithStamps(2);
    const base = inject('apiUrl');
    const {token} = await (
      await fetch(`${base}/panel/login`, {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({email: ADMIN.email, password: ADMIN.password}),
      })
    ).json();
    await fetch(`${base}/panel/businesses/troll-kebab/assets/logo`, {
      method: 'PUT',
      headers: {'content-type': 'image/png', authorization: `Bearer ${token}`},
      body: readFileSync(join(process.cwd(), '../mobile/assets/brand/troll.png')),
    });
    await fetch(`${base}/panel/admin/businesses/troll-kebab`, {method: 'DELETE', headers: {authorization: `Bearer ${token}`}});
    await login(ADMIN, '/kontrahenci/usunieci');
    const row = (await screen.findByText('troll-kebab')).closest('tr')!;
    expect(within(row).getByText(OWNER.email)).toBeInTheDocument();
    expect(within(row).getByText('2')).toBeInTheDocument();
    const name = within(row).getByText('Troll Kebab');
    expect(name.previousElementSibling?.tagName).toBe('IMG');
    expect(within(row).getByRole('button', {name: 'Przywróć'})).toBeInTheDocument();
  });

  test('no status field in the company data', async () => {
    await login(ADMIN, `${TROLL}/dane`);
    await screen.findByLabelText('NIP');
    expect(screen.queryByLabelText('Status')).toBeNull();
  });

  test('the address in two lines: the street and number; the postal code and the city', async () => {
    const user = await login(ADMIN, `${TROLL}/dane`);
    await screen.findByLabelText('NIP');
    expect(screen.queryByLabelText('Adres')).toBeNull();
    await user.type(screen.getByLabelText('Ulica i numer'), 'ul. Skrzyneckiego 2');
    await user.type(screen.getByLabelText('Kod pocztowy'), '05-311');
    await user.type(screen.getByLabelText('Miejscowość'), 'Dębe Wielkie');
    await user.click(screen.getByRole('button', {name: 'Zapisz'}));
    expect(await screen.findByText('Zapisano')).toBeInTheDocument();
    expect(screen.getByLabelText('Kod pocztowy')).toHaveValue('05-311');
    // line 2: the postal code and the city side by side
    expect(screen.getByLabelText('Kod pocztowy').closest('.address-line')).toBe(
      screen.getByLabelText('Miejscowość').closest('.address-line'),
    );
  });

  test('no tagline field in the company data', async () => {
    await login(ADMIN, `${TROLL}/dane`);
    await screen.findByLabelText('NIP');
    expect(screen.queryByLabelText('Hasło reklamowe')).toBeNull();
  });

  test('inactive: its owner cannot log in - "Brak dostępu do panelu"', async () => {
    const user = await login();
    await screen.findByText('troll-kebab');
    await user.click(within(screen.getByText('troll-kebab').closest('tr')!).getByRole('button', {name: 'Dezaktywuj'}));
    await screen.findByRole('button', {name: 'Aktywuj'});
    await user.click(screen.getByRole('button', {name: 'Wyloguj'}));
    document.body.innerHTML = '';
    await login(OWNER);
    expect(await screen.findByText('Brak dostępu do panelu')).toBeInTheDocument();
  });
});

describe('the customers of a business', () => {
  test('filtered by the customer number only - no other filter', async () => {
    await customerWithStamps(1);
    await login(ADMIN, TROLL);
    expect(await screen.findByLabelText('Numer klienta')).toBeInTheDocument();
    await screen.findByRole('button', {name: 'Numer'});
    expect(screen.queryByLabelText('Filtruj')).toBeNull();
  });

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
  test('the tabs: company data first, the dashboard last', async () => {
    await login(ADMIN, TROLL);
    await screen.findByRole('link', {name: 'Klienci'});
    const tabs = [...document.querySelectorAll('nav.tabs a')].map(a => a.textContent);
    expect(tabs).toEqual(['Dane firmy', 'Klienci', 'Kasy', 'Promocje', 'Logo', 'Pracownicy', 'Dashboard']);
  });

  test("the head: left of the name, its 'Logo na karcie'", async () => {
    const base = inject('apiUrl');
    const {token} = await (
      await fetch(`${base}/panel/login`, {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({email: ADMIN.email, password: ADMIN.password}),
      })
    ).json();
    await fetch(`${base}/panel/businesses/troll-kebab/assets/logo`, {
      method: 'PUT',
      headers: {'content-type': 'image/png', authorization: `Bearer ${token}`},
      body: readFileSync(join(process.cwd(), '../mobile/assets/brand/troll.png')),
    });
    await login(ADMIN, TROLL);
    const heading = await screen.findByRole('heading', {name: 'Troll Kebab'});
    await waitFor(() => expect(heading.querySelector('img')).not.toBeNull());
    const logo = heading.querySelector('img')!;
    expect(logo.getAttribute('src')).toMatch(/\/app\/businesses\/troll-kebab\/assets\/logo\?v=/);
    expect(heading.firstElementChild).toBe(logo);
  });

  test('no program tab, no program in the head', async () => {
    await login(ADMIN, TROLL);
    expect(await screen.findByRole('heading', {name: 'Troll Kebab'})).toBeInTheDocument();
    // the head's numbers are in, and a moment more: all it loads is loaded
    await waitFor(() => expect(document.querySelector('.stats')).not.toBeNull());
    await new Promise(resolve => setTimeout(resolve, 300));
    expect(screen.queryByRole('link', {name: 'Program'})).toBeNull();
    expect(screen.queryByText(/pieczątek →/)).toBeNull();
  });

  test('the tills with their QR codes; a new one', async () => {
    const user = await login(ADMIN, `${TROLL}/kasy`);
    expect(await screen.findByText('LT1:TILL:troll-kebab:lokal-1:K7QX2')).toBeInTheDocument();
    expect(screen.getByRole('img', {name: 'Kod QR: Dębe Wielkie, ul. Skrzyneckiego 2'})).toBeInTheDocument();
    await user.type(screen.getByLabelText('Identyfikator kasy'), 'lokal-2');
    await user.type(screen.getByLabelText('Opis'), 'Warszawa');
    await user.click(screen.getByRole('button', {name: 'Dodaj kasę'}));
    expect(await screen.findByText(/^LT1:TILL:troll-kebab:lokal-2:[A-Z2-9]{5}$/)).toBeInTheDocument();
  });

  test('a till removed with the X on its tile - asked first in the panel\'s own dialog', async () => {
    const user = await login(ADMIN, `${TROLL}/kasy`);
    await screen.findByText('LT1:TILL:troll-kebab:lokal-1:K7QX2');
    const x = screen.getByRole('button', {name: 'Usuń kasę: Dębe Wielkie, ul. Skrzyneckiego 2'});
    await user.click(x);
    const dialog = await screen.findByRole('dialog', {name: 'Czy na pewno chcesz usunąć?'});
    await user.click(within(dialog).getByRole('button', {name: 'Anuluj'}));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('LT1:TILL:troll-kebab:lokal-1:K7QX2')).toBeInTheDocument();
    await user.click(x);
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', {name: 'Usuń'}));
    await waitFor(() => expect(screen.queryByText('LT1:TILL:troll-kebab:lokal-1:K7QX2')).toBeNull());
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('the dialog: Esc closes it, nothing removed', async () => {
    const user = await login(ADMIN, `${TROLL}/kasy`);
    await screen.findByText('LT1:TILL:troll-kebab:lokal-1:K7QX2');
    await user.click(screen.getByRole('button', {name: 'Usuń kasę: Dębe Wielkie, ul. Skrzyneckiego 2'}));
    await screen.findByRole('dialog');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('LT1:TILL:troll-kebab:lokal-1:K7QX2')).toBeInTheDocument();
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

  test('a promotion changed', async () => {
    const user = await login(ADMIN, `${TROLL}/promocje`);
    await user.type(await screen.findByLabelText('Tytuł'), 'Trollowy wtorek');
    await user.type(screen.getByLabelText('Treść'), 'Kebab XXL w cenie dużego.');
    await user.type(screen.getByLabelText('Od'), '2026-11-01');
    await user.type(screen.getByLabelText('Do'), '2026-12-31');
    await user.click(screen.getByRole('button', {name: 'Dodaj promocję'}));
    await screen.findByText('Trollowy wtorek');

    await user.click(screen.getByRole('button', {name: 'Edytuj'}));
    expect(await screen.findByRole('heading', {name: 'Edycja promocji'})).toBeInTheDocument();
    const title = screen.getByLabelText('Tytuł');
    expect(title).toHaveValue('Trollowy wtorek');
    expect(screen.getByLabelText('Do')).toHaveValue('2026-12-31');
    await user.clear(title);
    await user.type(title, 'Trollowa środa');
    await user.click(screen.getByRole('button', {name: 'Zapisz zmiany'}));
    expect(await screen.findByText('Trollowa środa')).toBeInTheDocument();
    expect(screen.queryByText('Trollowy wtorek')).toBeNull();
    // back to a new one
    expect(screen.getByRole('heading', {name: 'Nowa promocja'})).toBeInTheDocument();
    expect(screen.getByLabelText('Tytuł')).toHaveValue('');
  });

  test('one at a time: a second one in the same days - the message', async () => {
    const user = await login(ADMIN, `${TROLL}/promocje`);
    for (const title of ['Pierwsza', 'Druga']) {
      await user.type(await screen.findByLabelText('Tytuł'), title);
      await user.type(screen.getByLabelText('Treść'), 'x');
      await user.type(screen.getByLabelText('Od'), '2026-11-01');
      await user.type(screen.getByLabelText('Do'), '2026-12-31');
      await user.click(screen.getByRole('button', {name: 'Dodaj promocję'}));
      if (title === 'Pierwsza') {
        await screen.findByText('Pierwsza');
      }
    }
    expect(await screen.findByText('W tym terminie jest już inna promocja')).toBeInTheDocument();
  });

  test('a promotion without a body: the title is enough', async () => {
    const user = await login(ADMIN, `${TROLL}/promocje`);
    expect(await screen.findByLabelText('Treść')).not.toBeRequired();
    await user.type(screen.getByLabelText('Tytuł'), 'Trollowy wtorek');
    await user.type(screen.getByLabelText('Od'), '2026-11-01');
    await user.type(screen.getByLabelText('Do'), '2026-12-31');
    await user.click(screen.getByRole('button', {name: 'Dodaj promocję'}));
    expect(await screen.findByText('Trollowy wtorek')).toBeInTheDocument();
  });

  test('the title field is the big one - the whole width', async () => {
    await login(ADMIN, `${TROLL}/promocje`);
    expect((await screen.findByLabelText('Tytuł')).closest('.field')).toHaveClass('wide');
  });

  test('no messages tab', async () => {
    await login(ADMIN, TROLL);
    await screen.findByRole('link', {name: 'Klienci'});
    expect(screen.queryByRole('link', {name: 'Wiadomości'})).toBeNull();
  });

  test('every table can be sorted and filtered', async () => {
    await customerWithStamps(2);
    // a promotion, so its table has rows to filter
    const base = inject('apiUrl');
    const {token} = await (
      await fetch(`${base}/panel/login`, {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({email: ADMIN.email, password: ADMIN.password}),
      })
    ).json();
    await fetch(`${base}/panel/businesses/troll-kebab/promotions`, {
      method: 'POST',
      headers: {'content-type': 'application/json', authorization: `Bearer ${token}`},
      body: JSON.stringify({title: 'Trollowy wtorek', body: 'x', validFrom: '2026-11-01', validTo: '2026-12-31'}),
    });
    const user = await login(ADMIN);
    expect(await screen.findByLabelText('Filtruj')).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'Nazwa'})).toBeInTheDocument();
    await user.click(screen.getByRole('link', {name: 'Troll Kebab'}));
    for (const tab of ['Promocje', 'Pracownicy']) {
      await user.click(screen.getByRole('link', {name: tab}));
      await waitFor(() => expect(screen.getAllByLabelText('Filtruj').length).toBeGreaterThan(0));
    }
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
