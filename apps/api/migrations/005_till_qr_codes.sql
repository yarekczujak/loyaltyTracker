-- The till's QR code as drawn (with the chosen logo), kept: drawn again only when the logo in it changes.

create table till_qr_codes (
  business_id text not null,
  till_id text not null,
  -- the logo it was drawn with: '<place>:<sha256>' or 'none'
  logo_key text not null,
  png bytea not null,
  created_at timestamptz not null default now(),
  primary key (business_id, till_id),
  foreign key (business_id, till_id) references tills (business_id, id) on delete cascade
);
