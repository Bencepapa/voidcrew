-- Apply after shared-editor.sql, shared-public-read.sql and shared-map-authors.sql.
-- The existing append_maps policy allows every signed-in editor to append a revision.
begin;

alter table public.void_maps add column if not exists deleted boolean not null default false;

create or replace view public.void_map_heads with (security_invoker = true) as
  select world,id,revision,title,saved_by,saved_at
  from (
    select distinct on (world,id) world,id,revision,title,saved_by,saved_at,deleted
    from public.void_maps order by world,id,revision desc
  ) as heads
  where not deleted;

create or replace view public.void_map_tombstones with (security_invoker = true) as
  select world,id,revision,title,saved_by,saved_at
  from (
    select distinct on (world,id) world,id,revision,title,saved_by,saved_at,deleted
    from public.void_maps order by world,id,revision desc
  ) as heads
  where deleted;

grant select on public.void_map_tombstones to anon, authenticated;

commit;
