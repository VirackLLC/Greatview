const { test } = require('node:test');
const assert = require('node:assert/strict');

test('publication explains hidden content in both views without changing visibility', async () => {
  const { publicationVisibilityWarnings } = await import('../admin/section-visibility.js');
  const { defaultWebsite } = await import('../shared/website-editor.mjs');
  const { defaultCommercial } = await import('../shared/commercial.mjs');
  const root = { website: defaultWebsite(), services: [{}], gallery: [{}], featured: 'photo', commercial: defaultCommercial() };
  root.commercial.enabled = true;
  root.commercial.services = [{}];
  root.commercial.gallery = [{}];
  root.commercial.featured = 'photo';
  const original = JSON.stringify(root);
  assert.equal(publicationVisibilityWarnings(root).length, 3);
  assert.match(publicationVisibilityWarnings(root)[0], /Commercial Services is hidden/);
  assert.equal(JSON.stringify(root), original);
  root.website.sections.forEach(section => { section.visible = false; });
  assert.equal(publicationVisibilityWarnings(root).length, 6);
  root.commercial.enabled = false;
  assert.match(publicationVisibilityWarnings(root).at(-1), /Commercial is switched off/);
  root.commercial = defaultCommercial();
  assert.equal(publicationVisibilityWarnings(root).length, 3);
  root.website.sections.forEach(section => { section.visible = true; });
  assert.deepEqual(publicationVisibilityWarnings(root), []);
});
