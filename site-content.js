import { initialContent, initialServiceArea, normalizeServices, validateLicense, validateServices, validateServiceArea } from './shared/content.mjs';
import { normalizeWebsite, validateWebsite, PALETTES, FONT_PAIRS, TEXT_FIELDS, validAssetUrl } from './shared/website-editor.mjs';
import { renderLegalLinks } from './legal-links.js';

const isEditorPreview = new URLSearchParams(location.search).get('editor-preview') === '1';

export async function loadSiteContent(original) {
  let content = initialContent(original);
  if (!isEditorPreview) try {
    const response = await fetch('/api/content', { cache: 'no-store' });
    if (!response.ok) throw new Error('Published content could not be loaded');
    const published = await response.json();
    if (published.configured) {
      if (!published.content || !Array.isArray(published.content.services) || !Array.isArray(published.content.gallery)) {
        throw new Error('Published content is not ready');
      }
      content = {
        ...initialContent(original),
        ...published.content,
        services: normalizeServices(published.content.services, original.services),
        serviceArea: initialServiceArea({ serviceArea: published.content.serviceArea }),
        website: normalizeWebsite(published.content.website)
      };
    }
  } catch (error) {
    // Keep the imported site available during provider outages, without claiming a save succeeded.
    console.warn('Using original website photos while published content is unavailable.', error.message);
  }
  content.website = normalizeWebsite(content.website);
  document.querySelectorAll('[data-service-area-region]').forEach(element => {
    element.textContent = content.serviceArea.region;
  });
  document.querySelectorAll('[data-service-area-cities]').forEach(element => {
    element.textContent = content.serviceArea.cities.join(', ');
    element.hidden = content.serviceArea.cities.length === 0;
  });
  const servicesSection = document.getElementById('services');
  if (servicesSection) {
    servicesSection.hidden = content.services.length === 0;
    document.querySelectorAll('a[href="#services"]').forEach(link => { link.hidden = content.services.length === 0; });
  }
  if (!content.gallery.length) {
    document.getElementById('gallery').hidden = true;
    document.querySelectorAll('a[href="#gallery"]').forEach(link => { link.hidden = true; });
  }
  const license = content.license;
  if (license?.number && !validateLicense(license)) {
    document.getElementById('license-business-name').textContent = license.businessName;
    document.getElementById('license-number').textContent = `ROC ${license.number}`;
    document.getElementById('business-license').hidden = false;
  }
  // Apply visibility last: legacy photo rendering must not undo owner section choices.
  applyWebsite(content);
  return {
    services: content.services,
    gallery: content.gallery,
    content
  };
}

export function applyWebsite(content) {
  const website = normalizeWebsite(content.website);
  if (validateWebsite(website)) return;
  renderLegalLinks(website);
  for (const field of TEXT_FIELDS) {
    document.querySelectorAll(field.selectors).forEach(element => { element.textContent = website.text[field.key]; });
  }
  const [firstName, ...rest] = website.brand.name.trim().split(/\s+/);
  document.querySelectorAll('[data-brand-first]').forEach(element => { element.textContent = firstName; });
  document.querySelectorAll('[data-brand-last]').forEach(element => {
    element.textContent = rest.join(' ');
    element.hidden = rest.length === 0;
  });
  document.querySelectorAll('[data-brand-name]').forEach(element => { element.textContent = website.brand.name; });
  document.querySelectorAll('[data-brand-logo]').forEach(image => {
    image.alt = website.brand.logo ? website.brand.name : '';
    image.hidden = website.brand.logo === null;
    if (website.brand.logo) image.src = website.brand.logo;
    else image.removeAttribute('src');
  });
  document.querySelectorAll('a[href^="tel:"]').forEach(link => { link.href = `tel:${website.contact.phone.replace(/[^+0-9]/g, '')}`; });
  document.querySelectorAll('[data-contact-phone]').forEach(element => { element.textContent = website.contact.phone; });
  document.querySelectorAll('[data-contact-email]').forEach(element => { element.textContent = website.contact.email; });
  document.querySelectorAll('[data-contact-email-link]').forEach(link => {
    const [local, domain] = website.contact.email.split('@');
    link.href = `mailto:${encodeURIComponent(local)}@${domain}`;
  });

  const palette = PALETTES[website.brand.palette];
  const fonts = FONT_PAIRS[website.brand.fonts];
  const root = document.documentElement;
  if (website.brand.palette === 'original') {
    root.style.removeProperty('--copper');
    root.style.removeProperty('--sandstone');
  } else {
    root.style.setProperty('--copper', palette.accent);
    root.style.setProperty('--sandstone', palette.secondary);
  }
  document.body.style.fontFamily = fonts.body;
  root.style.setProperty('--site-heading-font', fonts.heading);
  document.querySelectorAll('h1,h2,h3,h4,h5,.font-serif').forEach(element => { element.style.fontFamily = fonts.heading; });

  const hero = document.getElementById('homepage-cover');
  if (hero) {
    hero.hidden = !content.hero;
    if (content.hero) hero.src = content.hero;
    else hero.removeAttribute('src');
  }
  const featured = document.getElementById('featured-project-photo');
  if (featured) {
    featured.closest('.reveal-right').hidden = !content.featured;
    document.getElementById('spotlight-layout').classList.toggle('lg:grid-cols-2', Boolean(content.featured));
    if (content.featured) featured.src = content.featured;
    else featured.removeAttribute('src');
  }
  document.querySelectorAll('[data-service-area-region]').forEach(element => { element.textContent = content.serviceArea.region; });
  document.querySelectorAll('[data-service-area-cities]').forEach(element => {
    element.textContent = content.serviceArea.cities.join(', ');
    element.hidden = content.serviceArea.cities.length === 0;
  });
  for (const section of website.sections) {
    const element = document.getElementById(section.id);
    if (!element) continue;
    const hasContent = section.id === 'services' ? content.services.length > 0
      : section.id === 'gallery' ? content.gallery.length > 0 : true;
    element.hidden = !section.visible || !hasContent;
  }
  const license = content.license;
  document.getElementById('business-license').hidden = true;
  if (license?.number && !validateLicense(license)) {
    document.getElementById('license-business-name').textContent = license.businessName;
    document.getElementById('license-number').textContent = `ROC ${license.number}`;
    document.getElementById('business-license').hidden = false;
  }
  const navServices = document.querySelectorAll('a[href="#services"]');
  navServices.forEach(link => { link.hidden = !website.sections.find(item => item.id === 'services')?.visible || !content.services.length; });
  document.querySelectorAll('a[href="#gallery"]').forEach(link => {
    link.hidden = !website.sections.find(item => item.id === 'gallery')?.visible || !content.gallery.length;
  });
  const sectionElements = website.sections.map(section => document.getElementById(section.id)).filter(Boolean);
  if (sectionElements.length === 3) {
    const first = document.getElementById('spotlight');
    const parent = first?.parentNode;
    const marker = document.createComment('editable sections');
    if (parent && first) parent.insertBefore(marker, first);
    const fragment = document.createDocumentFragment();
    sectionElements.forEach(element => fragment.append(element));
    parent?.insertBefore(fragment, marker);
    marker.remove();
  }
}

window.addEventListener('message', event => {
  if (!isEditorPreview || event.source !== parent || event.origin !== location.origin) return;
  if (event.data?.type !== 'greatview-editor-preview' || !event.data.content?.website) return;
  const incoming = event.data.content;
  const website = normalizeWebsite(incoming.website);
  if (validateWebsite(website) || validateServices(incoming.services) || validateServiceArea(incoming.serviceArea) || validateLicense(incoming.license)) return;
  if ((incoming.hero !== null && !validAssetUrl(incoming.hero)) ||
    (incoming.featured !== null && !validAssetUrl(incoming.featured)) ||
    !Array.isArray(incoming.gallery) ||
    incoming.gallery.some(photo => !photo || !validAssetUrl(photo.url) || typeof photo.title !== 'string')) return;
  const originalServices = incoming.services;
  if (!Array.isArray(originalServices) || !Array.isArray(incoming.gallery)) return;
  const previewContent = {
    ...incoming,
    website,
    services: originalServices,
    gallery: incoming.gallery
  };
  applyWebsite(previewContent);
  window.dispatchEvent(new CustomEvent('greatview-preview-content', { detail: previewContent }));
});
