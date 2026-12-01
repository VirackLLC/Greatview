export const MAX_LEGAL_PAGES = 8;
export const MAX_LEGAL_TITLE = 80;
export const MAX_LEGAL_BODY = 50000;
const PAGE_ID = /^[a-z][a-z0-9-]{0,79}$/;

export function defaultLegalPages() {
  return [
    { id: 'privacy-policy', title: 'Privacy Policy', body: '', enabled: false },
    { id: 'terms-of-service', title: 'Terms of Service', body: '', enabled: false }
  ];
}

export function normalizeLegalPages(value) {
  if (value === undefined) return defaultLegalPages();
  return Array.isArray(value) ? value.map(page => page && typeof page === 'object' ? { ...page } : page) : value;
}

export function validateLegalPages(pages) {
  if (!Array.isArray(pages) || pages.length > MAX_LEGAL_PAGES) return `You can add up to ${MAX_LEGAL_PAGES} legal pages.`;
  const ids = new Set();
  for (const page of pages) {
    if (!page || typeof page.id !== 'string' || !PAGE_ID.test(page.id) || ids.has(page.id)) return 'Please check the legal pages or reload the editor.';
    ids.add(page.id);
    if (typeof page.title !== 'string' || !page.title.trim() || [...page.title].length > MAX_LEGAL_TITLE) return `Enter a legal page title up to ${MAX_LEGAL_TITLE} characters.`;
    if (typeof page.body !== 'string' || [...page.body].length > MAX_LEGAL_BODY) return `Legal page text can contain up to ${MAX_LEGAL_BODY.toLocaleString('en-US')} characters.`;
    if (typeof page.enabled !== 'boolean') return 'Please check which legal pages should appear on the website.';
    if (page.enabled && !page.body.trim()) return `Add content to ${page.title} before showing it on the website.`;
  }
  return '';
}

export function visibleLegalPages(pages) {
  if (validateLegalPages(pages)) return [];
  return pages.filter(page => page.enabled && page.body.trim());
}

export function legalPageHref(page) {
  if (!PAGE_ID.test(page?.id || '')) throw new Error('Invalid legal page');
  return `/legal/${page.id}`;
}

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
}
