-- A till removed in the panel: its QR code works no more; the stamps given at it stay in the history.

alter table tills add column removed_at timestamptz;
