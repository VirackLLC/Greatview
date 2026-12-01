import { chromium, expect } from '@playwright/test';
import { installOwnerMock } from './browser-mocks.mjs';
const browser = await chromium.launch({ executablePath: process.argv[2] || '/repl/tools/bin/chromium', args: ['--no-sandbox'] });
const base = 'http://127.0.0.1:5000';
try {
  for (const viewport of [{ width: 320, height: 900 }, { width: 640, height: 450 }, { width: 1440, height: 900 }]) {
    const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
    const page = await context.newPage();
    await installOwnerMock(page, { passwordChangeRequired: false });
    await page.route('**/ad-tracking.js', route => route.fulfill({ body: '' }));
    await page.goto(base, { waitUntil: 'networkidle' });
    await page.addStyleTag({ content: '* { line-height:1.5 !important; letter-spacing:.12em !important; word-spacing:.16em !important; } p { margin-bottom:2em !important; }' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    const hero = await page.locator('.hero-section').boundingBox();
    const actions = await page.locator('.hero-section button[onclick="openModal()"]').boundingBox();
    expect(actions.y + actions.height).toBeLessThan(hero.y + hero.height);
    await page.addStyleTag({ content: 'html { font-size:200% !important; }' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    console.log(`PASS: ${viewport.width}x${viewport.height} public text spacing and 200% text resize without page overflow`);
    await page.goto(`${base}/admin`, { waitUntil: 'networkidle' });
    await page.locator('#email').fill('owner@example.invalid');
    await page.locator('#password').fill('test-only-password');
    await page.locator('#sign-in').click();
    await expect(page.locator('#editor')).toBeVisible();
    await page.addStyleTag({ content: '* { line-height:1.5 !important; letter-spacing:.12em !important; word-spacing:.16em !important; } p { margin-bottom:2em !important; }' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    console.log(`PASS: ${viewport.width}x${viewport.height} owner editor reflow with text-spacing overrides`);
    await page.emulateMedia({ forcedColors: 'active' });
    await page.keyboard.press('Tab');
    await page.locator('#change-password').focus();
    const outline = await page.locator('#change-password').evaluate(el => ({ width: getComputedStyle(el).outlineWidth, style: getComputedStyle(el).outlineStyle }));
    expect(outline.style).toBe('solid'); expect(parseFloat(outline.width)).toBeGreaterThanOrEqual(3);
    console.log(`PASS: ${viewport.width}px forced-colors keyboard outline`);
    await context.close();
  }
} finally { await browser.close(); }
