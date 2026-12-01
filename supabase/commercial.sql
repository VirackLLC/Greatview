-- Existing installations: run AFTER legal-pages.sql. No reseed, account or photo writes.
begin;

create or replace function app_private.valid_commercial(doc jsonb, launch boolean default false)
returns boolean language plpgsql immutable set search_path = ''
as $$
declare c jsonb; section jsonb;
begin
  if not (doc ? 'commercial') then return true; end if;
  c := doc->'commercial';
  if jsonb_typeof(c) <> 'object' or not (c ?& array['enabled','hero','heroAlt','featured','services','gallery','website'])
    or jsonb_typeof(c->'enabled') <> 'boolean'
    or jsonb_typeof(c->'heroAlt') <> 'string' or length(c->>'heroAlt') > 300 then return false; end if;
  -- Reuse the current album-aware validators without replacing their photo limits.
  if not coalesce(app_private.valid_content(jsonb_build_object(
    'hero',c->'hero','featured',c->'featured','services',c->'services','gallery',c->'gallery',
    'license',doc->'license','serviceArea',doc->'serviceArea')),false)
    or not coalesce(app_private.valid_website(c->'website'),false)
    or not coalesce(app_private.valid_legal_pages(c->'website'),false) then return false; end if;
  if launch and c->'enabled' = 'true'::jsonb then
    if c->'hero' = 'null'::jsonb or length(btrim(c->>'heroAlt', E' \t\n\r\f\013')) = 0 then return false; end if;
    for section in select jsonb_array_elements(c->'website'->'sections') loop
      if section->'visible' = 'true'::jsonb then
        if section->>'id' = 'spotlight' and c->'featured' = 'null'::jsonb then return false; end if;
        if section->>'id' = 'gallery' and jsonb_array_length(c->'gallery') = 0 then return false; end if;
        if section->>'id' = 'services' and jsonb_array_length(c->'services') = 0 then return false; end if;
        if section->>'id' = 'services' and exists(select 1 from jsonb_array_elements(c->'services') service where service->'image' = 'null'::jsonb) then return false; end if;
      end if;
    end loop;
  end if;
  return true;
exception when others then return false;
end;
$$;
revoke all on function app_private.valid_commercial(jsonb,boolean) from public, anon, authenticated;

-- Guards cover the existing RPCs and direct owner maintenance; access policies stay unchanged.
-- Drafts may be incomplete for launch; only public writes require launch readiness.
create or replace function app_private.guard_commercial_write()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.content is null then return new; end if; -- Discard and publish can clear a draft.
  if not coalesce(app_private.valid_commercial(new.content, TG_TABLE_SCHEMA = 'public'),false) then
    raise exception 'Check Commercial fields. Replace reference photos or hide unfinished project sections before launch.' using errcode = '22023';
  end if;
  if not (new.content ? 'commercial') then
    if (TG_OP = 'UPDATE' and old.content ? 'commercial')
      or (TG_TABLE_SCHEMA = 'app_private' and exists(select 1 from public.site_content where id=1 and content ? 'commercial')) then
      raise exception 'Reload the website editor to preserve Commercial content' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function app_private.guard_commercial_write() from public, anon, authenticated;
drop trigger if exists guard_commercial_publication on public.site_content;
create trigger guard_commercial_publication before insert or update on public.site_content
for each row execute function app_private.guard_commercial_write();
drop trigger if exists guard_commercial_draft on app_private.site_draft;
create trigger guard_commercial_draft before insert or update on app_private.site_draft
for each row execute function app_private.guard_commercial_write();

create or replace function public.commercial_ready()
returns boolean language sql stable security definer set search_path = ''
as $$ select public.can_edit_site(); $$;
revoke all on function public.commercial_ready() from public, anon;
grant execute on function public.commercial_ready() to authenticated;
notify pgrst, 'reload schema';
commit;
