-- The till's random part in its QR code (5 characters), new each time a till is added: the code of a removed till
-- works no more. The tills there now get one too - the codes printed before (without it) work no more.

alter table tills add column secret text;

update tills set secret = (
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '')
    from generate_series(1, 5)
   where tills.id is not null
);

alter table tills alter column secret set not null;
