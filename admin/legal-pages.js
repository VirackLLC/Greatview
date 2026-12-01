import { MAX_LEGAL_PAGES, MAX_LEGAL_TITLE, MAX_LEGAL_BODY, defaultLegalPages } from '../shared/legal-pages.mjs';

const makeElement = (tag, className, text) => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
};

export function renderLegalPages(website, onChange) {
  const root = document.getElementById('legal-pages-editor');
  if (!root) return;
  if (website.legalPages === undefined) website.legalPages = defaultLegalPages();
  if (!Array.isArray(website.legalPages)) {
    root.replaceChildren(makeElement('p', 'legal-editor-advice', 'These legal pages could not be read. Reload the editor or contact your website administrator; no page text has been removed.'));
    return;
  }

  root.replaceChildren();
  const pageList = makeElement('div', 'legal-page-list');

  website.legalPages.forEach((page, index) => {
    const card = makeElement('article', 'legal-page-card');
    const details = document.createElement('details');
    details.className = 'legal-page-details';

    const summary = document.createElement('summary');
    summary.className = 'legal-page-summary';
    const summaryTitle = makeElement('span', 'legal-page-summary-title', page.title || `Untitled page ${index + 1}`);
    const summaryState = makeElement('span', 'legal-page-summary-state', page.enabled ? 'Footer link on' : 'Hidden');
    summary.append(summaryTitle, summaryState);

    const editor = makeElement('div', 'legal-page-fields');
    const titleWrap = makeElement('div', 'legal-field');
    const titleId = `legal-title-${index}`;
    const titleLabel = makeElement('label', '', 'Page name');
    titleLabel.htmlFor = titleId;
    const titleInput = document.createElement('input');
    titleInput.type = 'text';
    titleInput.id = titleId;
    titleInput.maxLength = MAX_LEGAL_TITLE;
    titleInput.value = page.title;
    titleInput.autocomplete = 'off';
    titleInput.setAttribute('aria-describedby', `${titleId}-count`);
    const titleCount = makeElement('span', 'legal-character-count', `${page.title.length} / ${MAX_LEGAL_TITLE}`);
    titleCount.id = `${titleId}-count`;
    titleInput.addEventListener('input', () => {
      page.title = titleInput.value;
      summaryTitle.textContent = page.title || `Untitled page ${index + 1}`;
      titleCount.textContent = `${page.title.length} / ${MAX_LEGAL_TITLE}`;
      onChange();
    });
    titleWrap.append(titleLabel, titleInput, titleCount);

    const bodyWrap = makeElement('div', 'legal-field');
    const bodyId = `legal-body-${index}`;
    const bodyLabel = makeElement('label', '', 'Page text');
    bodyLabel.htmlFor = bodyId;
    const bodyInput = document.createElement('textarea');
    bodyInput.id = bodyId;
    bodyInput.maxLength = MAX_LEGAL_BODY;
    bodyInput.rows = 9;
    bodyInput.value = page.body;
    bodyInput.setAttribute('aria-describedby', `${bodyId}-hint ${bodyId}-count`);
    const bodyHint = makeElement('span', 'legal-field-hint', 'Plain text only. Use a blank line between paragraphs.');
    bodyHint.id = `${bodyId}-hint`;
    const bodyCount = makeElement('span', 'legal-character-count', `${page.body.length} / ${MAX_LEGAL_BODY}`);
    bodyCount.id = `${bodyId}-count`;
    bodyInput.addEventListener('input', () => {
      page.body = bodyInput.value;
      bodyCount.textContent = `${page.body.length} / ${MAX_LEGAL_BODY}`;
      onChange();
    });
    bodyWrap.append(bodyLabel, bodyInput, bodyHint, bodyCount);

    const controls = makeElement('div', 'legal-page-controls');
    const enableLabel = makeElement('label', 'legal-enabled-toggle');
    const enabled = document.createElement('input');
    enabled.type = 'checkbox';
    enabled.checked = Boolean(page.enabled);
    enabled.setAttribute('aria-label', `Show ${page.title || 'this page'} link in the website footer`);
    const enableCopy = makeElement('span', '', 'Show link in website footer');
    enabled.addEventListener('change', () => {
      page.enabled = enabled.checked;
      summaryState.textContent = page.enabled ? 'Footer link on' : 'Hidden';
      onChange();
    });
    enableLabel.append(enabled, enableCopy);

    const order = makeElement('div', 'legal-page-order');
    for (const [direction, label, shortLabel] of [[-1, 'Move page up', 'Up'], [1, 'Move page down', 'Down']]) {
      const button = makeElement('button', 'button button-secondary legal-order-button', shortLabel);
      button.type = 'button';
      button.setAttribute('aria-label', `${label}: ${page.title || `page ${index + 1}`}`);
      button.disabled = direction < 0 ? index === 0 : index === website.legalPages.length - 1;
      button.addEventListener('click', () => {
        const target = index + direction;
        [website.legalPages[index], website.legalPages[target]] = [website.legalPages[target], website.legalPages[index]];
        renderLegalPages(website, onChange);
        onChange();
      });
      order.append(button);
    }
    const remove = makeElement('button', 'button button-danger legal-delete-button', 'Delete page');
    remove.type = 'button';
    remove.addEventListener('click', () => {
      if (!window.confirm(`Delete “${page.title || 'this page'}”? This change will be part of your website draft.`)) return;
      website.legalPages.splice(index, 1);
      renderLegalPages(website, onChange);
      onChange();
    });
    controls.append(enableLabel, order, remove);

    const previewDetails = document.createElement('details');
    previewDetails.className = 'legal-preview-details';
    const previewSummary = makeElement('summary', '', 'Read-only preview');
    const preview = makeElement('div', 'legal-page-preview');
    preview.textContent = page.body;
    bodyInput.addEventListener('input', () => { preview.textContent = bodyInput.value; });
    previewDetails.append(previewSummary, preview);
    editor.append(titleWrap, bodyWrap, controls, previewDetails);
    details.append(summary, editor);
    card.append(details);
    pageList.append(card);
  });

  const footer = makeElement('div', 'legal-add-row');
  const addButton = makeElement('button', 'button button-secondary legal-add-button', 'Add a legal page');
  addButton.type = 'button';
  addButton.disabled = website.legalPages.length >= MAX_LEGAL_PAGES;
  addButton.addEventListener('click', () => {
    if (website.legalPages.length >= MAX_LEGAL_PAGES) return;
    website.legalPages.push({
      id: `page-${crypto.randomUUID()}`,
      title: '',
      body: '',
      enabled: false
    });
    renderLegalPages(website, onChange);
      const lastDetails = [...root.querySelectorAll('.legal-page-details')].at(-1);
    if (lastDetails) {
      lastDetails.open = true;
      lastDetails.querySelector('input[type="text"]')?.focus();
    }
    onChange();
  });
  const limit = makeElement('span', 'legal-page-limit', `${website.legalPages.length} of ${MAX_LEGAL_PAGES} pages`);
  footer.append(addButton, limit);
  root.append(pageList, footer);
}
