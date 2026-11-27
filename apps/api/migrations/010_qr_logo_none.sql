-- "Brak logo": the till's QR code without a logo in it.

alter table businesses drop constraint businesses_qr_logo_check;
alter table businesses add constraint businesses_qr_logo_check
  check (qr_logo in ('none', 'logo', 'scan', 'stamp', 'stamp-small', 'qr'));
