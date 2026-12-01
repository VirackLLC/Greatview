// Synthetic Supabase and server responses only. Never sends emails or production writes.
import { chromium, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { installOwnerMock } from './browser-mocks.mjs';
const require = createRequire(import.meta.url);
const { createLegalHandler } = require('../api/legal.js');
const base = 'http://127.0.0.1:5000';
const browser = await chromium.launch({ headless: true, executablePath: process.argv[2] || '/repl/tools/bin/chromium', args: ['--no-sandbox'] });
await mkdir('generated-artifacts/browser', { recursive: true });
let checks = 0;
async function check(label, run) { await run(); checks++; console.log(`PASS: ${label}`); }
async function login(page) {
  await page.goto(`${base}/admin`);
  await page.locator('#email').fill('owner@example.invalid');
  await page.locator('#password').fill('test-fixture-password');
  await page.locator('#sign-in').click();
  await expect(page.locator('#editor')).toBeVisible();
}
const bodyText = 'Test fixture only — not a real policy.\n\n<script>window.badPolicy=true</script>\n\nA second paragraph.';
try {
  for (const width of [320, 390, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, isMobile: width < 760, hasTouch: width < 760 });
    const page = await context.newPage();
    const state = await installOwnerMock(page, { passwordChangeRequired: false });
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    const handler = createLegalHandler(async () => state.content.website);
    await page.route('**/legal/*', async route => {
      const result = { code: 200, headers: {},
        setHeader(key, value) { this.headers[key] = value; },
        status(code) { this.code = code; return this; },
        send(body) { this.body = body; }
      };
      await handler({ method: 'GET', query: { page: new URL(route.request().url()).pathname.split('/').pop() } }, result);
      await route.fulfill({ status: result.code, headers: result.headers, body: result.body });
    });
    await login(page);
    const cards = page.locator('.legal-page-card');
    await check(`${width}px: defaults are hidden and legal editor fits`, async () => {
      await expect(cards).toHaveCount(2);
      await expect(page.locator('.legal-page-summary-state').first()).toHaveText('Hidden');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    });
    await cards.first().locator('summary').first().click();
    await page.locator('#legal-body-0').fill(bodyText);
    await page.locator('#legal-title-0').fill('Privacy notice');
    await cards.first().locator('input[type=checkbox]').check();
    await page.locator('#website-preview').scrollIntoViewIfNeeded();
    const frame = page.frameLocator('#website-preview');
    await check(`${width}px: safe footer preview does not publish`, async () => {
      await expect(frame.locator('#legal-footer-links a')).toHaveText('Privacy notice');
      await frame.locator('#legal-footer-links a').click();
      await expect(frame.locator('#legal-page-preview')).toBeVisible();
      await expect(frame.locator('#legal-preview-body')).toHaveText(bodyText);
      await expect(frame.locator('#legal-preview-body script')).toHaveCount(0);
      await frame.getByRole('button', { name: 'Close legal page preview' }).click();
      expect(state.content.website).toBeUndefined();
    });
    await page.locator('#save-draft').click();
    await expect(page.locator('#save-status')).toContainText('Draft saved privately');
    expect(state.saves).toBe(0);
    await page.reload();
    await expect(page.locator('#editor')).toBeVisible();
    await cards.first().locator('summary').first().click();
    await expect(page.locator('#legal-body-0')).toHaveValue(bodyText);
    await check(`${width}px: private legal draft persists and public route stays hidden`, async () => {
      const publicPage = await context.newPage();
      // Route fixture is deliberately page-scoped; request handler result directly here.
      const result = { code: 200, setHeader() {}, status(code) { this.code = code; return this; }, send() {} };
      await handler({ method: 'GET', query: { page: 'privacy-policy' } }, result);
      expect(result.code).toBe(404);
      await publicPage.close();
    });
    page.once('dialog', d => d.dismiss());
    await page.locator('#save').click();
    expect(state.saves).toBe(0);
    page.once('dialog', d => d.accept());
    await page.locator('#save').click();
    await expect(page.locator('#save-status')).toContainText('Published.');
    await check(`${width}px: confirmed publication updates footer and standalone page`, async () => {
      await page.goto(base);
      await expect(page.locator('#legal-footer-links a')).toHaveAttribute('href', '/legal/privacy-policy');
      await page.locator('#legal-footer-links a').click();
      await expect(page.locator('h1')).toHaveText('Privacy notice');
      await expect(page.locator('.legal-body')).toHaveText(bodyText);
      expect(await page.evaluate(() => window.badPolicy)).toBeUndefined();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: `generated-artifacts/browser/legal-public-${width}.png`, fullPage: true });
    });
    await page.goto(`${base}/admin`);
    await expect(page.locator('#editor')).toBeVisible();
    await cards.first().locator('summary').first().click();
    await page.locator('#legal-body-0').fill('Unpublished text to discard.');
    await page.locator('#save-draft').click();
    await expect(page.locator('#save-status')).toContainText('Draft saved privately');
    page.once('dialog', d => d.accept());
    await page.locator('#discard').click();
    await expect(page.locator('#save-status')).toContainText('discarded');
    await cards.first().locator('summary').first().click();
    await check(`${width}px: discard restores the published legal text`, async () => {
      await expect(page.locator('#legal-body-0')).toHaveValue(bodyText);
      expect(state.content.website.legalPages[0].body).toBe(bodyText);
    });
    await page.locator('#legal-body-0').fill('');
    await page.locator('#save-draft').click();
    await expect(page.locator('#save-status')).toContainText('Add content to');
    await page.locator('#legal-body-0').fill(bodyText);
    await page.getByRole('button', { name: 'Add a legal page', exact: true }).click();
    await expect(page.locator('#legal-title-2')).toBeFocused();
    await page.locator('#legal-title-2').fill('Test disclaimer');
    await page.locator('#legal-body-2').fill('Test disclaimer text.');
    await cards.nth(2).locator('input[type=checkbox]').check();
    await page.getByRole('button', { name: 'Move page up: page 3', exact: true }).click();
    await check(`${width}px: add and reorder work without changing existing page identity`, async () => {
      await expect(cards.nth(1).locator('.legal-page-summary-title')).toHaveText('Test disclaimer');
      await expect(cards.first().locator('.legal-page-summary-title')).toHaveText('Privacy notice');
    });
    await cards.nth(1).locator('summary').first().click();
    page.once('dialog', d => d.dismiss());
    await cards.nth(1).getByRole('button', { name: 'Delete page', exact: true }).click();
    await expect(cards).toHaveCount(3);
    page.once('dialog', d => d.accept());
    await cards.nth(1).getByRole('button', { name: 'Delete page', exact: true }).click();
    await expect(cards).toHaveCount(2);
    await cards.first().locator('summary').first().click();
    await cards.first().locator('input[type=checkbox]').uncheck();
    await page.locator('#legal-pages-title').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `generated-artifacts/browser/legal-admin-${width}.png` });
    page.once('dialog', d => d.accept());
    await page.locator('#save').click();
    await expect(page.locator('#save-status')).toContainText('Published.');
    await page.goto(`${base}/legal/privacy-policy`);
    await check(`${width}px: hiding a legal page removes public access`, async () => {
      await expect(page.locator('h1')).toHaveText('Page not found');
      expect(errors).toEqual([]);
    });
    await context.close();
  }
  const page = await browser.newPage();
  const state = await installOwnerMock(page, { passwordChangeRequired: false, missingLegalSetup: true });
  await login(page);
  await page.locator('.legal-page-card summary').first().click();
  await page.locator('#legal-body-0').fill('Unsaved test content');
  await page.locator('#save-draft').click();
  await check('missing legal migration reports setup guidance and retains typed text', async () => {
    await expect(page.locator('#save-status')).toContainText('one-time database update');
    await expect(page.locator('#legal-body-0')).toHaveValue('Unsaved test content');
    expect(state.draftSaves).toBe(0);
  });
  await page.close({ runBeforeUnload: false });
  console.log(`${checks} legal page browser checks passed. Synthetic data only.`);
} finally { await browser.close(); }
