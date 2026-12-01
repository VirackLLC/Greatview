import { defaultWebsite, normalizeWebsite, validateWebsite, validAssetUrl, TEXT_FIELDS } from './website-editor.mjs';
import { validateServices } from './content.mjs';

export const COMMERCIAL_REFERENCE = 'https://images.squarespace-cdn.com/content/v1/695e8e485da4347f615f547d/493915ce-a713-42d9-add6-f6a769ce4bd8/SFS-Office-Reno-Fin-Pro-04-lg.jpg?format=1500w';
export const COMMERCIAL_TEXT_KEYS = TEXT_FIELDS.filter(field =>
  ['Homepage hero', 'Project Spotlight', 'Services', 'Project Gallery', 'Quote form'].includes(field.group)).map(field => field.key);
export function defaultCommercial() {
  const website = defaultWebsite();
  Object.assign(website.text, {
    heroTitle: 'Hardscape for', heroEmphasis: 'Commercial Spaces.',
    heroDescription: 'Discuss your commercial outdoor space in the',
    heroButton: 'Discuss Your Project',
    spotlightTitle: 'Commercial Project Spotlight', spotlightReview: 'Commercial project details.',
    projectCount: 'Commercial', projectCountLabel: 'Projects', rating: 'Project', ratingLabel: 'Details',
    spotlightService: 'Commercial Hardscape',
    servicesTitle: 'Commercial Services', servicesDescription: 'Discuss the needs of your commercial property.',
    galleryTitle: 'Commercial Projects', galleryDescription: 'Explore our commercial project photos.',
    quoteHeading: 'Discuss Your Commercial Project', quoteSubmit: 'Send Project Inquiry',
    quoteSuccess: 'Thank you for your commercial project inquiry. We will be in touch to discuss your project.'
  });
  website.sections.forEach(section => { section.visible = false; });
  return { enabled: false, hero: null, heroAlt: '', featured: null, services: [], gallery: [], website };
}
export function normalizeCommercial(value) {
  if (value === undefined) return defaultCommercial();
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  return { ...value, website: normalizeWebsite(value.website) };
}
export function commercialLaunchIssues(value) {
  const issues = [];
  if (!value?.hero || !validAssetUrl(value.hero)) issues.push('Replace the temporary Commercial hero reference with your own uploaded photo.');
  if (!value?.heroAlt?.trim()) issues.push('Describe the Commercial hero photo for visitors using screen readers.');
  const visible = id => value?.website?.sections?.some(section => section.id === id && section.visible);
  if (visible('spotlight') && !value.featured) issues.push('Add a real Commercial spotlight photo, or hide Project Spotlight.');
  if (visible('gallery') && !value.gallery?.length) issues.push('Add your own Commercial gallery photos, or hide Project Gallery.');
  if (visible('services') && !value.services?.length) issues.push('Add your actual Commercial services, or hide Services.');
  if (visible('services') && value.services?.some(service => !service.image)) issues.push('Add real photos for each Commercial service, or hide Services.');
  return issues;
}
export function validateCommercial(value, { launch = false } = {}) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || typeof value.enabled !== 'boolean') return 'Please reload the Commercial editor settings.';
  if ((value.hero !== null && !validAssetUrl(value.hero)) || (value.featured !== null && !validAssetUrl(value.featured))) return 'Commercial photos must use the secure image uploader, not reference or placeholder links.';
  if (typeof value.heroAlt !== 'string' || value.heroAlt.length > 300) return 'Commercial hero description must be up to 300 characters.';
  const websiteError = validateWebsite(value.website);
  if (websiteError) return `Commercial: ${websiteError}`;
  const serviceError = validateServices(value.services);
  if (serviceError) return `Commercial: ${serviceError}`;
  if (!Array.isArray(value.gallery) || new Set(value.gallery.map(p => p?.id)).size !== value.gallery.length ||
    value.gallery.some(p => !p || typeof p.id !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(p.id) ||
      !validAssetUrl(p.url) || typeof p.title !== 'string' || !p.title.trim() || p.title.length > 160)) return 'Please check the Commercial gallery photos and descriptions.';
  return launch && value.enabled ? commercialLaunchIssues(value)[0] || null : null;
}
export function viewContent(root, mode, { preview = false } = {}) {
  const commercial = normalizeCommercial(root.commercial);
  if (mode !== 'commercial' || (!preview && !commercial?.enabled) || validateCommercial(commercial, { launch: !preview })) return root;
  const globalWebsite = normalizeWebsite(root.website);
  const text = { ...globalWebsite.text };
  for (const key of COMMERCIAL_TEXT_KEYS) text[key] = commercial.website.text[key];
  return {
    ...root, ...commercial,
    hero: commercial.hero || (preview ? COMMERCIAL_REFERENCE : null),
    heroAlt: commercial.heroAlt,
    website: { ...globalWebsite, text, sections: commercial.website.sections },
    serviceArea: root.serviceArea, license: root.license
  };
}
