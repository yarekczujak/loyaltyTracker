import {Link, useNavigate, useParams} from 'react-router';

import {usePanel} from '../context.ts';
import {Card, Field, FormNote, Loading, useForm, useLoad} from '../ui.tsx';

export type Company = {
  legalName: string;
  taxId: string;
  address: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  notes: string;
};

export type Contractor = {
  id: string;
  name: string;
  tagline: string;
  company: Company;
  program: {stampsRequired: number; rewardName: string};
  owners: {email: string; name: string}[];
  stats: {customers: number; stamps: number; voided: number; redeems: number};
};

/** the admin's start: all the contractors with their numbers */
export function Contractors() {
  const {api} = usePanel();
  const {data, error} = useLoad(() => api.get<{businesses: Contractor[]}>('/panel/admin/businesses'), [api]);
  return (
    <>
      <div className="page-head">
        <h1>Kontrahenci</h1>
        <Link className="button" to="/kontrahenci/nowy">
          Dodaj kontrahenta
        </Link>
      </div>
      <Card>
        {!data ? (
          <Loading error={error} />
        ) : data.businesses.length === 0 ? (
          <p className="muted">Nie ma jeszcze kontrahentów.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Nazwa</th>
                <th>Identyfikator</th>
                <th>NIP</th>
                <th>Właściciel</th>
                <th className="num">Klienci</th>
                <th className="num">Pieczątki</th>
                <th className="num">Nagrody</th>
              </tr>
            </thead>
            <tbody>
              {data.businesses.map(b => (
                <tr key={b.id}>
                  <td>
                    <Link to={`/firmy/${b.id}`}>{b.name}</Link>
                  </td>
                  <td>
                    <code>{b.id}</code>
                  </td>
                  <td>{b.company.taxId || '—'}</td>
                  <td>{b.owners.map(o => o.email).join(', ') || '—'}</td>
                  <td className="num">{b.stats.customers}</td>
                  <td className="num">{b.stats.stamps - b.stats.voided}</td>
                  <td className="num">{b.stats.redeems}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}

const COMPANY_FIELDS: [keyof Company, string][] = [
  ['legalName', 'Nazwa firmy'],
  ['taxId', 'NIP'],
  ['address', 'Adres'],
  ['contactName', 'Osoba kontaktowa'],
  ['contactEmail', 'E-mail kontaktowy'],
  ['contactPhone', 'Telefon'],
];

const EMPTY_COMPANY: Company = {
  legalName: '',
  taxId: '',
  address: '',
  contactName: '',
  contactEmail: '',
  contactPhone: '',
  notes: '',
};

export function NewContractor() {
  const {api, refresh} = usePanel();
  const navigate = useNavigate();
  const form = useForm({
    name: '',
    id: '',
    tagline: '',
    ...EMPTY_COMPANY,
    stampsRequired: '10',
    rewardName: '',
    tillId: 'lokal-1',
    tillLabel: '',
    ownerEmail: '',
    ownerName: '',
    ownerPassword: '',
  });
  const v = form.values;
  const save = form.submit(async () => {
    const company = Object.fromEntries(Object.keys(EMPTY_COMPANY).map(k => [k, v[k as keyof Company]]));
    await api.post('/panel/admin/businesses', {
      id: v.id.trim(),
      name: v.name.trim(),
      tagline: v.tagline,
      company,
      program: {stampsRequired: Number(v.stampsRequired), rewardName: v.rewardName.trim()},
      till: {id: v.tillId.trim(), label: v.tillLabel.trim()},
      ...(v.ownerEmail ? {owner: {email: v.ownerEmail, name: v.ownerName || v.ownerEmail, password: v.ownerPassword}} : {}),
    });
    await refresh();
    navigate(`/firmy/${v.id.trim()}`);
  });

  return (
    <>
      <div className="page-head">
        <h1>Nowy kontrahent</h1>
      </div>
      <form onSubmit={save} className="stack">
        <Card title="Firma">
          <div className="grid">
            <Field label="Nazwa" required hint="widoczna w aplikacji klienta" {...form.field('name')} />
            <Field
              label="Identyfikator (w kodzie QR)"
              required
              pattern="[a-z0-9-]{1,40}"
              hint="małe litery, cyfry i myślniki, np. troll-kebab"
              {...form.field('id')}
            />
            <Field label="Hasło reklamowe" {...form.field('tagline')} />
            {COMPANY_FIELDS.map(([key, label]) => (
              <Field key={key} label={label} {...form.field(key)} />
            ))}
          </div>
          <Field label="Notatki" multiline {...form.field('notes')} />
        </Card>
        <Card title="Program i kasa">
          <div className="grid">
            <Field label="Pieczątek na nagrodę" type="number" min={1} max={100} required {...form.field('stampsRequired')} />
            <Field label="Nagroda" required hint="np. mały lawasz" {...form.field('rewardName')} />
            <Field label="Identyfikator kasy" required pattern="[a-z0-9-]{1,40}" {...form.field('tillId')} />
            <Field label="Kasa" required hint="opis miejsca, np. adres lokalu" {...form.field('tillLabel')} />
          </div>
        </Card>
        <Card title="Właściciel (opcjonalnie)">
          <div className="grid">
            <Field label="E-mail właściciela" type="email" {...form.field('ownerEmail')} />
            <Field label="Imię właściciela" {...form.field('ownerName')} />
            <Field label="Hasło właściciela" type="password" hint="co najmniej 8 znaków" {...form.field('ownerPassword')} />
          </div>
        </Card>
        <FormNote error={form.error} />
        <div>
          <button type="submit">Zapisz kontrahenta</button>
        </div>
      </form>
    </>
  );
}

/** the contractor's name, tagline and company data - for the admin */
export function Company() {
  const {api, refresh} = usePanel();
  const {businessId} = useParams();
  const {data, error} = useLoad(
    () => api.get<{business: Contractor}>(`/panel/admin/businesses/${businessId}`),
    [api, businessId],
  );
  if (!data) {
    return <Loading error={error} />;
  }
  return <CompanyForm key={businessId} contractor={data.business} onSaved={refresh} />;
}

function CompanyForm({contractor, onSaved}: {contractor: Contractor; onSaved: () => Promise<void>}) {
  const {api} = usePanel();
  const form = useForm({name: contractor.name, tagline: contractor.tagline, ...contractor.company});
  const save = form.submit(async ({name, tagline, ...company}) => {
    const {business} = await api.put<{business: Contractor}>(`/panel/admin/businesses/${contractor.id}`, {
      name,
      tagline,
      company,
    });
    form.setValues({name: business.name, tagline: business.tagline, ...business.company});
    await onSaved();
  });
  return (
    <form onSubmit={save}>
      <Card title="Dane firmy">
        <div className="grid">
          <Field label="Nazwa" required hint="widoczna w aplikacji klienta" {...form.field('name')} />
          <Field label="Hasło reklamowe" {...form.field('tagline')} />
          {COMPANY_FIELDS.map(([key, label]) => (
            <Field key={key} label={label} {...form.field(key)} />
          ))}
        </div>
        <Field label="Notatki" multiline {...form.field('notes')} />
        <FormNote error={form.error} saved={form.saved} />
        <button type="submit">Zapisz</button>
      </Card>
    </form>
  );
}
