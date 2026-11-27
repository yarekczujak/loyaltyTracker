import {useEffect, useState} from 'react';
import {Link, Navigate, Outlet, Route, Routes} from 'react-router';

import {errorMessage, type Api, type Session} from './api.ts';
import stampLogo from './assets/loyalty-stamp.svg';
import {PanelContext} from './context.ts';
import {Business, Customer, Customers} from './pages/Business.tsx';
import {Company, Contractors, DeletedContractors, NewContractor} from './pages/Contractors.tsx';
import {Dashboard} from './pages/Dashboard.tsx';
import {Logos} from './pages/Logos.tsx';
import {Password} from './pages/Password.tsx';
import {Promotions, Staff, Tills} from './pages/Settings.tsx';
import {Field, FormNote, Loading, useForm} from './ui.tsx';

/** the panel: the admin manages the contractors and everything in them; an owner - their business */
export function App({api}: {api: Api}) {
  const [session, setSession] = useState<Session | null | 'loading'>(api.loggedIn ? 'loading' : null);

  const refresh = async () => setSession(await api.me());

  useEffect(() => {
    if (api.loggedIn) {
      refresh().catch(() => setSession(null));
    }
  }, [api]);

  if (session === 'loading') {
    return <Loading />;
  }
  if (!session) {
    return <Login api={api} onLogin={setSession} />;
  }
  const logout = async () => {
    await api.logout();
    setSession(null);
  };
  const home = session.user.isAdmin ? (
    <Contractors />
  ) : session.businesses[0] ? (
    <Navigate to={`/firmy/${session.businesses[0].id}`} replace />
  ) : (
    <p className="muted">Twoje konto nie ma jeszcze przypisanej firmy.</p>
  );

  return (
    <PanelContext.Provider value={{api, session, refresh}}>
      <Routes>
        <Route element={<Layout session={session} onLogout={logout} />}>
          <Route index element={home} />
          <Route path="kontrahenci/nowy" element={<NewContractor />} />
          <Route path="kontrahenci/usunieci" element={<DeletedContractors />} />
          <Route path="haslo" element={<Password />} />
          <Route path="firmy/:businessId" element={<Business />}>
            <Route index element={<Customers />} />
            <Route path="klienci/:code" element={<Customer />} />
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="kasy" element={<Tills />} />
            <Route path="promocje" element={<Promotions />} />
            <Route path="pracownicy" element={<Staff />} />
            <Route path="logo" element={<Logos />} />
            <Route path="dane" element={<Company />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </PanelContext.Provider>
  );
}

function Layout({session, onLogout}: {session: Session; onLogout: () => void}) {
  return (
    <div className="app">
      <header className="topbar">
        <Link to="/" className="brand">
          <img src={stampLogo} alt="LOYALTY 4 LIFE" />
          Loyalty
        </Link>
        <nav />
        <div className="who">
          <span>{session.user.email}</span>
          <Link to="/haslo">Zmień hasło</Link>
          <button type="button" className="ghost" onClick={onLogout}>
            Wyloguj
          </button>
        </div>
      </header>
      <main>
        <Outlet />
      </main>
    </div>
  );
}

function Login({api, onLogin}: {api: Api; onLogin: (s: Session) => void}) {
  const form = useForm({email: '', password: ''});
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="login">
      <form
        className="card"
        onSubmit={async e => {
          e.preventDefault();
          setError(null);
          try {
            onLogin(await api.login(form.values.email, form.values.password));
          } catch (err) {
            setError(errorMessage(err));
          }
        }}>
        <div className="login-brand">
          <img src={stampLogo} alt="LOYALTY 4 LIFE" />
          <span>Loyalty</span>
        </div>
        <h1>Logowanie</h1>
        <Field label="E-mail" type="email" required {...form.field('email')} />
        <Field label="Hasło" type="password" required {...form.field('password')} />
        <FormNote error={error} />
        <button type="submit">Zaloguj</button>
      </form>
    </div>
  );
}
