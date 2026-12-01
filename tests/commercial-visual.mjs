// Focused visual acceptance with synthetic content, never a live account or publication.
import { chromium, expect } from '@playwright/test';
import { installOwnerMock } from './browser-mocks.mjs';
import { defaultCommercial, COMMERCIAL_REFERENCE } from '../shared/commercial.mjs';
import { defaultWebsite } from '../shared/website-editor.mjs';
const browser = await chromium.launch({ executablePath: process.argv[2] || '/repl/tools/bin/chromium', args: ['--no-sandbox'] });
const base = 'http://127.0.0.1:5000';
try {
  for (const width of [320, 390, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: width < 760 ? 900 : 1050 }, reducedMotion: width === 320 ? 'reduce' : 'no-preference' });
    const page = await context.newPage();
    const state = await installOwnerMock(page, { passwordChangeRequired: false });
    const content = { ...state.content, website: defaultWebsite(), commercial: defaultCommercial() };
    await page.goto(`${base}/?editor-preview=1`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.prepareQuoteModal);
    await page.evaluate(content => window.postMessage({ type: 'greatview-editor-preview', content, previewMode: 'commercial' }, location.origin), content);
    await expect(page.locator('#homepage-cover')).toHaveAttribute('src', COMMERCIAL_REFERENCE);
    await page.waitForFunction(() => document.querySelector('#homepage-cover').complete && document.querySelector('#homepage-cover').naturalWidth > 0);
    await page.evaluate(() => document.fonts.ready);
    await page.locator('#view-switch').scrollIntoViewIfNeeded();
    const credit = await page.locator('#commercial-reference-label').boundingBox();
    const phone = await page.locator('.hero-section a[href^="tel:"]').boundingBox();
    const pill = await page.locator('#view-switch').boundingBox();
    expect(credit.y).toBeGreaterThanOrEqual(phone.y + phone.height + 3);
    expect(pill.y).toBeGreaterThanOrEqual(credit.y + credit.height + 3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (width === 320) expect(await page.locator('#homepage-cover').evaluate(el => getComputedStyle(el).transitionDuration)).toBe('0s');
    await page.screenshot({ path: `generated-artifacts/browser/commercial-preview-${width}.png` });
    console.log(`PASS: ${width}px reference hero, readable credit, nonoverlapping controls and no overflow`);
    if (width === 390) {
      await page.goto(`${base}/admin`, { waitUntil: 'domcontentloaded' });
      await page.locator('#email').fill('owner@example.invalid');
      await page.locator('#password').fill('test-fixture-password');
      await page.locator('#sign-in').click();
      await expect(page.locator('#editor')).toBeVisible();
      await page.locator('#edit-commercial').click();
      await page.locator('#edit-commercial').hover();
      const colors = await page.locator('#edit-commercial').evaluate(el => ({ color: getComputedStyle(el).color, background: getComputedStyle(el).backgroundColor }));
      expect(colors.color).toBe('rgb(255, 250, 245)');
      expect(colors.background).toBe('rgb(139, 73, 46)');
      await page.screenshot({ path: 'generated-artifacts/browser/commercial-controls-phone.png' });
      console.log('PASS: selected admin view remains readable when hovered or tapped');
    }
    await context.close();
  }
} finally { await browser.close(); }
