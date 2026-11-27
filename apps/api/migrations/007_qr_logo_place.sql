-- One more place for an image: 'qr' - the logo in the till's QR code only (the app does not show it).

alter table business_assets drop constraint business_assets_kind_check;
alter table business_assets add constraint business_assets_kind_check
  check (kind in ('logo', 'scan', 'stamp', 'stamp-small', 'qr'));

alter table businesses drop constraint businesses_qr_logo_check;
alter table businesses add constraint businesses_qr_logo_check
  check (qr_logo in ('logo', 'scan', 'stamp', 'stamp-small', 'qr'));
