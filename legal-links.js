import { visibleLegalPages, legalPageHref, normalizeLegalPages } from './shared/legal-pages.mjs';

export function renderLegalLinks(website) {
  const root = document.getElementById('legal-footer-links');
  if (!root) return;
  const pages = visibleLegalPages(normalizeLegalPages(website?.legalPages));
  root.replaceChildren();
  root.hidden = pages.length === 0;
  const preview = new URLSearchParams(location.search).get('editor-preview') === '1';
  for (const page of pages) {
    const link = document.createElement('a');
    link.href = legalPageHref(page);
    link.textContent = page.title;
    if (preview) link.addEventListener('click', event => {
      event.preventDefault();
      const dialog = document.getElementById('legal-page-preview');
      document.getElementById('legal-preview-title').textContent = page.title;
      document.getElementById('legal-preview-body').textContent = page.body;
      if (!dialog.open) dialog.showModal();
      dialog.querySelector('button').focus();
    });
    root.append(link);
  }
}
