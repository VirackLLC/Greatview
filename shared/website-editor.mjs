import { defaultLegalPages, normalizeLegalPages, validateLegalPages } from './legal-pages.mjs';
// Constrained, additive editor model. Defaults match the imported website.
export const LOGO_URL = 'https://res.cloudinary.com/dgxsmxiax/image/upload/v1774069472/3942580589315509830_efnfiw.png';
export const PALETTES = Object.freeze({
  original: { label: 'Original copper', accent: '#c57b57', secondary: '#e2d1c3' },
  earth: { label: 'Desert clay', accent: '#A64E36', secondary: '#D8BFA1' },
  olive: { label: 'Garden olive', accent: '#657044', secondary: '#D3C9AA' }
});
export const FONT_PAIRS = Object.freeze({
  original: { label: 'Original · Playfair & Jakarta', heading: '"Playfair Display", serif', body: '"Plus Jakarta Sans", sans-serif' },
  classic: { label: 'Classic · Georgia & Arial', heading: 'Georgia, serif', body: 'Arial, sans-serif' },
  simple: { label: 'Simple · Arial', heading: 'Arial, sans-serif', body: 'Arial, sans-serif' }
});
// Selectors are code-owned; the owner can edit text, never HTML or selectors.
export const TEXT_FIELDS = Object.freeze([
  { key: 'tagline', group: 'Brand & navigation', label: 'Company tagline', value: 'Design • Build • Hardscape', max: 80, selectors: '[data-edit="tagline"]' },
  { key: 'navQuote', group: 'Brand & navigation', label: 'Header quote button', value: 'Get Quote', max: 35, selectors: '[data-edit="navQuote"]' },
  { key: 'stickyQuote', group: 'Brand & navigation', label: 'Floating quote button', value: 'Get a Quote', max: 35, selectors: '[data-edit="stickyQuote"]' },
  { key: 'heroTitle', group: 'Homepage hero', label: 'Headline · first line', value: 'We Build', max: 60, selectors: '[data-edit="heroTitle"]' },
  { key: 'heroEmphasis', group: 'Homepage hero', label: 'Headline · emphasized line', value: 'Memories.', max: 60, selectors: '[data-edit="heroEmphasis"]' },
  { key: 'heroDescription', group: 'Homepage hero', label: 'Introduction before service area', value: "Creating the backdrop for your family's best moments. Professional pavers, turf, and custom outdoor living across the", max: 350, selectors: '[data-edit="heroDescription"]' },
  { key: 'heroButton', group: 'Homepage hero', label: 'Consultation button', value: 'Free Consultation', max: 40, selectors: '[data-edit="heroButton"]' },
  { key: 'spotlightLabel', group: 'Project Spotlight', label: 'Section label', value: 'Project Spotlight', max: 60, selectors: '[data-edit="spotlightLabel"]' },
  { key: 'spotlightTitle', group: 'Project Spotlight', label: 'Heading', value: 'From Concept to Reality', max: 100, selectors: '[data-edit="spotlightTitle"]' },
  { key: 'spotlightReview', group: 'Project Spotlight', label: 'Existing testimonial', value: '"Greatview transformed our dusty backyard into an oasis. The attention to detail with the pavers and irrigation layout was world-class."', max: 700, selectors: '[data-edit="spotlightReview"]' },
  { key: 'projectCount', group: 'Project Spotlight', label: 'Existing project count', value: '100+', max: 30, selectors: '[data-edit="projectCount"]' },
  { key: 'projectCountLabel', group: 'Project Spotlight', label: 'Project count label', value: 'Projects Completed', max: 60, selectors: '[data-edit="projectCountLabel"]' },
  { key: 'rating', group: 'Project Spotlight', label: 'Existing rating', value: '5 Star', max: 30, selectors: '[data-edit="rating"]' },
  { key: 'ratingLabel', group: 'Project Spotlight', label: 'Rating label', value: 'Customer Rating', max: 60, selectors: '[data-edit="ratingLabel"]' },
  { key: 'spotlightServiceLabel', group: 'Project Spotlight', label: 'Service caption label', value: 'Service Used', max: 50, selectors: '[data-edit="spotlightServiceLabel"]' },
  { key: 'spotlightService', group: 'Project Spotlight', label: 'Service caption', value: 'Pavers & Custom Design', max: 100, selectors: '[data-edit="spotlightService"]' },
  { key: 'servicesLabel', group: 'Services', label: 'Section label', value: 'Expertise', max: 60, selectors: '[data-edit="servicesLabel"]' },
  { key: 'servicesTitle', group: 'Services', label: 'Heading', value: 'Our Core Services', max: 100, selectors: '[data-edit="servicesTitle"]' },
  { key: 'servicesDescription', group: 'Services', label: 'Introduction', value: 'Design • Build • Hardscape tailored for the Arizona climate.', max: 350, selectors: '[data-edit="servicesDescription"]' },
  { key: 'galleryLabel', group: 'Project Gallery', label: 'Section label', value: 'The Gallery', max: 60, selectors: '[data-edit="galleryLabel"]' },
  { key: 'galleryTitle', group: 'Project Gallery', label: 'Heading', value: 'Built in the Phoenix Sun', max: 100, selectors: '[data-edit="galleryTitle"]' },
  { key: 'galleryDescription', group: 'Project Gallery', label: 'Introduction', value: 'Professional craftsmanship in every stone, blade of turf, and drop of water.', max: 350, selectors: '[data-edit="galleryDescription"]' },
  { key: 'footerAbout', group: 'About & contact footer', label: 'About the company', value: '"We Build Memories" — Crafting the backdrops for your family\'s favorite moments in the Arizona sun.', max: 700, selectors: '[data-edit="footerAbout"]' },
  { key: 'contactHeading', group: 'About & contact footer', label: 'Contact heading', value: 'Quick Connect', max: 60, selectors: '[data-edit="contactHeading"]' },
  { key: 'phoneLabel', group: 'About & contact footer', label: 'Phone label', value: 'Direct Line', max: 40, selectors: '[data-edit="phoneLabel"]' },
  { key: 'emailLabel', group: 'About & contact footer', label: 'Email label', value: 'Email Inquiry', max: 40, selectors: '[data-edit="emailLabel"]' },
  { key: 'locationHeading', group: 'About & contact footer', label: 'Location heading', value: 'Location', max: 50, selectors: '[data-edit="locationHeading"]' },
  { key: 'availability', group: 'About & contact footer', label: 'Existing availability message', value: 'Accepting New Leads', max: 80, selectors: '[data-edit="availability"]' },
  { key: 'quoteHeading', group: 'Quote form', label: 'Form heading', value: 'Request a Consultation', max: 100, selectors: '[data-edit="quoteHeading"]' },
  { key: 'quoteSubmit', group: 'Quote form', label: 'Submit button', value: 'Submit Request', max: 40, selectors: '[data-edit="quoteSubmit"]' },
  { key: 'quoteSuccessHeading', group: 'Quote form', label: 'Success heading', value: 'Message Sent!', max: 80, selectors: '[data-edit="quoteSuccessHeading"]' },
  { key: 'quoteSuccess', group: 'Quote form', label: 'Success message', value: "Thank you for reaching out to Greatview Hardscape. We'll be in touch within 24 hours to discuss your project.", max: 400, selectors: '[data-edit="quoteSuccess"]' },
  { key: 'servicesNav', group: 'Brand & navigation', label: 'Services navigation label', value: 'Services', max: 30, selectors: '[data-edit="servicesNav"]' },
  { key: 'galleryNav', group: 'Brand & navigation', label: 'Gallery navigation label', value: 'Our Work', max: 30, selectors: '[data-edit="galleryNav"]' },
  { key: 'projectsNav', group: 'Brand & navigation', label: 'Footer gallery label', value: 'Projects', max: 30, selectors: '[data-edit="projectsNav"]' }
]);
export const SECTION_OPTIONS = Object.freeze([
  { id: 'spotlight', label: 'Project Spotlight', optional: true },
  { id: 'services', label: 'Services', optional: true },
  { id: 'gallery', label: 'Project Gallery', optional: true }
]);
export function defaultWebsite() {
  return {
    schemaVersion: 1,
    brand: { name: 'Greatview Hardscape', logo: LOGO_URL, palette: 'original', fonts: 'original' },
    text: Object.fromEntries(TEXT_FIELDS.map(field => [field.key, field.value])),
    contact: { phone: '480-843-6056', email: 'greatview.hardscape@gmail.com' },
    sections: SECTION_OPTIONS.map(section => ({ id: section.id, visible: true })),
    legalPages: defaultLegalPages()
  };
}
export function normalizeWebsite(value) {
  const defaults = defaultWebsite();
  if (!value || typeof value !== 'object') return defaults;
  return {
    schemaVersion: value.schemaVersion ?? 1,
    brand: { ...defaults.brand, ...value.brand },
    text: { ...defaults.text, ...value.text },
    contact: { ...defaults.contact, ...value.contact },
    sections: Array.isArray(value.sections) ? value.sections.map(section => ({ ...section })) : defaults.sections,
    legalPages: normalizeLegalPages(value.legalPages)
  };
}
export function validAssetUrl(value) {
  return typeof value === 'string' && value.length <= 1000 && (
    /^https:\/\/res\.cloudinary\.com\/dgxsmxiax\/image\/upload\/[A-Za-z0-9_./-]+$/.test(value) ||
    /^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/site-photos\/[a-f0-9-]{36}\/[a-f0-9-]{36}\.webp$/.test(value)
  );
}
export function validateWebsite(website) {
  if (!website || website.schemaVersion !== 1) return 'Website editor settings need to be reloaded.';
  const brand = website.brand;
  if (!brand || typeof brand.name !== 'string' || !brand.name.trim() || brand.name.length > 100) return 'Enter a company name up to 100 characters.';
  if (brand.logo !== null && !validAssetUrl(brand.logo)) return 'Please replace the company logo with an uploaded image.';
  if (!Object.hasOwn(PALETTES, brand.palette) || !Object.hasOwn(FONT_PAIRS, brand.fonts)) return 'Choose one of the available color and font options.';
  for (const field of TEXT_FIELDS) {
    if (typeof website.text?.[field.key] !== 'string' || !website.text[field.key].trim() || website.text[field.key].length > field.max) return `${field.group}: enter ${field.label.toLowerCase()} (up to ${field.max} characters).`;
  }
  if (!website.contact || typeof website.contact.phone !== 'string' || !/^[+0-9() .-]{7,30}$/.test(website.contact.phone) || website.contact.phone.replace(/\D/g, '').length < 7) return 'Enter a valid contact phone number.';
  if (typeof website.contact.email !== 'string' || website.contact.email.length > 160 || !/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(website.contact.email)) return 'Enter a valid contact email address.';
  if (!Array.isArray(website.sections) || website.sections.length !== SECTION_OPTIONS.length ||
    new Set(website.sections.map(section => section?.id)).size !== SECTION_OPTIONS.length ||
    website.sections.some(section => !SECTION_OPTIONS.some(option => option.id === section.id) || typeof section.visible !== 'boolean')) return 'Please check the page section order.';
  return validateLegalPages(website.legalPages === undefined ? defaultLegalPages() : website.legalPages);
}
export function changedAreas(before, after) {
  const changes = [];
  if (JSON.stringify(before.commercial) !== JSON.stringify(after.commercial)) changes.push('Commercial view and visibility');
  for (const [key, label] of [['hero','Homepage photo'], ['featured','Featured photo'], ['services','Services and albums'], ['gallery','Project gallery'], ['serviceArea','Service area'], ['license','Business license']]) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) changes.push(label);
  }
  const a = normalizeWebsite(before.website), b = normalizeWebsite(after.website);
  for (const [key, label] of [['brand','Brand'], ['text','Page text'], ['contact','Contact details'], ['sections','Page sections'], ['legalPages','Legal pages']]) {
    if (JSON.stringify(a[key]) !== JSON.stringify(b[key])) changes.push(label);
  }
  return changes;
}
export function publishErrorMessage(error) {
  if (error?.code === 'COMMERCIAL_SETUP') return 'Commercial editing needs a one-time database upgrade (commercial.sql). Your local edits are retained and the live website has not changed.';
  if (error?.code === 'LEGAL_SETUP') return 'Legal pages need a one-time database update before they can be saved or published. Ask your website administrator to apply legal-pages.sql. Your edits are still on this device; your live site has not changed.';
  if (error?.code === '40001') return 'Another editor or tab saved a newer version. Keep your changes, then reload before trying again.';
  if (error?.code === '22023') return 'The website content was not accepted. Check all required fields and photo covers. If everything looks correct, ask your website administrator to apply the matching website-editor database update. Your published site has not changed.';
  if (error?.code === '42501' || error?.code === 'PGRST301') return 'Your editing access or sign-in needs to be checked. Sign in again; if this continues, contact the permanent owner.';
  if (['PGRST202', '42883', '42P01'].includes(error?.code)) return 'The website editor database update has not been installed. Ask your website administrator to complete setup. Your published site is unchanged.';
  return 'The request could not be completed. Check your connection and try again. Your published site has not changed.';
}
