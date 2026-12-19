-- Ends what maintenance-on.sql started.
begin;

drop policy if exists maintenance_no_upload on storage.objects;
drop policy if exists maintenance_no_change on storage.objects;
drop policy if exists maintenance_no_delete on storage.objects;
drop policy if exists maintenance_no_maps on public.void_maps;

commit;
