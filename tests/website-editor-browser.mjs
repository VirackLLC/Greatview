// Synthetic Supabase only: no production writes, secrets, email or login identities.
import { chromium, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { installOwnerMock } from './browser-mocks.mjs';

const browser = await chromium.launch({ headless: true, executablePath: process.argv[2] || '/repl/tools/bin/chromium', args: ['--no-sandbox'] });
const base = process.argv[3] || 'http://127.0.0.1:5000';
await mkdir('generated-artifacts/browser', { recursive: true });
let checks = 0;
const check = async (label, run) => { await run(); checks++; console.log(`PASS: ${label}`); };
async function login(page) {
  await page.goto(`${base}/admin`);
  await page.locator('#email').fill('owner@example.invalid');
  await page.locator('#password').fill('test-only-password');
  await page.locator('#sign-in').click();
  await expect(page.locator('#editor')).toBeVisible();
}
try {
  for (const [name, width] of [['phone-320', 320], ['phone-375', 375], ['phone-390', 390], ['phone-430', 430], ['desktop', 1440]]) {
    const context = await browser.newContext({
      viewport: { width, height: width < 760 ? 844 : 1000 },
      isMobile: width < 760, hasTouch: width < 760
    });
    const page = await context.newPage();
    const state = await installOwnerMock(page, { passwordChangeRequired: false, legacyServices: true });
    const errors = [];
    let quoteCalls = 0;
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => { if (new URL(request.url()).pathname === '/api/quote') quoteCalls++; });
    await login(page);
    if (width < 760) await check(`${name}: readable fields, thumb-sized controls and no page overflow`, async () => {
      await expect(page.locator('#preview-mobile')).toHaveAttribute('aria-pressed', 'true');
      const measurements = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth > innerWidth,
        smallFields: [...document.querySelectorAll('#editor input:not([type="checkbox"]):not([type="file"]),#editor textarea,#editor select')]
          .filter(element => element.getClientRects().length && parseFloat(getComputedStyle(element).fontSize) < 16).map(element => element.id),
        controls: ['choose-brand-logo', 'remove-brand-logo', 'preview-mobile', 'preview-desktop', 'save-draft', 'save', 'discard'].map(id => {
          const rect = document.getElementById(id).getBoundingClientRect();
          return { id, height: rect.height, width: rect.width, left: rect.left, right: rect.right };
        })
      }));
      expect(measurements.overflow).toBe(false);
      expect(measurements.smallFields).toEqual([]);
      for (const control of measurements.controls) {
        expect(control.height, control.id).toBeGreaterThanOrEqual(44);
        expect(control.width, control.id).toBeGreaterThanOrEqual(44);
        expect(control.left, control.id).toBeGreaterThanOrEqual(0);
        expect(control.right, control.id).toBeLessThanOrEqual(width);
      }
      await page.locator('#website-editor-title').scrollIntoViewIfNeeded();
      await page.screenshot({ path: `generated-artifacts/browser/phone-editor-${width}.png` });
    });
    await page.locator('#website-preview').scrollIntoViewIfNeeded();
    const frame = page.frameLocator('#website-preview');
    await expect(frame.locator('[data-edit="heroTitle"]')).toBeAttached();
    await page.locator('#website-heroTitle').fill('<b>Our work</b>');
    await page.locator('#brand-palette').selectOption('olive');
    await page.locator('#brand-fonts').selectOption('classic');
    await page.locator('#brand-phone').fill('480-555-0199');
    await check(`${name}: preview uses entered text, brand and contact without publishing`, async () => {
      await expect(frame.locator('[data-edit="heroTitle"]')).toHaveText('<b>Our work</b>');
      await expect(frame.locator('[data-edit="heroTitle"] b')).toHaveCount(0);
      await expect(frame.locator('a[href="tel:4805550199"]').first()).toBeAttached();
      expect(state.content.website).toBeUndefined();
    });
    await page.locator('#preview-mobile').click();
    await expect(page.locator('#preview-mobile')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('#preview-desktop').click();
    await expect(page.locator('#preview-desktop')).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('checkbox', { name: 'Show Project Gallery' }).uncheck();
    await page.getByRole('button', { name: 'Move up Services', exact: true }).click();
    await check(`${name}: preview hides eligible sections and reorders safely`, async () => {
      await expect(frame.locator('#gallery')).toBeHidden();
      await expect.poll(() => frame.locator('#main-content > section[id]').evaluateAll(nodes => nodes.map(node => node.id).filter(id => ['spotlight','services','gallery'].includes(id)))).toEqual(['services','spotlight','gallery']);
    });
    const png = await page.evaluate(async () => {
      const canvas = document.createElement('canvas'); canvas.width = 300; canvas.height = 300;
      const ctx = canvas.getContext('2d'); ctx.fillStyle = '#af764e'; ctx.fillRect(0,0,300,300);
      return canvas.toDataURL('image/png').split(',')[1];
    });
    await page.locator('#brand-logo-upload').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
    await expect(page.locator('#brand-logo-status')).toContainText('Logo ready');
    await check(`${name}: logo uses secure optimized upload flow`, async () => {
      expect(state.uploads.length).toBe(1);
      await expect(frame.locator('[data-brand-logo]').first()).toHaveAttribute('src', /site-photos\/.*\.webp$/);
    });
    page.once('dialog', dialog => dialog.accept());
    await page.locator('#remove-brand-logo').click();
    await expect(frame.locator('[data-brand-logo]').first()).toBeHidden();
    await page.locator('#save-draft').click();
    await expect(page.locator('#save-status')).toContainText('Draft saved privately');
    await check(`${name}: saved draft remains separate from public content`, async () => {
      expect(state.draftSaves).toBe(1); expect(state.saves).toBe(0);
      expect(state.draft.content.website.text.heroTitle).toBe('<b>Our work</b>');
    });
    await page.reload();
    await expect(page.locator('#editor')).toBeVisible();
    await expect(page.locator('#website-heroTitle')).toHaveValue('<b>Our work</b>');
    page.once('dialog', dialog => dialog.dismiss());
    await page.locator('#save').click();
    expect(state.saves).toBe(0);
    page.once('dialog', dialog => dialog.accept());
    await page.locator('#save').click();
    await expect(page.locator('#save-status')).toContainText('Published.');
    await check(`${name}: publishing confirms and clears only its matching draft`, async () => {
      expect(state.saves).toBe(1); expect(state.draft.content).toBeNull();
      expect(state.content.website.brand.logo).toBeNull();
    });
    await page.locator('#website-heroTitle').fill('Later unpublished work');
    await page.locator('#save-draft').click();
    await expect(page.locator('#save-status')).toContainText('Draft saved privately');
    page.once('dialog', dialog => dialog.accept());
    await page.locator('#discard').click();
    await expect(page.locator('#website-heroTitle')).toHaveValue('<b>Our work</b>');
    await check(`${name}: discard restores published content without republishing`, async () => {
      expect(state.saves).toBe(1); expect(state.draft.content).toBeNull();
    });
    await page.locator('#website-heroTitle').fill('');
    await page.locator('#save-draft').click();
    await expect(page.locator('#save-status')).toContainText('enter headline');
    await page.locator('#website-heroTitle').fill('Keep this local change');
    state.draft.version++;
    await page.locator('#save-draft').click();
    await check(`${name}: conflicts preserve local edits`, async () => {
      await expect(page.locator('#save-status')).toContainText('newer version');
      await expect(page.locator('#website-heroTitle')).toHaveValue('Keep this local change');
    });
    await page.screenshot({ path: `generated-artifacts/browser/website-editor-${name}.png`, fullPage: true });
    page.once('dialog', dialog => dialog.accept()); // browser beforeunload after deliberate unsaved conflict
    await page.goto(base);
    await check(`${name}: public page renders published settings and safe section visibility`, async () => {
      await expect(page.locator('[data-edit="heroTitle"]')).toHaveText('<b>Our work</b>');
      await expect(page.locator('#gallery')).toBeHidden();
      await expect(page.locator('[data-brand-logo]').first()).toBeHidden();
      await expect(page.locator('a[href="tel:4805550199"]').first()).toBeAttached();
      expect(quoteCalls).toBe(0);
      expect(errors).toEqual([]);
    });
    await context.close();
  }
  const context = await browser.newContext();
  const page = await context.newPage();
  await installOwnerMock(page, { passwordChangeRequired: false, missingDraftSetup: true });
  await page.goto(`${base}/admin`);
  await page.locator('#email').fill('owner@example.invalid');
  await page.locator('#password').fill('test-only-password');
  await page.locator('#sign-in').click();
  await check('missing draft migration fails closed with specific guidance', async () => {
    await expect(page.locator('#login-status')).toContainText('not been installed');
    await expect(page.locator('#editor')).toBeHidden();
  });
  await context.close();
  console.log(`${checks} website editor browser checks passed. Synthetic Supabase only; no emails sent.`);
} finally { await browser.close(); }
