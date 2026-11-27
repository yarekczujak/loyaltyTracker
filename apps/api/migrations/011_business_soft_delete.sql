-- A contractor removed in the panel stays in the database: is_deleted = 'Y' - gone for the panel, the app, the scans.

alter table businesses add column is_deleted char(1) not null default 'N' check (is_deleted in ('Y', 'N'));
