const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createLegalHandler } = require('../api/legal');
const { renderLegalPage } = require('../server/legal-template.cjs');

function response() {
  return {
    code: 200, headers: {}, body: '',
    setHeader(key, value) { this.headers[key] = value; },
    status(code) { this.code = code; return this; },
    send(body) { this.body = body; return this; }
  };
}
const model = () => import('../shared/legal-pages.mjs');
const website = async () => (await import('../shared/website-editor.mjs')).defaultWebsite();
const fixture = { id: 'privacy-policy', title: 'Test policy', body: 'Test-only first paragraph.\n\nSecond paragraph <script>alert(1)</script>', enabled: true };

test('legal page defaults are blank, hidden, independent, and backward compatible', async () => {
  const { defaultLegalPages, visibleLegalPages, normalizeLegalPages } = await model();
  const a = defaultLegalPages(), b = defaultLegalPages();
  assert.equal(a.length, 2);
  assert.ok(a.every(page => !page.enabled && page.body === ''));
  a[0].body = 'Changed';
  assert.equal(b[0].body, '');
  assert.deepEqual(visibleLegalPages(b), []);
  assert.deepEqual(normalizeLegalPages(undefined), b);
  assert.equal(normalizeLegalPages(null), null);
  const { normalizeWebsite, validateWebsite } = await import('../shared/website-editor.mjs');
  const old = await website(); delete old.legalPages;
  assert.equal(validateWebsite(old), '');
  assert.deepEqual(normalizeWebsite(old).legalPages, b);
});
test('legal validation prevents missing content, malformed paths and oversized or duplicate pages', async () => {
  const { validateLegalPages, legalPageHref, visibleLegalPages } = await model();
  assert.equal(validateLegalPages([fixture]), '');
  assert.equal(legalPageHref(fixture), '/legal/privacy-policy');
  const invalid = [
    null, {}, [null], [fixture, fixture], Array.from({ length: 9 }, (_, i) => ({ ...fixture, id: `page-${i}` })),
    [{ ...fixture, id: '../admin' }], [{ ...fixture, id: 'javascript:alert(1)' }],
    [{ ...fixture, title: ' ' }], [{ ...fixture, title: 'x'.repeat(81) }],
    [{ ...fixture, body: '\n\t ' }], [{ ...fixture, body: 'x'.repeat(50001) }],
    [{ ...fixture, enabled: 'true' }], [{ ...fixture, body: null }]
  ];
  for (const pages of invalid) assert.ok(validateLegalPages(pages), JSON.stringify(pages)?.slice(0, 100));
  assert.equal(validateLegalPages([{ ...fixture, body: '', enabled: false }]), '');
  assert.deepEqual(visibleLegalPages([{ ...fixture, enabled: false }]), []);
  assert.throws(() => legalPageHref({ id: '../secret' }));
});
test('legal changes are included in Publish confirmation and malformed pages are not normalized away', async () => {
  const { changedAreas, normalizeWebsite, validateWebsite } = await import('../shared/website-editor.mjs');
  const before = { website: await website() };
  const after = structuredClone(before);
  after.website.legalPages = [fixture];
  assert.deepEqual(changedAreas(before, after), ['Legal pages']);
  const malformed = normalizeWebsite({ ...before.website, legalPages: null });
  assert.equal(malformed.legalPages, null);
  assert.ok(validateWebsite(malformed));
});
test('public legal pages use only published content, correct status and safe text', async () => {
  const settings = await website(); settings.legalPages = [fixture];
  const handler = createLegalHandler(async () => settings);
  const res = response();
  await handler({ method: 'GET', query: { page: 'privacy-policy' } }, res);
  assert.equal(res.code, 200);
  assert.ok(res.body.includes('<h1>Test policy</h1>'));
  assert.ok(res.body.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(res.body.includes('paragraph.\n\nSecond'));
  assert.ok(res.body.includes('/legal/privacy-policy'));
  assert.ok(!res.body.includes('ad-tracking.js'));
  assert.equal(res.headers['Cache-Control'], 'no-store');
  assert.ok(res.headers['Content-Security-Policy'].includes("default-src 'none'"));
  const head = response();
  await handler({ method: 'HEAD', query: { page: 'privacy-policy' } }, head);
  assert.equal(head.code, 200);
  assert.equal(head.body, '');
});
test('disabled, deleted, draft-only and invalid legal routes return 404 without leaking text', async () => {
  const settings = await website();
  settings.legalPages = [{ ...fixture, enabled: false }];
  for (const id of ['privacy-policy', 'missing', '../admin', ['privacy-policy'], '']) {
    const res = response();
    await createLegalHandler(async () => settings)({ method: 'GET', query: { page: id } }, res);
    assert.equal(res.code, 404);
    assert.ok(!res.body.includes('Second paragraph'));
    assert.equal(res.headers['X-Robots-Tag'], 'noindex');
  }
  const absent = response();
  await createLegalHandler(async () => undefined)({ method: 'GET', query: { page: fixture.id } }, absent);
  assert.equal(absent.code, 404);
});
test('public legal routes fail explicitly on outages and do not accept edits', async () => {
  const out = response();
  await createLegalHandler(async () => { throw new Error('Private error'); })({ method: 'GET', query: { page: fixture.id } }, out);
  assert.equal(out.code, 503);
  assert.ok(!out.body.includes('Private error'));
  const method = response();
  await createLegalHandler(() => { throw new Error('Must not load on write'); })({ method: 'POST' }, method);
  assert.equal(method.code, 405);
});
test('server renderer escapes owner text, metadata and contact without changing page paths', async () => {
  const settings = await website();
  settings.brand.name = '<img src=x onerror=alert(1)>';
  const html = renderLegalPage({ page: { ...fixture, title: '"<Policy>"' }, pages: [fixture], website: settings });
  assert.ok(html.includes('&quot;&lt;Policy&gt;&quot;'));
  assert.ok(!html.includes('<img src=x'));
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('class="legal-body"'));
});
