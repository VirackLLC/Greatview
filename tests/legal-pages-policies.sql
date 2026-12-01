-- Isolated test fixtures only. Leaves the previous tests' published state unchanged.
begin;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-a111-111111111111', true);
set local role authenticated;
select public.test_assert(public.legal_pages_ready(), 'approved owner can check legal page setup');
select public.discard_site_draft(5);
do $$
declare doc jsonb; published_before jsonb; result jsonb;
begin
  select content into published_before from public.site_content where id=1;
  select jsonb_set(seed.doc, '{website,legalPages}', '[{"id":"privacy-policy","title":"Test policy","body":"Test fixture content only.","enabled":true}]')
    into doc from public.test_editor_seed seed;
  result := public.save_site_draft(doc,6,9);
  assert result->>'version' = '7', 'legal draft saved';
  assert (select content=published_before from public.site_content where id=1), 'legal draft changed public content';
  begin
    perform public.save_site_draft(doc #- '{website,legalPages}',7,9);
    raise exception 'older client erased private legal pages';
  exception when invalid_parameter_value then raise notice 'PASS: old client cannot erase private legal draft';
  end;
  assert public.publish_site(doc,9)=10, 'legal pages could not be published';
  assert (select content->'website'->'legalPages'->0->>'body'='Test fixture content only.' from public.site_content where id=1), 'published page text lost';
  begin
    perform public.publish_site(doc #- '{website,legalPages}',10);
    raise exception 'older client erased legal pages';
  exception when invalid_parameter_value then raise notice 'PASS: old client cannot erase published legal pages';
  end;
  begin
    perform public.save_site_draft(jsonb_set(doc,'{website,legalPages,0,body}','"   "'),8,10);
    raise exception 'enabled blank page was saved';
  exception when invalid_parameter_value then raise notice 'PASS: blank enabled legal pages rejected';
  end;
  begin
    perform public.publish_site(jsonb_set(doc,'{website,legalPages,0,id}','"../admin"'),10);
    raise exception 'unsafe legal page path was published';
  exception when invalid_parameter_value then raise notice 'PASS: unsafe legal path rejected';
  end;
  begin
    perform public.publish_site(jsonb_set(doc,'{website,legalPages}',(doc->'website'->'legalPages') || (doc->'website'->'legalPages')),10);
    raise exception 'duplicate legal page IDs accepted';
  exception when invalid_parameter_value then raise notice 'PASS: duplicate legal IDs rejected';
  end;
  assert public.publish_site(jsonb_set(doc,'{website,legalPages,0,enabled}','false'),10)=11, 'hiding legal page failed';
  assert public.publish_site(jsonb_set(doc,'{website,legalPages}','[]'),11)=12, 'deleting all legal pages failed';
end;
$$;
reset role;
set local role anon;
do $$ begin
  perform public.legal_pages_ready();
  raise exception 'anonymous legal readiness allowed';
exception when insufficient_privilege then raise notice 'PASS: anonymous legal RPC denied'; end $$;
select public.test_assert((select content->'website'->'legalPages'='[]'::jsonb from public.site_content where id=1),'public sees current legal pages only');
reset role;
rollback;
