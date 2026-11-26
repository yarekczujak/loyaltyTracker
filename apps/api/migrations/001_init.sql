-- Troll Kebab and the next businesses: the customer app's cards and the business panel.
-- The stamps are a ledger (stamp_events), never a bare counter.

create table businesses (
  -- the slug in the till's QR code: LT1:TILL:<id>:<till>
  id text primary key check (id ~ '^[a-z0-9-]{1,40}$'),
  name text not null,
  tagline text not null default '',
  colors jsonb not null,
  created_at timestamptz not null default now()
);

-- one program per business for now
create table loyalty_programs (
  id text primary key,
  business_id text not null unique references businesses (id) on delete cascade,
  stamps_required int not null check (stamps_required between 1 and 100),
  reward_name text not null
);

create table tills (
  business_id text not null references businesses (id) on delete cascade,
  id text not null check (id ~ '^[a-z0-9-]{1,40}$'),
  label text not null,
  created_at timestamptz not null default now(),
  primary key (business_id, id)
);

-- anonymous: no name, no e-mail - the number (code) is read out at the till
create table customers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  token_hash text not null unique,
  created_at timestamptz not null default now()
);

-- a customer of a business: from the first card opened or the first scan
create table memberships (
  customer_id uuid not null references customers (id) on delete cascade,
  business_id text not null references businesses (id) on delete cascade,
  joined_at timestamptz not null default now(),
  marketing_consent boolean not null default true,
  blocked_at timestamptz,
  primary key (customer_id, business_id)
);

create table staff_users (
  id uuid primary key default gen_random_uuid(),
  -- stored in lower case
  email text not null unique,
  name text not null,
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table business_staff (
  business_id text not null references businesses (id) on delete cascade,
  user_id uuid not null references staff_users (id) on delete cascade,
  role text not null check (role in ('owner', 'staff')),
  primary key (business_id, user_id)
);

create table staff_sessions (
  token_hash text primary key,
  user_id uuid not null references staff_users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create table stamp_events (
  id uuid primary key default gen_random_uuid(),
  -- the order of the events, also within one moment
  seq bigint generated always as identity,
  program_id text not null references loyalty_programs (id) on delete cascade,
  customer_id uuid not null references customers (id) on delete cascade,
  type text not null check (type in ('stamp', 'redeem', 'void')),
  -- 'till': the customer scanned the till's code; 'panel': the staff voided a stamp
  source text not null check (source in ('till', 'panel')),
  till_id text,
  -- a 'void': the stamp it cancels, once only
  voids uuid unique references stamp_events (id),
  staff_user_id uuid references staff_users (id) on delete set null,
  created_at timestamptz not null default now(),
  check ((type = 'void') = (voids is not null))
);
create index stamp_events_card on stamp_events (program_id, customer_id, seq);

create table promotions (
  id uuid primary key default gen_random_uuid(),
  business_id text not null references businesses (id) on delete cascade,
  title text not null,
  body text not null,
  badge text,
  valid_from date not null,
  valid_to date not null check (valid_to >= valid_from),
  created_at timestamptz not null default now()
);

-- a message sent by the business to its customers (who agreed to marketing at the time)
create table campaigns (
  id uuid primary key default gen_random_uuid(),
  business_id text not null references businesses (id) on delete cascade,
  title text not null,
  body text not null,
  recipients int not null default 0,
  sent_by uuid references staff_users (id) on delete set null,
  sent_at timestamptz not null default now()
);

-- the customer's inbox: one row per customer - the welcome, the full card, the campaigns
create table messages (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity,
  business_id text not null references businesses (id) on delete cascade,
  customer_id uuid not null references customers (id) on delete cascade,
  kind text not null check (kind in ('welcome', 'card-full', 'campaign')),
  campaign_id uuid references campaigns (id) on delete cascade,
  title text not null,
  body text not null,
  sent_at timestamptz not null default now(),
  read_at timestamptz
);
create index messages_inbox on messages (customer_id, business_id, seq);
