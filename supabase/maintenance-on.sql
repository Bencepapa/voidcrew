-- Maintenance: no editor can add, change or delete anything in the shared store (old open pages included).
-- Reading stays. The dashboard and the service role are not affected. Undo with maintenance-off.sql.
begin;

drop policy if exists maintenance_no_upload on storage.objects;
drop policy if exists maintenance_no_change on storage.objects;
drop policy if exists maintenance_no_delete on storage.objects;
drop policy if exists maintenance_no_maps on public.void_maps;

create policy maintenance_no_upload on storage.objects as restrictive
  for insert to authenticated with check (bucket_id <> 'void-textures');
create policy maintenance_no_change on storage.objects as restrictive
  for update to authenticated using (bucket_id <> 'void-textures');
create policy maintenance_no_delete on storage.objects as restrictive
  for delete to authenticated using (bucket_id <> 'void-textures');
create policy maintenance_no_maps on public.void_maps as restrictive
  for insert to authenticated with check (false);

commit;
