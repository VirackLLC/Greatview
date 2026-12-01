const { getPublicConfig } = require('../server/public-config.cjs');

async function loadPublishedWebsite() {
  const config = getPublicConfig();
  if (!config) {
    if (process.env.SUPABASE_URL || process.env.SUPABASE_ANON_KEY) throw new Error('Invalid site configuration');
    return undefined;
  }
  const response = await fetch(`${config.url}/rest/v1/site_content?id=eq.1&select=content`, {
    headers: { apikey: config.key, Authorization: `Bearer ${config.key}` },
    signal: AbortSignal.timeout(6000)
  });
  if (!response.ok) throw new Error('Published content unavailable');
  const rows = await response.json();
  if (!rows[0]?.content) throw new Error('Published content not initialized');
  return rows[0].content.website;
}

function createLegalHandler(loadWebsite = loadPublishedWebsite) {
  return async (req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' https:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
    const fail = (status, title, message) => {
      res.setHeader('X-Robots-Tag', 'noindex');
      return res.status(status).send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><link rel="stylesheet" href="/legal-pages.css"></head><body><main><h1>${title}</h1><p>${message}</p><a href="/">Back to the website</a></main></body></html>`);
    };
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.setHeader('Allow', 'GET, HEAD');
      return fail(405, 'Method not allowed', 'Please open this page using a website link.');
    }
    const slug = req.query?.page;
    if (typeof slug !== 'string' || !/^[a-z][a-z0-9-]{0,79}$/.test(slug)) return fail(404, 'Page not found', 'This page is not published.');
    try {
      const [{ normalizeWebsite, validateWebsite }, { visibleLegalPages }] = await Promise.all([
        import('../shared/website-editor.mjs'),
        import('../shared/legal-pages.mjs')
      ]);
      const raw = await loadWebsite();
      if (!raw) return fail(404, 'Page not found', 'This page is not published.');
      const website = normalizeWebsite(raw);
      if (validateWebsite(website)) throw new Error('Invalid published website');
      const pages = visibleLegalPages(website.legalPages);
      const page = pages.find(item => item.id === slug);
      if (!page) return fail(404, 'Page not found', 'This page is not published.');
      const { renderLegalPage } = require('../server/legal-template.cjs');
      return res.status(200).send(req.method === 'HEAD' ? '' : renderLegalPage({ page, pages, website }));
    } catch {
      return fail(503, 'Page temporarily unavailable', 'Please try again shortly. The page content could not be loaded.');
    }
  };
}

module.exports = createLegalHandler();
module.exports.createLegalHandler = createLegalHandler;
