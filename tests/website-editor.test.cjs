const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const load = () => import('../shared/website-editor.mjs');

test('website defaults preserve the imported content and curated brand', async () => {
  const { defaultWebsite, normalizeWebsite, validateWebsite, LOGO_URL } = await load();
  const defaults = defaultWebsite();
  assert.equal(validateWebsite(defaults), '');
  assert.deepEqual(normalizeWebsite(), defaults);
  assert.equal(defaults.brand.logo, LOGO_URL);
  assert.equal(defaults.brand.palette, 'original');
  assert.equal(defaults.brand.fonts, 'original');
  assert.equal(defaults.text.heroTitle, 'We Build');
  assert.deepEqual(defaults.sections.map(s => s.id), ['spotlight', 'services', 'gallery']);
  const a = defaultWebsite(), b = defaultWebsite();
  a.sections.reverse(); a.text.heroTitle = 'Changed';
  assert.notDeepEqual(a, b);
  assert.equal(b.text.heroTitle, 'We Build');
});
test('website validation restricts branding, URLs, contacts, and section controls', async () => {
  const { defaultWebsite, validateWebsite } = await load();
  const invalid = [
    w => { w.brand.name = ''; }, w => { w.brand.palette = 'red; background:url(x)'; },
    w => { w.brand.fonts = null; }, w => { w.brand.palette = 'toString'; },
    w => { w.brand.logo = 'data:image/svg+xml,<svg onload=alert(1)>'; },
    w => { w.contact.phone = 'javascript:alert(1)'; }, w => { w.contact.email = 'x@example.com?bcc=evil'; },
    w => { w.sections[0].id = 'footer'; }, w => { w.sections[1].id = 'spotlight'; },
    w => { w.sections[0].visible = 'false'; }, w => { w.text.heroTitle = ' '; },
    w => { w.text.heroTitle = 'x'.repeat(61); }
  ];
  for (const change of invalid) { const w = defaultWebsite(); change(w); assert.ok(validateWebsite(w)); }
  const w = defaultWebsite(); w.brand.logo = null; w.sections.reverse(); w.sections[0].visible = false;
  assert.equal(validateWebsite(w), '');
});
test('plain entered text stays data and all model limits agree with SQL', async () => {
  const { defaultWebsite, validateWebsite, TEXT_FIELDS } = await load();
  const w = defaultWebsite();
  w.text.heroTitle = '<img src=x onerror=alert(1)>';
  assert.equal(validateWebsite(w), '');
  const sql = fs.readFileSync('supabase/website-editor.sql', 'utf8');
  for (const field of TEXT_FIELDS) assert.ok(sql.includes(`"${field.key}":${field.max}`), field.key);
});
test('change summaries include all editable content areas without internal values', async () => {
  const { defaultWebsite, changedAreas } = await load();
  const before = { services: [], gallery: [], website: defaultWebsite() };
  const after = structuredClone(before);
  after.website.brand.palette = 'olive'; after.website.text.heroTitle = 'New title';
  after.website.sections.reverse(); after.website.contact.phone = '480-111-2222';
  after.services.push({ id: 'test' });
  assert.deepEqual(changedAreas(before, after), ['Services and albums', 'Brand', 'Page text', 'Contact details', 'Page sections']);
});
test('save errors distinguish validation, authorization, concurrency and missing setup', async () => {
  const { publishErrorMessage } = await load();
  assert.match(publishErrorMessage({ code: '22023' }), /not accepted/);
  assert.match(publishErrorMessage({ code: '42501' }), /access/);
  assert.match(publishErrorMessage({ code: '40001' }), /newer version/);
  assert.match(publishErrorMessage({ code: 'PGRST202' }), /not been installed/);
  assert.match(publishErrorMessage({}), /connection/);
});
