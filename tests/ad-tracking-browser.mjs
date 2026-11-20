// Serve the build at simulated hostnames. Never send requests to production or ad providers.
import { chromium, expect } from '@playwright/test';
import { extname } from 'node:path';

const browser = await chromium.launch({
    headless: true,
    ...(process.argv[2] ? { executablePath: process.argv[2] } : {}),
    args: ['--no-sandbox']
});
const hosts = new Set(['www.greatviewhardscape.com', 'greatviewhardscape.com', 'preview.example.invalid']);
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const context = await browser.newContext();
const page = await context.newPage();
const adRequests = [];
let quoteCalls = 0;
let quote = { status: 503, json: { error: 'Test quote failed' } };
await context.route('**/*', async route => {
    const { hostname, pathname } = new URL(route.request().url());
    if (hostname === 'www.googletagmanager.com' || hostname === 'connect.facebook.net') {
        adRequests.push(route.request().url());
        return route.fulfill({ contentType: 'text/javascript', body: '' });
    }
    if (hostname === 'unpkg.com') return route.fulfill({ contentType: 'text/javascript', body: 'window.lucide = {createIcons() {}};' });
    if (hostname === 'cdnjs.cloudflare.com') return route.fulfill({
        contentType: 'text/javascript',
        body: 'window.ScrollTrigger = {}; window.gsap = {registerPlugin(){},to(){},fromTo(){},utils:{toArray(){return []}}};'
    });
    if (!hosts.has(hostname)) return route.abort();
    if (pathname === '/api/quote') { quoteCalls++; return route.fulfill(quote); }
    if (pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: {} });
    const file = pathname === '/' ? '/index.html' : pathname === '/admin' ? '/admin/index.html' : pathname;
    if (!mime[extname(file)] || file.includes('..')) return route.abort();
    return route.fulfill({ path: `dist${file}`, contentType: mime[extname(file)] });
});

const events = () => page.evaluate(() => ({
    google: (window.dataLayer || []).map(args => Array.from(args)).filter(([type]) => type === 'event'),
    meta: (window.fbq?.queue || []).map(args => Array.from(args)).filter(([type]) => type === 'trackSingle')
}));
const adsId = 'AW-17629817661';
const pixelId = '26199418993083590';
const base = 'https://www.greatviewhardscape.com';
try {
    await page.goto(base);
    expect(adRequests.sort()).toEqual([
        'https://connect.facebook.net/en_US/fbevents.js',
        `https://www.googletagmanager.com/gtag/js?id=${adsId}`
    ]);
    expect(await events()).toEqual({ google: [], meta: [['trackSingle', pixelId, 'PageView']] });
    await expect(page.locator('#services-grid > .service-public-card').first()).toBeAttached();
    await page.evaluate(() => {
        window.openModal();
        const form = document.getElementById('modal-quote-form');
        for (const [type, value] of [['text', 'Fixture'], ['tel', '4805550100'], ['email', 'test@example.invalid']]) {
            form.querySelector(`input[type="${type}"]`).value = value;
        }
    });
    const submit = () => page.evaluate(() => document.getElementById('modal-quote-form').requestSubmit());
    page.on('dialog', dialog => dialog.accept());
    await submit();
    await expect.poll(() => quoteCalls).toBe(1);
    await expect(page.locator('#modal-quote-form button')).toBeEnabled();
    expect((await events()).google).toHaveLength(0);
    quote = { status: 200, json: { success: true } };
    await page.evaluate(() => {
        const form = document.getElementById('modal-quote-form');
        form.requestSubmit();
        form.requestSubmit();
    });
    await expect(page.locator('#success-message')).not.toHaveClass(/\bhidden\b/);
    expect(quoteCalls).toBe(2);
    expect(await events()).toEqual({
        google: [['event', 'conversion', { send_to: `${adsId}/Czm7COLHr7wdEL3WxtZB` }]],
        meta: [['trackSingle', pixelId, 'PageView'], ['trackSingle', pixelId, 'Lead']]
    });
    await page.evaluate(() => {
        const phone = document.querySelector('a[href^="tel:"]');
        phone.addEventListener('click', event => event.preventDefault(), { once: true });
        phone.click();
    });
    const afterPhone = await events();
    expect(afterPhone.google.at(-1)).toEqual(['event', 'conversion', { send_to: `${adsId}/gLQICOXHr7wdEL3WxtZB` }]);
    expect(afterPhone.meta.at(-1)).toEqual(['trackSingle', pixelId, 'Contact']);
    console.log('PASS: one pageview, no failed lead, one confirmed lead, and separate phone click');

    for (const url of [`${base}/?editor-preview=1`, `${base}/admin`, 'https://preview.example.invalid/']) {
        adRequests.length = 0;
        await page.goto(url);
        expect(adRequests).toEqual([]);
        expect(await events()).toEqual({ google: [], meta: [] });
    }
    await page.addInitScript(() => Object.defineProperty(navigator, 'globalPrivacyControl', { value: true }));
    await page.goto(base);
    expect(adRequests).toEqual([]);
    expect(await events()).toEqual({ google: [], meta: [] });
    console.log('PASS: no tags in admin, editor preview, development, or with Global Privacy Control');
} finally {
    await browser.close();
}
