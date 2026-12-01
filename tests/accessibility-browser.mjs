// Local, mocked acceptance checks. No production writes, emails, or ad conversions.
import { chromium, expect } from '@playwright/test';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { installOwnerMock } from './browser-mocks.mjs';
import { defaultWebsite } from '../shared/website-editor.mjs';
import { defaultCommercial } from '../shared/commercial.mjs';
const { renderLegalPage } = createRequire(import.meta.url)('../server/legal-template.cjs');
const browser = await chromium.launch({
  executablePath: process.argv[2] || '/repl/tools/bin/chromium', args: ['--no-sandbox']
});
const base = 'http://127.0.0.1:5000';
const axeSource = await readFile(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const reports = [];
let checks = 0;
await mkdir('generated-artifacts/accessibility', { recursive: true });
async function audit(page, name) {
  await page.addScriptTag({ content: axeSource });
  const result = await page.evaluate(() => axe.run(document, {
    iframes: false,
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }
  }));
  reports.push({ name, violations: result.violations, incomplete: result.incomplete.map(r => ({ id: r.id, targets: r.nodes.map(n => n.target) })) });
  console.log(`${result.violations.length ? 'FAIL' : 'PASS'}: ${name} — ${result.violations.length} automated violations`);
  if (result.violations.length) console.log(JSON.stringify(result.violations.map(v => ({ id:v.id, nodes:v.nodes.map(n => ({target:n.target, reason:n.failureSummary})) })), null, 2));
  checks++;
}
async function noOverflow(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
}
try {
  for (const width of [320, 390, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const state = await installOwnerMock(page, { passwordChangeRequired: false });
    state.content.website = defaultWebsite();
    state.content.commercial = { ...defaultCommercial(), enabled: true, hero: state.content.hero, heroAlt: 'Commercial courtyard hardscape' };
    await page.route('**/ad-tracking.js', r => r.fulfill({ body: '' }));
    let emailCalls = 0;
    await page.route('**/api/quote', route => { emailCalls++; return route.fulfill({ status: 503, json: { error: 'Test: request not sent. Please try again.' } }); });
    await page.goto(base, { waitUntil: 'networkidle' });
    await expect(page.locator('#services-grid article')).toHaveCount(5);
    await noOverflow(page);
    await page.keyboard.press('Tab');
    await expect(page.locator('.skip-link')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#main-content')).toBeFocused();
    for (const palette of ['original', 'earth', 'olive']) {
      if (width !== 390 && palette !== 'original') continue;
      state.content.website.brand.palette = palette;
      await page.reload({ waitUntil: 'networkidle' });
      await audit(page, `${width}px Residential, ${palette}`);
    }
    if (width <= 900) await page.locator('#mobile-menu-toggle').click();
    await expect(page.locator('header nav')).toBeVisible();
    const navTargets = await page.locator('header nav a:visible').evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().height));
    expect(navTargets.every(height => height >= 44)).toBe(true);
    if (width <= 900) await page.keyboard.press('Escape');
    await page.locator('[data-view="commercial"]').click();
    await audit(page, `${width}px Commercial`);
    await page.locator('[data-view="residential"]').click();
    const trigger = page.locator('#main-header > div > button');
    await trigger.click();
    await expect(page.locator('#quote-name')).toBeFocused();
    for (let n = 0; n < 14; n++) {
      await page.keyboard.press(n % 2 ? 'Shift+Tab' : 'Tab');
      expect(await page.evaluate(() => document.querySelector('#quote-modal').contains(document.activeElement))).toBe(true);
    }
    await audit(page, `${width}px quote dialog`);
    await page.locator('#quote-name').fill('Accessibility test');
    await page.locator('#quote-phone').fill('480-555-0199');
    await page.locator('#quote-email').fill('test@example.invalid');
    await page.locator('#modal-quote-form button[type=submit]').click();
    await expect(page.locator('#quote-status')).toContainText('Test: request not sent');
    await expect(page.locator('#quote-status')).toHaveAttribute('role', 'alert');
    await page.keyboard.press('Escape');
    await expect(page.locator('#quote-modal')).not.toBeVisible();
    await expect(trigger).toBeFocused();
    expect(emailCalls).toBe(1);
    if (width === 390) await page.screenshot({ path: 'generated-artifacts/accessibility/home-phone.png' });
    if (width === 1440) await page.screenshot({ path: 'generated-artifacts/accessibility/home-desktop.png' });
    await page.locator('#gallery-grid > button').first().click();
    await audit(page, `${width}px photo viewer`);
    await page.keyboard.press('Escape');
    await expect(page.locator('#gallery-grid > button').first()).toBeFocused();
    await page.goto(`${base}/admin`, { waitUntil: 'networkidle' });
    await audit(page, `${width}px owner login`);
    await page.locator('#email').fill('owner@example.invalid');
    await page.locator('#password').fill('test-only-password');
    await page.locator('#sign-in').click();
    await expect(page.locator('#editor')).toBeVisible();
    await noOverflow(page);
    await audit(page, `${width}px owner editor`);
    await page.locator('.service-summary-button').first().click();
    await audit(page, `${width}px service editing`);
    await page.locator('#edit-commercial').click();
    await audit(page, `${width}px Commercial editor`);
    if (width === 390) {
      await page.locator('#view-editor-title').scrollIntoViewIfNeeded();
      await page.screenshot({ path: 'generated-artifacts/accessibility/admin-phone.png' });
    }
    await page.locator('#change-password').click();
    await audit(page, `${width}px password change`);
    await page.locator('#cancel-password-change').click();
    const legal = { id: 'privacy-policy', title: 'Privacy Policy', enabled: true, body: 'Accessibility test content.\\nContact us if you need help accessing information.' };
    for (const palette of ['original', 'earth', 'olive']) {
      if (width !== 390 && palette !== 'original') continue;
      const website = defaultWebsite(); website.brand.palette = palette;
      await page.route('**/legal/privacy-policy', route => route.fulfill({ contentType: 'text/html', body: renderLegalPage({ page: legal, pages: [legal], website }) }));
      await page.goto(`${base}/legal/privacy-policy`, { waitUntil: 'networkidle' });
      await noOverflow(page);
      await audit(page, `${width}px legal page, ${palette}`);
      await page.unroute('**/legal/privacy-policy');
    }
    await context.close();
  }
  const violations = reports.reduce((sum, r) => sum + r.violations.length, 0);
  expect(violations, 'Automated accessibility violations; see generated-artifacts/accessibility/report.json').toBe(0);
  console.log(`Passed ${checks} automated state audits plus keyboard, dialog, reflow, touch target, and safe quote-error checks.`);
} finally {
  await writeFile('generated-artifacts/accessibility/report.json', JSON.stringify(reports, null, 2));
  await browser.close();
}
