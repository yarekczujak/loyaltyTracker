-- The contractor's address in two lines, as on an envelope: the street and number; the postal code and the city.
-- The one-text address there is now goes to the first line.

alter table businesses
  add column street text not null default '',
  add column postal_code text not null default '',
  add column city text not null default '';

update businesses set street = address;

alter table businesses drop column address;
