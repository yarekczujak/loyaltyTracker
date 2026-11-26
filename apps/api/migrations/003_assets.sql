-- The business's images, in the places the customer app uses them; and which of them goes into the till's QR code.

create table business_assets (
  business_id text not null references businesses (id) on delete cascade,
  -- 'logo': on the card; 'scan': under the scanner; 'stamp': the big reward stamp; 'stamp-small': the stamp on the card
  kind text not null check (kind in ('logo', 'scan', 'stamp', 'stamp-small')),
  content_type text not null check (content_type in ('image/png', 'image/jpeg')),
  data bytea not null,
  sha256 text not null,
  updated_at timestamptz not null default now(),
  primary key (business_id, kind)
);

alter table businesses
  add column qr_logo text not null default 'scan' check (qr_logo in ('logo', 'scan', 'stamp', 'stamp-small'));
