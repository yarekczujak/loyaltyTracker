-- The admin of the whole system (the panel for managing all the contractors) and the contractors' company data.

alter table staff_users add column is_admin boolean not null default false;

alter table businesses
  add column legal_name text not null default '',
  -- NIP, digits only
  add column tax_id text not null default '',
  add column address text not null default '',
  add column contact_name text not null default '',
  add column contact_email text not null default '',
  add column contact_phone text not null default '',
  add column notes text not null default '';
