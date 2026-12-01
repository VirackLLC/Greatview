// Browser fixtures only: no production writes, emails or ad-provider requests.
import { chromium, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { installOwnerMock } from './browser-mocks.mjs';
import { defaultCommercial } from '../shared/commercial.mjs';
import { defaultWebsite } from '../shared/website-editor.mjs';
const base = 'http://127.0.0.1:5000';
const browser = await chromium.launch({ executablePath: process.argv[2] || '/repl/tools/bin/chromium', args: ['--no-sandbox'] });
await mkdir('generated-artifacts/browser', { recursive: true });
let checks = 0;
async function check(name, fn) { await fn(); checks++; console.log(`PASS: ${name}`); }
async function login(page) {
  await page.goto(`${base}/admin`, { waitUntil: 'domcontentloaded' });
  await page.locator('#email').fill('owner@example.invalid');
  await page.locator('#password').fill('test-fixture-password');
  await page.locator('#sign-in').click();
  await expect(page.locator('#editor')).toBeVisible();
}
async function publish(page) {
  page.once('dialog', d => d.accept());
  await page.locator('#save').click();
  await expect(page.locator('#save-status')).toContainText('Published.');
}
try {
  for (const width of (process.argv[3] ? process.argv[3].split(',').map(Number) : [320, 390, 1440])) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: width === 320 ? 'reduce' : 'no-preference' });
    await context.route(/googleadservices|googletagmanager|facebook\.net|facebook\.com\/tr/, r => r.abort());
    const page = await context.newPage();
    const state = await installOwnerMock(page, { passwordChangeRequired: false });
    const residential = structuredClone(state.content);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await login(page);
    const frame = page.frameLocator('#website-preview');
    await check(`${width}: hidden defaults and isolated Commercial reference preview`, async () => {
      await expect(page.locator('#show-commercial')).not.toBeChecked();
      await expect(page.locator('#commercial-live-status')).toHaveText('Hidden');
      await page.locator('#edit-commercial').click();
      await expect(page.locator('#website-heroTitle')).toHaveValue('Hardscape for');
      await page.locator('#website-preview').scrollIntoViewIfNeeded();
      await expect(frame.locator('[data-edit="heroTitle"]')).toHaveText('Hardscape for');
      await expect(frame.locator('#commercial-reference-label')).toBeVisible();
      await page.locator('#show-commercial').click();
      await expect(page.locator('#show-commercial')).not.toBeChecked();
      await expect(page.locator('#editor-status')).toContainText('Replace');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    });
    await page.locator('#website-heroButton').fill('Discuss test project');
    await page.locator('#save-draft').click();
    await expect(page.locator('#save-status')).toContainText('Draft saved privately');
    await check(`${width}: hidden Commercial draft persists without changing Residential`, async () => {
      expect(state.content.commercial).toBeUndefined();
      expect(state.draft.content.hero).toBe(residential.hero);
      expect(state.draft.content.services).toEqual(residential.services);
      expect(state.draft.content.gallery).toEqual(residential.gallery);
      expect(state.draft.content.commercial.enabled).toBe(false);
      await page.reload();
      await expect(page.locator('#editor')).toBeVisible();
      await page.locator('#edit-commercial').click();
      await expect(page.locator('#website-heroButton')).toHaveValue('Discuss test project');
    });
    // Real optimizer and upload UI; data never leaves the synthetic storage host.
    const photo = await page.evaluate(() => {
      const canvas = document.createElement('canvas'); canvas.width = 1200; canvas.height = 700;
      const c = canvas.getContext('2d'); c.fillStyle = '#8b583d'; c.fillRect(0, 0, 1200, 700);
      c.fillStyle = '#c5a08a'; c.fillRect(500, 50, 500, 500);
      return canvas.toDataURL('image/png').split(',')[1];
    });
    await page.locator('#main-photos').getByRole('button', { name: 'Add Photo', exact: true }).click();
    await page.locator('#photo-upload').setInputFiles({ name: 'fixture.png', mimeType: 'image/png', buffer: Buffer.from(photo, 'base64') });
    await expect(page.locator('#main-photos img')).toHaveCount(1);
    await page.locator('#commercial-hero-alt').fill('Commercial test fixture building');
    await check(`${width}: optimized upload unlocks launch without shared-photo mutations`, async () => {
      expect(state.uploads.length).toBe(1);
      expect(state.uploads[0].type).toBe('image/webp');
      await expect(page.locator('#commercial-reference-photo')).toBeHidden();
      await page.locator('#show-commercial').check();
      await expect(page.locator('#show-commercial')).toBeChecked();
      await expect(page.locator('#commercial-live-status')).toHaveText('Hidden');
      await expect(page.locator('#commercial-pending-status')).toContainText('Publish');
      await publish(page);
      await expect(page.locator('#commercial-live-status')).toHaveText('Live');
      expect(state.content.hero).toBe(residential.hero);
      expect(state.content.services).toEqual(residential.services);
      expect(state.content.gallery).toEqual(residential.gallery);
      expect(state.content.commercial.hero).not.toBe(residential.hero);
    });
    const publicPage = await context.newPage();
    const publicState = await installOwnerMock(publicPage, { passwordChangeRequired: false });
    publicState.content = structuredClone(state.content);
    await publicPage.goto(base, { waitUntil: 'domcontentloaded' });
    await expect(publicPage.locator('#view-switch')).toBeVisible();
    await check(`${width}: pill switches both ways without reload, restores sections and supports keyboard`, async () => {
      await expect(publicPage.locator('[data-edit="heroTitle"]')).toHaveText('We Build');
      await publicPage.evaluate(() => { window.commercialNavigationSentinel = 'same-document'; });
      await publicPage.getByRole('radio', { name: 'Commercial', exact: true }).click();
      await expect(publicPage.locator('[data-edit="heroTitle"]')).toHaveText('Hardscape for');
      await expect(publicPage.locator('[data-edit="heroButton"]')).toHaveText('Discuss test project');
      await expect(publicPage.locator('#services')).toBeHidden();
      await expect(publicPage.locator('#gallery')).toBeHidden();
      await expect(publicPage.locator('#spotlight')).toBeHidden();
      await publicPage.getByRole('radio', { name: 'Commercial', exact: true }).press('ArrowLeft');
      await expect(publicPage.locator('[data-edit="heroTitle"]')).toHaveText('We Build');
      await expect(publicPage.locator('#services')).toBeVisible();
      expect(await publicPage.evaluate(() => window.commercialNavigationSentinel)).toBe('same-document');
      if (await publicPage.evaluate(() => document.documentElement.scrollWidth > innerWidth)) {
        console.log('Overflow elements', await publicPage.evaluate(() => [...document.querySelectorAll('body *')].filter(e => {
          const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1);
        }).slice(0, 16).map(e => ({ tag: e.tagName, id: e.id, class: e.className, text: e.textContent.slice(0, 40) }))));
        await publicPage.screenshot({ path: 'generated-artifacts/browser/commercial-overflow.png' });
      }
      expect(await publicPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const rect = await publicPage.getByRole('radio', { name: 'Commercial', exact: true }).boundingBox();
      expect(rect.height).toBeGreaterThanOrEqual(44);
      await publicPage.getByRole('radio', { name: 'Commercial', exact: true }).click();
    });
    await check(`${width}: Commercial inquiry carries selected property type and safe fallback`, async () => {
      let submitted;
      await publicPage.route('**/api/quote', async r => { submitted = r.request().postDataJSON(); await r.fulfill({ json: { success: true } }); });
      await publicPage.locator('[data-edit="heroButton"]').click();
      await expect(publicPage.locator('#quote-property-type')).toHaveValue('Commercial');
      await expect(publicPage.locator('#quote-service')).toHaveValue('Commercial project');
      await publicPage.locator('input[placeholder="Your Name"]').fill('Fixture Only');
      await publicPage.locator('input[placeholder="Phone Number"]').fill('555-0100');
      await publicPage.locator('input[placeholder="Email Address"]').fill('fixture@example.invalid');
      await publicPage.locator('#modal-quote-form textarea').fill('No real email should be sent.');
      await publicPage.locator('#modal-quote-form button').click();
      await expect(publicPage.locator('#success-message')).toBeVisible();
      expect(submitted.propertyType).toBe('Commercial');
      expect(submitted.service).toBe('Commercial project');
      await publicPage.reload();
      await expect(publicPage.locator('[data-edit="heroTitle"]')).toHaveText('We Build');
    });
    await check(`${width}: publishing off and on retains Commercial and original content`, async () => {
      const commercial = structuredClone(state.content.commercial);
      await page.locator('#show-commercial').uncheck(); await publish(page);
      expect(state.content.commercial).toEqual({ ...commercial, enabled: false });
      publicState.content = structuredClone(state.content);
      await publicPage.reload();
      await expect(publicPage.locator('#view-switch')).toBeHidden();
      await expect(publicPage.locator('[data-edit="heroTitle"]')).toHaveText('We Build');
      await page.locator('#show-commercial').check(); await publish(page);
      expect(state.content.commercial).toEqual(commercial);
      await page.locator('#show-commercial').uncheck(); await publish(page);
      expect(state.content.commercial.enabled).toBe(false);
      expect(errors).toEqual([]);
    });
    await check(`${width}: Commercial services, gallery and spotlight use separate upload tools`, async () => {
      await page.locator('#add-gallery').click();
      await page.locator('#photo-upload').setInputFiles({ name: 'fixture-gallery.png', mimeType: 'image/png', buffer: Buffer.from(photo, 'base64') });
      await expect(page.locator('#gallery-photos .photo-card')).toHaveCount(1);
      await page.locator('#gallery-photos .photo-preview').click();
      await page.locator('#use-featured').click();
      await expect(page.locator('#featured-photos img')).toHaveCount(1);
      await page.locator('#add-service').click();
      await page.locator('.service-name-input').fill('Commercial test paving');
      await page.locator('.service-description-input').fill('Synthetic commercial service, not a business claim.');
      await page.locator('.add-service-photos').click();
      await page.locator('#photo-upload').setInputFiles({ name: 'fixture-service.png', mimeType: 'image/png', buffer: Buffer.from(photo, 'base64') });
      await expect(page.locator('.service-photo-grid img')).toHaveCount(1);
      await page.locator('#website-spotlightTitle').fill('Commercial fixture spotlight');
      await expect(page.locator('[data-photo-visibility="services"]')).toContainText('Hidden on the website');
      await page.locator('#show-commercial').check();
      let confirmation;
      page.once('dialog', async dialog => { confirmation = dialog.message(); await dialog.accept(); });
      await page.locator('#save').click();
      await expect(page.locator('#save-status')).toContainText('Commercial Services is hidden');
      expect(confirmation).toContain('Commercial Project Gallery is hidden');
      publicState.content = structuredClone(state.content);
      await publicPage.reload();
      await publicPage.getByRole('radio', { name: 'Commercial', exact: true }).click();
      await expect(publicPage.locator('#services')).toBeHidden();
      for (const label of ['Services', 'Project Gallery', 'Project Spotlight']) {
        await page.getByRole('checkbox', { name: `Display ${label} on website`, exact: true }).check();
        await expect(page.getByRole('checkbox', { name: `Show ${label}`, exact: true })).toBeChecked();
      }
      await expect(page.locator('[data-photo-visibility="services"]')).toContainText('Selected to appear');
      await page.locator('#save-draft').click();
      await expect(page.locator('#save-status')).toContainText('Draft saved privately');
      expect(state.draft.content.commercial.services[0].title).toBe('Commercial test paving');
      expect(state.draft.content.commercial.gallery).toHaveLength(1);
      expect(state.draft.content.commercial.featured).toBe(state.draft.content.commercial.gallery[0].url);
      expect(state.draft.content.services).toEqual(residential.services);
      await page.locator('#edit-residential').click();
      await expect(page.locator('.service-admin-card')).toHaveCount(residential.services.length);
      await expect(page.locator('#website-heroTitle')).toHaveValue('We Build');
      await page.locator('#edit-commercial').click();
      await expect(page.locator('.service-admin-card')).toHaveCount(1);
      await expect(page.locator('#website-spotlightTitle')).toHaveValue('Commercial fixture spotlight');
      await page.locator('#show-commercial').check(); await publish(page);
      publicState.content = structuredClone(state.content); await publicPage.reload();
      await publicPage.getByRole('radio', { name: 'Commercial', exact: true }).click();
      await expect(publicPage.locator('#services-grid h4')).toContainText('Commercial test paving');
      await expect(publicPage.locator('#gallery-grid button')).toHaveCount(1);
      await expect(publicPage.locator('[data-edit="spotlightTitle"]')).toHaveText('Commercial fixture spotlight');
      await publicPage.getByRole('radio', { name: 'Residential', exact: true }).click();
      await expect(publicPage.locator('#services-grid article')).toHaveCount(residential.services.length);
      await expect(publicPage.locator('#gallery-grid button')).toHaveCount(residential.gallery.length);
      await page.locator('#show-commercial').uncheck(); await publish(page);
      expect(state.content.commercial.enabled).toBe(false);
      expect(errors).toEqual([]);
    });
    await page.locator('#edit-commercial').click();
    await page.locator('#view-editor-title').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `generated-artifacts/browser/commercial-admin-${width}.png` });
    await context.close();
  }
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const state = await installOwnerMock(page, { passwordChangeRequired: false, missingCommercialSetup: true });
  await login(page); await page.locator('#edit-commercial').click();
  await page.locator('#save-draft').click();
  await expect(page.locator('#save-status')).toContainText('commercial.sql');
  expect(state.draftSaves).toBe(0);
  console.log('PASS: missing Commercial SQL reports setup requirement and retains edits'); checks++;
  await context.close();
  // Dedicated design-reference screenshot; this is a private preview, never published.
  const preview = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const model = await installOwnerMock(preview, { passwordChangeRequired: false });
  const content = { ...model.content, website: defaultWebsite(), commercial: defaultCommercial() };
  await preview.goto(`${base}/?editor-preview=1`);
  await preview.waitForFunction(() => window.prepareQuoteModal);
  await preview.evaluate(content => window.postMessage({ type: 'greatview-editor-preview', content, previewMode: 'commercial' }, location.origin), content);
  await expect(preview.locator('#commercial-reference-label')).toBeVisible();
  await expect(preview.locator('#homepage-cover')).toHaveAttribute('src', /squarespace-cdn/);
  await preview.locator('#view-switch').scrollIntoViewIfNeeded();
  await preview.screenshot({ path: 'generated-artifacts/browser/commercial-reference-preview.png' });
  await preview.close();
  console.log(`${checks} Commercial browser checks passed. Synthetic content only; no real emails sent.`);
} finally { await browser.close(); }
