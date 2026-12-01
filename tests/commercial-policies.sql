begin;
select set_config('request.jwt.claim.sub','11111111-1111-4111-a111-111111111111',false);
set role authenticated;
select public.test_assert(public.commercial_ready(),'approved owner can use Commercial');
select public.discard_site_draft(5);
select public.save_site_draft(
  (select doc from public.test_editor_seed) || jsonb_build_object('commercial',(select doc from public.test_commercial_seed)),6,9);
select public.test_assert((public.get_site_draft()->'content'->'commercial'->>'enabled')='false','hidden Commercial draft saved');
do $$ begin
  perform public.save_site_draft((select doc from public.test_editor_seed),7,9);
  raise exception 'older client erased Commercial draft';
exception when invalid_parameter_value then raise notice 'PASS: older client cannot erase Commercial draft'; end $$;
select public.test_assert(public.publish_site(
  (select doc from public.test_editor_seed) || jsonb_build_object('commercial',(select doc from public.test_commercial_seed)),9)=10,'hidden view may be published without reference URLs');
do $$ begin
  perform public.publish_site(jsonb_set((select content from public.site_content),'{commercial,enabled}','true'),10);
  raise exception 'reference-only view enabled';
exception when invalid_parameter_value then raise notice 'PASS: real hero required to launch'; end $$;
do $$ begin
  perform public.publish_site(jsonb_set((select content from public.site_content),'{commercial,hero}',to_jsonb('https://example.invalid/placeholder.jpg'::text)),10);
  raise exception 'external placeholder accepted';
exception when invalid_parameter_value then raise notice 'PASS: placeholder URLs rejected'; end $$;
select public.test_assert(public.publish_site(
  jsonb_set(jsonb_set(jsonb_set((select content from public.site_content),'{commercial,hero}',(select content->'hero' from public.site_content)),'{commercial,heroAlt}','"Fixture commercial building"'),'{commercial,enabled}','true'),10)=11,'real photo and alt permit launch with optional sections hidden');
do $$ begin
  perform public.publish_site(jsonb_set((select content from public.site_content),'{commercial,website,sections,0,visible}','true'),11);
  raise exception 'empty spotlight enabled';
exception when invalid_parameter_value then raise notice 'PASS: unfinished spotlight cannot launch'; end $$;
do $$ begin
  perform public.publish_site((select content-'commercial' from public.site_content),11);
  raise exception 'older client erased published Commercial';
exception when invalid_parameter_value then raise notice 'PASS: published Commercial protected'; end $$;
select public.test_assert(public.publish_site(jsonb_set((select content from public.site_content),'{commercial,enabled}','false'),11)=12,'owner can hide Commercial');
select public.test_assert((select content->'commercial'->>'heroAlt'='Fixture commercial building' from public.site_content),'hiding retains Commercial content');
select public.test_assert(public.publish_site(jsonb_set((select content from public.site_content),'{commercial,enabled}','true'),12)=13,'owner can reenable Commercial');
reset role;
set role anon;
do $$ begin
  perform public.commercial_ready();
  raise exception 'anonymous readiness call accepted';
exception when insufficient_privilege then raise notice 'PASS: anonymous Commercial administration denied'; end $$;
reset role;
rollback;
