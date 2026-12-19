-- Lets the void-textures bucket take GLB models (model props). Run once in the SQL editor; safe to run again.
update storage.buckets
set allowed_mime_types = array(
  select distinct mime
  from unnest(allowed_mime_types || array['model/gltf-binary']) as formats(mime)
)
where id = 'void-textures' and allowed_mime_types is not null;
