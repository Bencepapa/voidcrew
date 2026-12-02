-- Run after shared-editor.sql and shared-texture-folders.sql.
-- Restrict deletions to asset paths. In particular, deletion records are permanent.
drop policy if exists delete_textures on storage.objects;
drop policy if exists delete_editor_assets on storage.objects;
create policy delete_editor_assets on storage.objects
for delete to authenticated
using (
  bucket_id = 'void-textures'
  and exists (select 1 from public.void_editors where user_id = auth.uid())
  and (
    name ~ '^(scifi|fantasy)/[a-z0-9-]+[.]png$'
    or name ~ '^(scifi|fantasy)/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/.+$'
    or name ~ '^(scifi|fantasy)/(decal|item|portrait|sky|prop|door|actor|sound)/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/.+$'
    or name ~ '^(scifi|fantasy)/story/[a-z0-9][a-z0-9_-]{0,63}/.+$'
    or name ~ '^common/(dialogue|shop)/[a-z0-9][a-z0-9_-]{0,63}/.+$'
  )
);
