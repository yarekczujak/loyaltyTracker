-- A contractor's status: the admin sets it inactive - its codes give nothing, its people have no panel.

alter table businesses add column active boolean not null default true;
