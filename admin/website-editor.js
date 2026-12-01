import { TEXT_FIELDS, SECTION_OPTIONS, PALETTES, FONT_PAIRS, normalizeWebsite, validateWebsite } from '../shared/website-editor.mjs';
import { renderLegalPages } from './legal-pages.js';
import { COMMERCIAL_TEXT_KEYS, normalizeCommercial } from '../shared/commercial.mjs';

const copy = value => JSON.parse(JSON.stringify(value));

export function renderWebsiteEditor(website, onChange, { commercial = false } = {}) {
  const root = document.getElementById('website-fields');
  root.replaceChildren();
  const groups = new Map();
  for (const field of TEXT_FIELDS) {
    if (commercial && !COMMERCIAL_TEXT_KEYS.includes(field.key)) continue;
    if (!groups.has(field.group)) groups.set(field.group, []);
    groups.get(field.group).push(field);
  }
  for (const [group, fields] of groups) {
    const section = document.createElement('section');
    section.className = 'website-field-group';
    const heading = document.createElement('h3');
    heading.textContent = group;
    section.append(heading);
    for (const field of fields) {
      const wrap = document.createElement('div');
      wrap.className = 'field-group';
      const id = `website-${field.key}`;
      const label = document.createElement('label');
      label.htmlFor = id;
      label.textContent = field.label;
      const input = field.max > 160 ? document.createElement('textarea') : document.createElement('input');
      input.id = id;
      input.maxLength = field.max;
      input.value = website.text[field.key];
      if (input instanceof HTMLTextAreaElement) input.rows = field.max > 500 ? 4 : 3;
      else input.type = 'text';
      input.setAttribute('aria-describedby', `${id}-hint`);
      input.addEventListener('input', () => {
        website.text[field.key] = input.value;
        hint.textContent = `${input.value.length} / ${field.max} characters`;
        onChange();
      });
      const hint = document.createElement('span');
      hint.id = `${id}-hint`;
      hint.className = 'field-hint character-hint';
      hint.textContent = `${input.value.length} / ${field.max} characters`;
      wrap.append(label, input, hint);
      section.append(wrap);
    }
    root.append(section);
  }

  const companyName = document.getElementById('brand-company-name');
  companyName.value = website.brand.name;
  companyName.oninput = () => { website.brand.name = companyName.value; drawLogo(website); onChange(); };
  const phone = document.getElementById('brand-phone');
  phone.value = website.contact.phone;
  phone.oninput = () => { website.contact.phone = phone.value; onChange(); };
  const email = document.getElementById('brand-email');
  email.value = website.contact.email;
  email.oninput = () => { website.contact.email = email.value; onChange(); };

  const palette = document.getElementById('brand-palette');
  palette.replaceChildren(...Object.entries(PALETTES).map(([key, item]) => {
    const option = document.createElement('option');
    option.value = key; option.textContent = item.label;
    return option;
  }));
  palette.value = website.brand.palette;
  palette.onchange = () => { website.brand.palette = palette.value; onChange(); };
  const fonts = document.getElementById('brand-fonts');
  fonts.replaceChildren(...Object.entries(FONT_PAIRS).map(([key, item]) => {
    const option = document.createElement('option');
    option.value = key; option.textContent = item.label;
    return option;
  }));
  fonts.value = website.brand.fonts;
  fonts.onchange = () => { website.brand.fonts = fonts.value; onChange(); };
  drawSections(website);
  drawLogo(website);
  renderLegalPages(website, onChange);
}

export function drawLogo(website) {
  const image = document.getElementById('brand-logo-preview');
  const empty = document.getElementById('brand-logo-empty');
  if (website.brand.logo) {
    image.src = website.brand.logo;
    image.alt = `${website.brand.name} logo`;
    image.hidden = false;
    empty.hidden = true;
  } else {
    image.removeAttribute('src');
    image.alt = '';
    image.hidden = true;
    empty.hidden = false;
  }
}

export function drawSections(website, onChange = () => {}) {
  const root = document.getElementById('section-controls');
  root.replaceChildren();
  website.sections.forEach((section, index) => {
    const option = SECTION_OPTIONS.find(item => item.id === section.id);
    const row = document.createElement('div');
    row.className = 'section-control-row';
    const label = document.createElement('strong');
    label.textContent = option.label;
    const checkLabel = document.createElement('label');
    checkLabel.className = 'section-toggle';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox'; checkbox.checked = section.visible;
    checkbox.setAttribute('aria-label', `Show ${option.label}`);
    checkbox.addEventListener('change', () => { section.visible = checkbox.checked; onChange(); });
    checkLabel.append(checkbox, document.createTextNode('Show on website'));
    const actions = document.createElement('div');
    actions.className = 'section-order-actions';
    for (const [direction, text] of [[-1, 'Move up'], [1, 'Move down']]) {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'button button-quiet';
      button.textContent = direction < 0 ? 'Up' : 'Down';
      button.setAttribute('aria-label', `${text} ${option.label}`);
      button.disabled = direction < 0 ? index === 0 : index === website.sections.length - 1;
      button.addEventListener('click', () => {
        const target = index + direction;
        [website.sections[index], website.sections[target]] = [website.sections[target], website.sections[index]];
        drawSections(website, onChange);
        root.querySelectorAll('.section-order-actions')[target]?.querySelector('button:not(:disabled)')?.focus();
        onChange();
      });
      actions.append(button);
    }
    row.append(label, checkLabel, actions);
    root.append(row);
  });
}

export function validateWebsiteSnapshot(website) {
  return validateWebsite(website);
}

export function normalizeContent(content) {
  const normalized = copy(content);
  normalized.website = normalizeWebsite(content?.website);
  if (Object.hasOwn(normalized, 'commercial')) normalized.commercial = normalizeCommercial(normalized.commercial);
  return normalized;
}

export function snapshotDraft(content) {
  return normalizeContent(content);
}

export function sendPreview(iframe, content, previewMode = 'residential') {
  if (!iframe?.contentWindow || !content) return;
  iframe.contentWindow.postMessage({ type: 'greatview-editor-preview', content: snapshotDraft(content), previewMode }, location.origin);
}
