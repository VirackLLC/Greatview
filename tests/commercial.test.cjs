const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createQuoteHandler } = require('../api/quote.js');
const modules = Promise.all([import('../shared/commercial.mjs'), import('../shared/website-editor.mjs'), import('../shared/content.mjs')]);
function response() {
  return { code: 200, setHeader() {}, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
}
test('Commercial defaults are separate, hidden and do not fabricate projects', async () => {
  const [c] = await modules;
  const a = c.defaultCommercial(), b = c.defaultCommercial();
  assert.equal(a.enabled, false);
  assert.equal(a.hero, null);
  assert.equal(a.featured, null);
  assert.deepEqual(a.services, []);
  assert.deepEqual(a.gallery, []);
  assert.ok(a.website.sections.every(s => !s.visible));
  assert.equal(a.website.text.heroButton, 'Discuss Your Project');
  assert.equal(c.validateCommercial(a), null);
  a.website.text.heroTitle = 'Changed';
  assert.notEqual(a.website.text.heroTitle, b.website.text.heroTitle);
  assert.equal(c.normalizeCommercial(null), null);
  assert.ok(c.validateCommercial(c.normalizeCommercial(null)));
});
test('Commercial projection keeps global identity and cannot mutate Residential', async () => {
  const [c, w, m] = await modules;
  const root = { ...m.initialContent(JSON.parse(fs.readFileSync('data.json'))), website: w.defaultWebsite(), commercial: c.defaultCommercial() };
  const before = JSON.stringify(root);
  const active = c.viewContent(root, 'commercial', { preview: true });
  assert.equal(active.hero, c.COMMERCIAL_REFERENCE);
  assert.deepEqual(active.services, []);
  assert.equal(active.website.text.heroTitle, 'Hardscape for');
  assert.deepEqual(active.website.brand, root.website.brand);
  assert.deepEqual(active.website.contact, root.website.contact);
  assert.deepEqual(active.website.legalPages, root.website.legalPages);
  assert.equal(active.serviceArea, root.serviceArea);
  assert.equal(c.viewContent(root, 'commercial'), root);
  assert.equal(c.viewContent(root, 'residential'), root);
  assert.equal(JSON.stringify(root), before);
  assert.ok(w.changedAreas(root, { ...root, commercial: { ...root.commercial, enabled: true } }).includes('Commercial view and visibility'));
});
test('Commercial launch rejects references, missing alt and unfinished visible sections', async () => {
  const [c, , m] = await modules;
  const value = c.defaultCommercial();
  value.enabled = true;
  assert.equal(c.validateCommercial(value), null, 'incomplete launch can remain a private draft');
  assert.ok(c.validateCommercial(value, { launch: true }));
  value.hero = c.COMMERCIAL_REFERENCE;
  assert.ok(c.validateCommercial(value));
  value.hero = m.ORIGINAL_HERO; // Valid host fixture, not a production Commercial assignment.
  value.heroAlt = 'Test fixture';
  assert.equal(c.validateCommercial(value, { launch: true }), null);
  for (const section of value.website.sections) {
    section.visible = true;
    assert.ok(c.validateCommercial(value, { launch: true }));
    section.visible = false;
  }
  value.heroAlt = 'x'.repeat(301);
  assert.ok(c.validateCommercial(value));
});
test('Commercial visibility changes preserve all editable content', async () => {
  const [c, , m] = await modules;
  const value = c.defaultCommercial();
  value.hero = m.ORIGINAL_HERO;
  value.heroAlt = 'Fixture';
  value.website.text.heroButton = 'Discuss fixture';
  const snapshot = JSON.stringify({ ...value, enabled: false });
  for (const enabled of [true, false, true, false]) {
    value.enabled = enabled;
    assert.equal(JSON.stringify({ ...value, enabled: false }), snapshot);
    assert.equal(c.validateCommercial(value, { launch: true }), null);
  }
});
test('inquiry selects services by property type and includes type without changing delivery', async () => {
  const calls = [], deliveries = [];
  const handler = createQuoteHandler(() => ({ emails: { send: async email => { deliveries.push(email); return { error: null }; } } }),
    async type => { calls.push(type); return type === 'Commercial' ? ['Commercial paving'] : ['Pavers']; });
  const lead = { name: 'Fixture', phone: '555-0100', email: 'fixture@example.invalid', message: '<script>test</script>' };
  for (const [propertyType, service] of [['Commercial', 'Commercial paving'], ['Residential', 'Pavers']]) {
    const res = response();
    await handler({ method: 'POST', body: { ...lead, propertyType, service } }, res);
    assert.equal(res.code, 200);
    assert.ok(deliveries.at(-1).html.includes(`<strong>Property type:</strong> ${propertyType}`));
    assert.ok(!deliveries.at(-1).html.includes('<script>'));
    assert.equal(deliveries.at(-1).to, 'greatview.hardscape@gmail.com');
  }
  assert.deepEqual(calls, ['Commercial', 'Residential']);
  for (const propertyType of ['Other', '<script>', null, true]) {
    const res = response();
    await handler({ method: 'POST', body: { ...lead, propertyType, service: 'Pavers' } }, res);
    assert.equal(res.code, 400);
  }
  const wrongService = response();
  await handler({ method: 'POST', body: { ...lead, propertyType: 'Commercial', service: 'Pavers' } }, wrongService);
  assert.equal(wrongService.code, 400);
  assert.equal(deliveries.length, 2);
});
