-- Isolated fixture only; never run against a connected project.
select set_config('request.jwt.claim.sub', '11111111-1111-4111-a111-111111111111', false);
set role authenticated;
select public.test_assert((public.get_site_draft()->>'version')::integer=0, 'draft starts empty');
select public.test_assert(
  (public.save_site_draft((select doc from public.test_editor_seed),0,7)->>'version')::integer=1,
  'owner can save a full website draft');
select public.test_assert((select version=7 and not(content ? 'website') from public.site_content), 'draft does not change the public site');
do $$ begin
  perform public.save_site_draft((select doc from public.test_editor_seed),0,7);
  raise exception 'stale draft overwrote a newer draft';
exception when serialization_failure then raise notice 'PASS: stale draft rejected'; end $$;
do $$ begin
  perform public.save_site_draft((select doc from public.test_editor_seed),1,6);
  raise exception 'draft saved against outdated published version';
exception when serialization_failure then raise notice 'PASS: outdated published base rejected'; end $$;
do $$ begin
  perform public.discard_site_draft(0);
  raise exception 'stale discard erased a draft';
exception when serialization_failure then raise notice 'PASS: stale discard rejected'; end $$;
do $$ begin
  perform public.save_site_draft(jsonb_set((select doc from public.test_editor_seed),'{website,brand,palette}','"unsafe-css"'),1,7);
  raise exception 'unsafe palette accepted';
exception when invalid_parameter_value then raise notice 'PASS: unsafe branding rejected'; end $$;
do $$ begin
  perform public.save_site_draft(jsonb_set((select doc from public.test_editor_seed),'{website,brand,fonts}','null'),1,7);
  raise exception 'null font accepted';
exception when invalid_parameter_value then raise notice 'PASS: null font rejected'; end $$;
do $$ begin
  perform public.publish_site(jsonb_set((select doc from public.test_editor_seed),'{website,contact,email}','"x@example.com?bcc=evil"'),7);
  raise exception 'malformed contact accepted';
exception when invalid_parameter_value then raise notice 'PASS: unsafe contact rejected'; end $$;
do $$ begin
  perform public.publish_site(jsonb_set((select doc from public.test_editor_seed),'{website,sections,0,id}','"footer"'),7);
  raise exception 'essential section made reorderable';
exception when invalid_parameter_value then raise notice 'PASS: essential layout protected'; end $$;
do $$ begin
  update app_private.site_draft set content='{}';
  raise exception 'direct draft write accepted';
exception when insufficient_privilege then raise notice 'PASS: direct draft writes denied'; end $$;
reset role;
set role anon;
do $$ begin
  perform public.get_site_draft();
  raise exception 'anonymous draft read accepted';
exception when insufficient_privilege then raise notice 'PASS: draft read denied to anonymous visitors'; end $$;
do $$ begin
  perform public.discard_site_draft(1);
  raise exception 'anonymous discard accepted';
exception when insufficient_privilege then raise notice 'PASS: anonymous draft discard denied'; end $$;
reset role;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-a222-222222222222', false);
set role authenticated;
do $$ begin
  perform public.get_site_draft();
  raise exception 'revoked user read draft';
exception when insufficient_privilege then raise notice 'PASS: revoked user cannot read draft'; end $$;
do $$ begin
  perform public.save_site_draft((select doc from public.test_editor_seed),1,7);
  raise exception 'revoked user saved draft';
exception when insufficient_privilege then raise notice 'PASS: revoked user cannot save draft'; end $$;
reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-a111-111111111111', false);
set role authenticated;
select public.test_assert(public.publish_site((select doc from public.test_editor_seed),7)=8,'owner can publish website settings with service albums');
select public.test_assert(public.get_site_draft()->'content'='null'::jsonb and (public.get_site_draft()->>'version')::integer=2,'publishing matching draft clears it and advances draft version');
select public.test_assert((select content->'website'->'text'->>'heroTitle'='We Build' from public.site_content),'published text persisted');
do $$ begin
  perform public.publish_site((select doc-'website' from public.test_editor_seed),8);
  raise exception 'older client dropped website settings';
exception when invalid_parameter_value then raise notice 'PASS: older client cannot erase website settings'; end $$;
select public.test_assert((public.save_site_draft((select doc from public.test_editor_seed),2,8)->>'version')::integer=3,'new draft can be saved after publish');
select public.test_assert(public.discard_site_draft(3)->'content'='null'::jsonb,'discard restores empty draft safely');
select public.test_assert((select version=8 and content ? 'website' from public.site_content),'discard leaves published site unchanged');
select public.test_assert((public.save_site_draft((select doc from public.test_editor_seed),4,8)->>'version')::integer=5,'saved draft tracks its base');
select public.test_assert(public.publish_site(jsonb_set((select doc from public.test_editor_seed),'{website,text,heroTitle}','"A newer live title"'),8)=9,'independent publishing preserves a different saved draft');
do $$ begin
  perform public.publish_site((select doc from public.test_editor_seed),9);
  raise exception 'stale saved draft overwrote newer publication';
exception when serialization_failure then raise notice 'PASS: saved draft base enforced on publish'; end $$;
reset role;
