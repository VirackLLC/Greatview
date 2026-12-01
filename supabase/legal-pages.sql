-- Run AFTER website-editor.sql on an existing installation.
-- Additive: no content/account resets, no photo writes, no new public tables.
begin;

create or replace function app_private.valid_legal_pages(website jsonb)
returns boolean language plpgsql immutable set search_path = ''
as $$
declare page jsonb;
begin
  if website is null or jsonb_typeof(website) <> 'object' then return false; end if;
  -- Existing publications/drafts without this extension remain valid.
  if not (website ? 'legalPages') then return true; end if;
  if jsonb_typeof(website->'legalPages') <> 'array' or jsonb_array_length(website->'legalPages') > 8 then return false; end if;
  for page in select jsonb_array_elements(website->'legalPages') loop
    if jsonb_typeof(page) <> 'object' or not (page ?& array['id','title','body','enabled']) then return false; end if;
    if jsonb_typeof(page->'id') <> 'string' or (page->>'id') !~ '^[a-z][a-z0-9-]{0,79}$' then return false; end if;
    if jsonb_typeof(page->'title') <> 'string' or length(btrim(page->>'title', E' \t\n\r\f\013')) < 1 or length(page->>'title') > 80 then return false; end if;
    if jsonb_typeof(page->'body') <> 'string' or length(page->>'body') > 50000 then return false; end if;
    if jsonb_typeof(page->'enabled') <> 'boolean' then return false; end if;
    if page->'enabled' = 'true'::jsonb and length(btrim(page->>'body', E' \t\n\r\f\013')) < 1 then return false; end if;
  end loop;
  if (select count(*) <> count(distinct p->>'id') from jsonb_array_elements(website->'legalPages') p) then return false; end if;
  return true;
exception when others then return false;
end;
$$;
revoke all on function app_private.valid_legal_pages(jsonb) from public, anon, authenticated;

create or replace function app_private.valid_editor_content(doc jsonb)
returns boolean language sql immutable set search_path = ''
as $$
  select coalesce(app_private.valid_content(doc), false)
    and coalesce(app_private.valid_website(doc->'website'), false)
    and coalesce(app_private.valid_legal_pages(doc->'website'), false);
$$;
revoke all on function app_private.valid_editor_content(jsonb) from public, anon, authenticated;

create or replace function public.legal_pages_ready()
returns boolean language sql stable security definer set search_path = ''
as $$ select public.can_edit_site(); $$;
revoke all on function public.legal_pages_ready() from public, anon;
grant execute on function public.legal_pages_ready() to authenticated;

create or replace function public.save_site_draft(new_content jsonb, expected_draft_version integer, expected_published_version integer)
returns jsonb language plpgsql security definer set search_path = ''
as $$
begin
  if not public.can_edit_site() then raise exception 'Only approved editors can save drafts' using errcode = '42501'; end if;
  if not app_private.valid_editor_content(new_content) then raise exception 'Please check the website and legal page fields' using errcode = '22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(76432119);
  perform 1 from public.site_content where id=1 and version=expected_published_version for update;
  if not found then raise exception 'Published content changed; reload before saving a draft' using errcode = '40001'; end if;
  if (
    exists(select 1 from public.site_content where id=1 and (content->'website') ? 'legalPages')
    or exists(select 1 from app_private.site_draft where id=1 and (content->'website') ? 'legalPages')
  ) and not coalesce((new_content->'website') ? 'legalPages', false) then
    raise exception 'Reload the website editor to preserve legal pages' using errcode = '22023';
  end if;
  update app_private.site_draft set content=new_content, version=version+1, base_version=expected_published_version, updated_at=now()
    where id=1 and version=expected_draft_version and (content is null or base_version=expected_published_version);
  if not found then raise exception 'Another editor changed the draft; reload before saving' using errcode = '40001'; end if;
  return public.get_site_draft();
end;
$$;
revoke all on function public.save_site_draft(jsonb,integer,integer) from public, anon;
grant execute on function public.save_site_draft(jsonb,integer,integer) to authenticated;

create or replace function public.publish_site(new_content jsonb, expected_version integer)
returns integer language plpgsql security definer set search_path = ''
as $$
declare next_version integer;
begin
  if not public.can_edit_site() then raise exception 'Only approved editors can publish' using errcode = '42501'; end if;
  if not coalesce(app_private.valid_content(new_content), false)
    or (new_content ? 'website' and (
      not coalesce(app_private.valid_website(new_content->'website'), false)
      or not coalesce(app_private.valid_legal_pages(new_content->'website'), false)
    )) then
    raise exception 'Please check the website and legal page fields' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(76432119);
  if exists(select 1 from app_private.site_draft where id=1 and content=new_content and base_version is distinct from expected_version) then
    raise exception 'The saved draft was based on an older published version; review it before publishing' using errcode = '40001';
  end if;
  if exists(select 1 from public.site_content where id=1 and content ? 'website') and not (new_content ? 'website') then
    raise exception 'Reload the website editor before publishing' using errcode = '22023';
  end if;
  -- An outdated editor cannot silently erase newly published legal pages.
  if exists(select 1 from public.site_content where id=1 and (content->'website') ? 'legalPages')
    and not coalesce((new_content->'website') ? 'legalPages', false) then
    raise exception 'Reload the website editor to preserve legal pages' using errcode = '22023';
  end if;
  update public.site_content set content=new_content, version=version+1, updated_at=now()
    where id=1 and version=expected_version returning version into next_version;
  if next_version is null then raise exception 'The website changed in another tab; reload before publishing' using errcode = '40001'; end if;
  update app_private.site_draft set content=null, base_version=null, version=version+1, updated_at=now()
    where id=1 and content=new_content;
  return next_version;
end;
$$;
revoke all on function public.publish_site(jsonb,integer) from public, anon;
grant execute on function public.publish_site(jsonb,integer) to authenticated;
notify pgrst, 'reload schema';
commit;
