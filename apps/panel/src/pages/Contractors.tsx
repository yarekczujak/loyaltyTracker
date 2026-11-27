import {useState} from 'react';
import {Link, NavLink, useNavigate, useParams} from 'react-router';

import {errorMessage, type Api} from '../api.ts';
import {usePanel} from '../context.ts';
import {DataTable, type Column} from '../table.tsx';
import {Card, ConfirmDialog, Field, FormNote, Loading, useForm, useLoad} from '../ui.tsx';

export type Company = {
  legalName: string;
  taxId: string;
  /** the address, line 1 */
  street: string;
  /** line 2 */
  postalCode: string;
  city: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  notes: string;
};

export type Contractor = {
  id: string;
  name: string;
  active: boolean;
  tagline: string;
  company: Company;
  program: {stampsRequired: number; rewardName: string};
  owners: {email: string; name: string}[];
  stats: {customers: number; stamps: number; voided: number; redeems: number};
  /** its images, by place (their addresses) */
  assets: Partial<Record<string, string>>;
};

/** the columns of both lists of contractors; `link`: the name leads to the contractor (not a removed one) */
function contractorColumns(api: Api, {link}: {link: boolean}): Column<Contractor>[] {
  return [
    {
      key: 'name',
      label: 'Nazwa',
      value: b => b.name,
      render: b => (
        <span className="with-logo">
          {b.assets.logo && <img src={api.url(b.assets.logo)} alt="" />}
          {link ? <Link to={`/firmy/${b.id}`}>{b.name}</Link> : <span>{b.name}</span>}
        </span>
      ),
    },
    {key: 'id', label: 'Identyfikator', value: b => b.id, render: b => <code>{b.id}</code>},
    {key: 'nip', label: 'NIP', value: b => b.company.taxId || '—'},
    {key: 'owners', label: 'Właściciel', value: b => b.owners.map(o => o.email).join(', ') || '—'},
    {key: 'customers', label: 'Klienci', value: b => b.stats.customers, num: true},
    {key: 'stamps', label: 'Pieczątki', value: b => b.stats.stamps - b.stats.voided, num: true},
    {key: 'redeems', label: 'Nagrody', value: b => b.stats.redeems, num: true},
  ];
}

/** the head of the contractors' pages: the title, a new one, the tabs */
function ContractorsHead() {
  return (
    <>
      <div className="page-head">
        <h1>Kontrahenci</h1>
        <Link className="button" to="/kontrahenci/nowy">
          Dodaj kontrahenta
        </Link>
      </div>
      <nav className="tabs">
        <NavLink to="/" end>
          Kontrahenci
        </NavLink>
        <NavLink to="/kontrahenci/usunieci">Usunięci kontrahenci</NavLink>
      </nav>
    </>
  );
}

/** the removed ones (is_deleted = 'Y'): each can be brought back */
export function DeletedContractors() {
  const {api, refresh} = usePanel();
  const {data, error, reload} = useLoad(
    () => api.get<{businesses: Contractor[]}>('/panel/admin/businesses/deleted'),
    [api],
  );
  const [actionError, setActionError] = useState<string | null>(null);
  const undelete = (id: string) => async () => {
    setActionError(null);
    try {
      await api.post(`/panel/admin/businesses/${id}/undelete`);
      await refresh();
      await reload();
    } catch (e) {
      setActionError(errorMessage(e));
    }
  };
  return (
    <>
      <ContractorsHead />
      <Card>
        <FormNote error={actionError} />
        {!data ? (
          <Loading error={error} />
        ) : (
          <DataTable
            rows={data.businesses}
            rowKey={b => b.id}
            empty="Nie ma usuniętych kontrahentów."
            columns={[
              ...contractorColumns(api, {link: false}),
              {
                key: 'undelete',
                label: '',
                plain: true,
                num: true,
                value: () => null,
                render: b => (
                  <button type="button" className="ok small" onClick={undelete(b.id)}>
                    Przywróć
                  </button>
                ),
              },
            ]}
          />
        )}
      </Card>
    </>
  );
}

/** the admin's start: all the contractors with their numbers */
export function Contractors() {
  const {api, refresh} = usePanel();
  const {data, error, reload} = useLoad(() => api.get<{businesses: Contractor[]}>('/panel/admin/businesses'), [api]);
  const [actionError, setActionError] = useState<string | null>(null);
  /** the contractor asked about before it goes */
  const [removing, setRemoving] = useState<Contractor | null>(null);
  const setActive = (b: Contractor) => async () => {
    setActionError(null);
    try {
      await api.put(`/panel/admin/businesses/${b.id}`, {active: !b.active});
      await reload();
    } catch (e) {
      setActionError(errorMessage(e));
    }
  };
  return (
    <>
      <ContractorsHead />
      <Card>
        <FormNote error={actionError} />
        {!data ? (
          <Loading error={error} />
        ) : (
          <DataTable
            rows={data.businesses}
            rowKey={b => b.id}
            empty="Nie ma jeszcze kontrahentów."
            columns={[
              ...contractorColumns(api, {link: true}),
              {
                key: 'toggle',
                label: '',
                plain: true,
                num: true,
                value: () => null,
                render: b => (
                  <span className="actions">
                    <button
                      type="button"
                      className={b.active ? 'ghost small toggle' : 'ok small toggle'}
                      onClick={setActive(b)}>
                      <span>{b.active ? 'Dezaktywuj' : 'Aktywuj'}</span>
                      {/* the wider word, unseen: the button as wide either way */}
                      <span className="toggle-sizer" aria-hidden="true">
                        Dezaktywuj
                      </span>
                    </button>
                    <button type="button" className="danger small" onClick={() => setRemoving(b)}>
                      Usuń
                    </button>
                  </span>
                ),
              },
            ]}
          />
        )}
      </Card>
      {removing && (
        <ConfirmDialog
          question="Czy na pewno chcesz usunąć?"
          confirm="Usuń"
          onCancel={() => setRemoving(null)}
          onConfirm={async () => {
            const b = removing;
            setRemoving(null);
            setActionError(null);
            try {
              await api.del(`/panel/admin/businesses/${b.id}`);
              await refresh();
              await reload();
            } catch (e) {
              setActionError(errorMessage(e));
            }
          }}
        />
      )}
    </>
  );
}

const COMPANY_FIELDS: [keyof Company, string][] = [
  ['legalName', 'Pełna nazwa firmy'],
  ['taxId', 'NIP'],
  ['contactName', 'Osoba kontaktowa'],
  ['contactEmail', 'E-mail kontaktowy'],
  ['contactPhone', 'Telefon'],
];

type FieldOf = (name: 'street' | 'postalCode' | 'city') => {value: string; onChange: (v: string) => void};

/** the address in two lines, as on an envelope: the street and number; the postal code and the city */
function AddressFields({field}: {field: FieldOf}) {
  return (
    <div className="address">
      <Field label="Ulica i numer" {...field('street')} />
      <div className="address-line">
        <Field label="Kod pocztowy" {...field('postalCode')} />
        <Field label="Miejscowość" {...field('city')} />
      </div>
    </div>
  );
}

const EMPTY_COMPANY: Company = {
  legalName: '',
  taxId: '',
  street: '',
  postalCode: '',
  city: '',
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
    ...EMPTY_COMPANY,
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
      company,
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
            <Field label="Nazwa" required {...form.field('name')} />
            <Field
              label="Identyfikator (w kodzie QR)"
              required
              pattern="[a-z0-9-]{1,40}"
              {...form.field('id')}
            />
            {COMPANY_FIELDS.map(([key, label]) => (
              <Field key={key} label={label} {...form.field(key)} />
            ))}
          </div>
          <AddressFields field={form.field} />
          <Field label="Notatki" multiline {...form.field('notes')} />
        </Card>
        <Card title="Kasa">
          <div className="grid">
            <Field label="Identyfikator kasy" required pattern="[a-z0-9-]{1,40}" {...form.field('tillId')} />
            <Field label="Kasa" required {...form.field('tillLabel')} />
          </div>
        </Card>
        <Card title="Właściciel (opcjonalnie)">
          <div className="grid">
            <Field label="E-mail właściciela" type="email" {...form.field('ownerEmail')} />
            <Field label="Imię właściciela" {...form.field('ownerName')} />
            <Field label="Hasło właściciela" type="password" {...form.field('ownerPassword')} />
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

/** the contractor's name and company data - for the admin */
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
  const values = (c: Contractor) => ({name: c.name, ...c.company});
  const form = useForm(values(contractor));
  const save = form.submit(async ({name, ...company}) => {
    const {business} = await api.put<{business: Contractor}>(`/panel/admin/businesses/${contractor.id}`, {
      name,
      company,
    });
    form.setValues(values(business));
    await onSaved();
  });
  return (
    <form onSubmit={save}>
      <Card title="Dane firmy">
        <div className="grid">
          <Field label="Nazwa" required {...form.field('name')} />
          {COMPANY_FIELDS.map(([key, label]) => (
            <Field key={key} label={label} {...form.field(key)} />
          ))}
        </div>
        <AddressFields field={form.field} />
        <Field label="Notatki" multiline {...form.field('notes')} />
        <FormNote error={form.error} saved={form.saved} />
        <button type="submit">Zapisz</button>
      </Card>
    </form>
  );
}
