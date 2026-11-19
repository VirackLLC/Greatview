-- Run AFTER the current setup.sql. Review and test against staging first.
-- Additive: does not rewrite published content, reset accounts, or delete photos.
begin;

create table if not exists app_private.site_draft (
  id integer primary key check (id = 1),
  content jsonb,
  version integer not null default 0,
  base_version integer,
  updated_at timestamptz not null default now()
);
alter table app_private.site_draft enable row level security;
revoke all on app_private.site_draft from public, anon, authenticated;
insert into app_private.site_draft(id) values (1) on conflict (id) do nothing;

create or replace function app_private.valid_website(value jsonb)
returns boolean language plpgsql immutable set search_path = ''
as $$
declare field record; section jsonb; limits jsonb := '{
 "tagline":80,"navQuote":35,"stickyQuote":35,"heroTitle":60,"heroEmphasis":60,"heroDescription":350,"heroButton":40,
 "spotlightLabel":60,"spotlightTitle":100,"spotlightReview":700,"projectCount":30,"projectCountLabel":60,"rating":30,"ratingLabel":60,
 "spotlightServiceLabel":50,"spotlightService":100,"servicesLabel":60,"servicesTitle":100,"servicesDescription":350,
 "galleryLabel":60,"galleryTitle":100,"galleryDescription":350,"footerAbout":700,"contactHeading":60,"phoneLabel":40,"emailLabel":40,
 "locationHeading":50,"availability":80,"quoteHeading":100,"quoteSubmit":40,"quoteSuccessHeading":80,"quoteSuccess":400,
 "servicesNav":30,"galleryNav":30,"projectsNav":30
}';
begin
  if value is null or jsonb_typeof(value) <> 'object' or value->'schemaVersion' is distinct from '1'::jsonb then return false; end if;
  if not (value ?& array['brand','text','contact','sections']) then return false; end if;
  if jsonb_typeof(value->'brand') <> 'object' or not ((value->'brand') ?& array['name','logo','palette','fonts']) then return false; end if;
  if jsonb_typeof(value->'brand'->'name') <> 'string' or length(btrim(value->'brand'->>'name')) < 1 or length(value->'brand'->>'name') > 100 then return false; end if;
  if not app_private.valid_photo_url(value->'brand'->'logo') then return false; end if;
  if jsonb_typeof(value->'brand'->'palette') <> 'string' or jsonb_typeof(value->'brand'->'fonts') <> 'string'
    or value->'brand'->>'palette' not in ('original','earth','olive') or value->'brand'->>'fonts' not in ('original','classic','simple') then return false; end if;
  if jsonb_typeof(value->'text') <> 'object' then return false; end if;
  for field in select * from jsonb_each_text(limits) loop
    if not ((value->'text') ? field.key) or jsonb_typeof(value->'text'->field.key) <> 'string'
      or length(btrim(value->'text'->>field.key)) < 1 or length(value->'text'->>field.key) > field.value::integer then return false; end if;
  end loop;
  if jsonb_typeof(value->'contact') <> 'object' or not ((value->'contact') ?& array['phone','email']) then return false; end if;
  if jsonb_typeof(value->'contact'->'phone') <> 'string' or (value->'contact'->>'phone') !~ '^[+0-9() .-]{7,30}$'
    or length(regexp_replace(value->'contact'->>'phone', '[^0-9]', '', 'g')) < 7 then return false; end if;
  if jsonb_typeof(value->'contact'->'email') <> 'string' or length(value->'contact'->>'email') > 160
    or (value->'contact'->>'email') !~ '^[A-Za-z0-9.!#$%&''*+/=?^_`{|}~-]+@[A-Za-z0-9-]+([.][A-Za-z0-9-]+)+$' then return false; end if;
  if jsonb_typeof(value->'sections') <> 'array' or jsonb_array_length(value->'sections') <> 3 then return false; end if;
  for section in select jsonb_array_elements(value->'sections') loop
    if jsonb_typeof(section) <> 'object' or not (section ?& array['id','visible'])
      or section->>'id' not in ('spotlight','services','gallery') or jsonb_typeof(section->'visible') <> 'boolean' then return false; end if;
  end loop;
  if (select count(distinct s->>'id') <> 3 from jsonb_array_elements(value->'sections') s) then return false; end if;
  return true;
exception when others then return false;
end;
$$;

create or replace function app_private.valid_editor_content(doc jsonb)
returns boolean language sql immutable set search_path = ''
as $$
  select coalesce(app_private.valid_content(doc), false)
    and coalesce(app_private.valid_website(doc->'website'), false);
$$;
revoke all on function app_private.valid_website(jsonb) from public, anon, authenticated;
revoke all on function app_private.valid_editor_content(jsonb) from public, anon, authenticated;

create or replace function public.get_site_draft()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare result jsonb;
begin
  if not public.can_edit_site() then raise exception 'Only approved editors can access drafts' using errcode = '42501'; end if;
  select jsonb_build_object('content', content, 'version', version, 'base_version', base_version)
    into result from app_private.site_draft where id = 1;
  return result;
end;
$$;

create or replace function public.save_site_draft(new_content jsonb, expected_draft_version integer, expected_published_version integer)
returns jsonb language plpgsql security definer set search_path = ''
as $$
begin
  if not public.can_edit_site() then raise exception 'Only approved editors can save drafts' using errcode = '42501'; end if;
  if not app_private.valid_editor_content(new_content) then raise exception 'Please check the website fields, photos and license' using errcode = '22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(76432119);
  -- Lock published content too, including when an older publisher is still installed.
  perform 1 from public.site_content where id=1 and version=expected_published_version for update;
  if not found then raise exception 'Published content changed; reload before saving a draft' using errcode = '40001'; end if;
  update app_private.site_draft set content=new_content, version=version+1, base_version=expected_published_version, updated_at=now()
    where id=1 and version=expected_draft_version and (content is null or base_version=expected_published_version);
  if not found then raise exception 'Another editor changed the draft; reload before saving' using errcode = '40001'; end if;
  return public.get_site_draft();
end;
$$;

create or replace function public.discard_site_draft(expected_draft_version integer)
returns jsonb language plpgsql security definer set search_path = ''
as $$
begin
  if not public.can_edit_site() then raise exception 'Only approved editors can discard drafts' using errcode = '42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(76432119);
  update app_private.site_draft set content=null, base_version=null, version=version+1, updated_at=now()
    where id=1 and version=expected_draft_version;
  if not found then raise exception 'Another editor changed the draft; reload before discarding' using errcode = '40001'; end if;
  return public.get_site_draft();
end;
$$;

create or replace function public.publish_site(new_content jsonb, expected_version integer)
returns integer language plpgsql security definer set search_path = ''
as $$
declare next_version integer;
begin
  if not public.can_edit_site() then raise exception 'Only approved editors can publish' using errcode = '42501'; end if;
  if not coalesce(app_private.valid_content(new_content), false)
    or (new_content ? 'website' and not app_private.valid_website(new_content->'website')) then
    raise exception 'Please check the website fields, photos and license' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(76432119);
  -- Older clients must not silently erase settings created by the new editor.
  if exists(select 1 from app_private.site_draft where id=1 and content=new_content and base_version is distinct from expected_version) then
    raise exception 'The saved draft was based on an older published version; review it before publishing' using errcode = '40001';
  end if;
  if exists(select 1 from public.site_content where id=1 and content ? 'website') and not (new_content ? 'website') then
    raise exception 'Reload the website editor before publishing' using errcode = '22023';
  end if;
  update public.site_content set content=new_content, version=version+1, updated_at=now()
    where id=1 and version=expected_version returning version into next_version;
  if next_version is null then raise exception 'The website changed in another tab; reload before publishing' using errcode = '40001'; end if;
  update app_private.site_draft set content=null, base_version=null, version=version+1, updated_at=now()
    where id=1 and content=new_content;
  return next_version;
end;
$$;

revoke all on function public.get_site_draft() from public, anon;
revoke all on function public.save_site_draft(jsonb,integer,integer) from public, anon;
revoke all on function public.discard_site_draft(integer) from public, anon;
revoke all on function public.publish_site(jsonb,integer) from public, anon;
grant execute on function public.get_site_draft() to authenticated;
grant execute on function public.save_site_draft(jsonb,integer,integer) to authenticated;
grant execute on function public.discard_site_draft(integer) to authenticated;
grant execute on function public.publish_site(jsonb,integer) to authenticated;
notify pgrst, 'reload schema';
commit;
