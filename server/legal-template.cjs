'use strict';

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
})[character]);

const palettes = Object.freeze({
  original: { paper: '#f7f3ed', surface: '#fffdfa', ink: '#292721', muted: '#716d65', line: '#e5ddd2', accent: '#925139', accentSoft: '#f2e5dc' },
  earth: { paper: '#f6f0e8', surface: '#fffaf4', ink: '#302720', muted: '#75685c', line: '#e5d8ca', accent: '#8c4936', accentSoft: '#f0e1d3' },
  olive: { paper: '#f4f2e9', surface: '#fffdf6', ink: '#303127', muted: '#6c6c5d', line: '#e1dfd1', accent: '#56613b', accentSoft: '#e9e8d8' }
});

const fontPairs = Object.freeze({
  original: { heading: '"Playfair Display", Georgia, serif', body: '"Plus Jakarta Sans", sans-serif', google: 'family=Playfair+Display:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700' },
  classic: { heading: 'Georgia, serif', body: 'Arial, sans-serif', google: 'family=Playfair+Display:wght@400;500;600' },
  simple: { heading: 'Arial, sans-serif', body: 'Arial, sans-serif', google: 'family=Plus+Jakarta+Sans:wght@400;500;600;700' }
});

function renderLegalPage({ page, pages, website }) {
  const safePage = page && typeof page === 'object' ? page : {};
  const brand = website?.brand && typeof website.brand === 'object' ? website.brand : {};
  const contact = website?.contact && typeof website.contact === 'object' ? website.contact : {};
  const brandName = typeof brand.name === 'string' && brand.name.trim() ? brand.name.trim() : 'Greatview Hardscape';
  const title = typeof safePage.title === 'string' ? safePage.title : '';
  const body = typeof safePage.body === 'string' ? safePage.body : '';
  const pageId = typeof safePage.id === 'string' && /^[a-z0-9-]+$/.test(safePage.id) ? safePage.id : '';
  const palette = palettes[brand.palette] || palettes.original;
  const fonts = fontPairs[brand.fonts] || fontPairs.original;
  const eligiblePages = Array.isArray(pages) ? pages.filter(item =>
    item && item.enabled === true &&
    typeof item.id === 'string' && /^[a-z0-9-]+$/.test(item.id) &&
    typeof item.title === 'string' && item.title.trim() &&
    typeof item.body === 'string' && item.body.trim()
  ) : [];
  const description = `Read the ${title} for ${brandName}.`;
  const legalLinks = eligiblePages.map(item =>
    `<a href="/legal/${escapeHtml(item.id)}">${escapeHtml(item.title)}</a>`
  ).join('\n        ');
  const style = `:root{--legal-paper:${palette.paper};--legal-surface:${palette.surface};--legal-ink:${palette.ink};--legal-muted:${palette.muted};--legal-line:${palette.line};--legal-accent:${palette.accent};--legal-accent-soft:${palette.accentSoft};--legal-heading:${fonts.heading};--legal-body:${fonts.body}}`;
  const contactLine = [contact.phone, contact.email].filter(value => typeof value === 'string' && value.trim()).map(escapeHtml).join(' · ');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="${escapeHtml(description)}">
  <meta name="referrer" content="strict-origin-when-cross-origin">
  <title>${escapeHtml(title)} | ${escapeHtml(brandName)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?${fonts.google}&display=swap">
  <link rel="stylesheet" href="/legal-pages.css">
  <style>${style}</style>
</head>
<body>
  <a class="legal-skip" href="#legal-content">Skip to main content</a>
  <div class="legal-shell">
    <header class="legal-topline">
      <a class="legal-brand" href="/">${escapeHtml(brandName)}</a>
      <a class="legal-back" href="/">Back to home</a>
    </header>
    <main id="legal-content" class="legal-document" tabindex="-1">
      <p class="legal-eyebrow">Website information</p>
      <h1>${escapeHtml(title)}</h1>
      <div class="legal-body">${escapeHtml(body)}</div>
    </main>
    <footer class="legal-footer">
      <span class="legal-footer-brand">${escapeHtml(brandName)}${contactLine ? ` · ${contactLine}` : ''}</span>
      <nav class="legal-footer-links" aria-label="Legal pages">
        ${legalLinks}
      </nav>
    </footer>
  </div>
</body>
</html>`;
}

module.exports = { renderLegalPage };
