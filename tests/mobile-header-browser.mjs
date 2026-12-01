// Synthetic browser fixtures only; no production writes, calls, or quote emails.
import { chromium, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { installOwnerMock } from './browser-mocks.mjs';
import { defaultCommercial } from '../shared/commercial.mjs';
import { defaultWebsite } from '../shared/website-editor.mjs';

const browser = await chromium.launch({
  executablePath: process.argv[2] || '/repl/tools/bin/chromium', args: ['--no-sandbox']
});
const axeSource = await readFile(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
let checks = 0;
try {
  for (const width of [320, 375, 430]) {
    const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(15000);
    const state = await installOwnerMock(page, { passwordChangeRequired: false });
    state.content.website = defaultWebsite();
    state.content.commercial = {
      ...defaultCommercial(), enabled: true, hero: state.content.hero,
      heroAlt: 'Synthetic Commercial test courtyard', featured: state.content.featured,
      services: structuredClone(state.content.services), gallery: structuredClone(state.content.gallery)
    };
    state.content.commercial.website.sections = defaultWebsite().sections;
    await page.route('**/ad-tracking.js', route => route.fulfill({ body: '' }));
    await page.route('**/api/quote', () => { throw Error('This test must not send quotes'); });
    await page.goto('http://127.0.0.1:5000/', { waitUntil: 'networkidle' });
    const header = page.locator('#main-header');
    const toggle = page.locator('#mobile-menu-toggle');
    const nav = page.locator('#primary-navigation');
    const quote = page.locator('#header-quote');
    for (const view of ['residential', 'commercial']) {
      await page.locator(`[data-view="${view}"]`).click();
      await page.evaluate(() => scrollTo(0, 0));
      const geometry = await header.evaluate(h => {
        const box = h.getBoundingClientRect();
        const targets = [...h.querySelectorAll('[data-home-link], #header-quote, #mobile-menu-toggle')]
          .map(e => { const b = e.getBoundingClientRect(); return { width: b.width, height: b.height, center: b.top + b.height / 2 }; });
        return {
          height: box.height, bottom: box.bottom, targets,
          heroTop: document.querySelector('.hero-section').getBoundingClientRect().top,
          logo: h.querySelector('img').getBoundingClientRect().height,
          overflow: document.documentElement.scrollWidth > innerWidth
        };
      });
      expect(geometry.height).toBeGreaterThanOrEqual(60);
      expect(geometry.height).toBeLessThanOrEqual(64);
      expect(geometry.logo).toBe(40);
      expect(geometry.overflow).toBe(false);
      expect(Math.abs(geometry.heroTop - geometry.bottom)).toBeLessThanOrEqual(1);
      expect(geometry.targets.every(t => t.height >= 44 && t.width >= 44)).toBe(true);
      expect(Math.max(...geometry.targets.map(t => t.center)) - Math.min(...geometry.targets.map(t => t.center))).toBeLessThan(1);
      await expect(nav).toBeHidden();
      await toggle.focus();
      await page.keyboard.press('Enter');
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await expect(nav.locator('a[href="#services"]')).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(toggle).toBeFocused();
      await expect(nav).toBeHidden();
      for (const section of ['services', 'gallery']) {
        await toggle.click();
        await nav.locator(`a[href="#${section}"]`).click();
        await expect(nav).toBeHidden();
        await expect(page.locator(`#${section}`)).toBeVisible();
        await expect.poll(() => page.evaluate(() => location.hash)).toBe(`#${section}`);
      }
      await toggle.click();
      const phone = nav.locator('a[href^="tel:"]');
      await expect(phone).toBeVisible();
      await page.evaluate(() => {
        document.getElementById('primary-navigation').addEventListener('click', event => {
          const link = event.target.closest('a[href^="tel:"]');
          if (link) { event.preventDefault(); window.testDialled = link.getAttribute('href'); }
        }, { capture: true, once: true });
      });
      await phone.click();
      expect(await page.evaluate(() => window.testDialled)).toMatch(/^tel:[+\d-]+$/);
      await expect(nav).toBeHidden();
      await toggle.click();
      await quote.click();
      await expect(nav).toBeHidden();
      await expect(page.locator('#quote-modal')).toBeVisible();
      await expect(page.locator('#quote-name')).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(quote).toBeFocused();
      await expect(page.locator('#quote-modal')).toBeHidden();
      await toggle.click();
      const size = await header.boundingBox();
      expect(size.height).toBe(64);
      const menuTargets = await nav.locator('a:visible').evaluateAll(links => links.map(e => e.getBoundingClientRect().height));
      expect(menuTargets.every(h => h >= 44)).toBe(true);
      await page.addScriptTag({ content: axeSource });
      const accessibility = await page.evaluate(() => axe.run(document.getElementById('main-header'), {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }
      }));
      expect(accessibility.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) }))).toEqual([]);
      await page.keyboard.press('Escape');
      console.log(`PASS ${width}px ${view}: single 64px row, 40px logo, 44px targets, hero alignment, menu/anchors/phone/quote and accessibility`);
      checks++;
    }
    await toggle.click();
    await page.locator('.hero-section h1').click();
    await expect(nav).toBeHidden();
    await page.setViewportSize({ width, height: 450 });
    await page.evaluate(() => scrollTo(0, 0));
    expect(await header.evaluate(h => Math.abs(h.getBoundingClientRect().bottom - document.querySelector('.hero-section').getBoundingClientRect().top))).toBeLessThanOrEqual(1);
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(toggle).toBeHidden();
    await expect(nav).toBeVisible();
    expect((await header.boundingBox()).height).toBe(61);
    await page.setViewportSize({ width, height: 844 });
    await expect(nav).toBeHidden();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await page.close();
  }
  console.log(`${checks} mobile/view combinations passed; short screens, outside dismissal and unchanged desktop also passed.`);
} finally {
  await browser.close();
}
