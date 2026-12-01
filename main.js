/**
 * Main Logic for Greatview Hardscape
 * Lead generation focus with 5 Core Services and Portfolio Management
 */
import { loadSiteContent, applyWebsite } from './site-content.js';
import './public-accessibility.js';
import { SERVICE_ICONS, normalizeServices } from './shared/content.mjs';
import { COMMERCIAL_REFERENCE, normalizeCommercial, validateCommercial, viewContent } from './shared/commercial.mjs';

let lightboxItems = [];
let lightboxIndex = 0;
let rootContent = null;
let currentMode = 'residential';
let currentServices = [];
let commercialAvailable = false;
let activeWebsite = null;

document.addEventListener('DOMContentLoaded', async () => {
    const editorPreview = new URLSearchParams(location.search).get('editor-preview') === '1';
    window.lucide?.createIcons();
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (window.gsap && window.ScrollTrigger) gsap.registerPlugin(ScrollTrigger);


    if (window.gsap && !reducedMotion) gsap.to('.hero-reveal', {
        opacity: 1,
        y: 0,
        duration: 1.2,
        ease: 'power3.out',
        delay: 0.1
    });
    else document.querySelectorAll('.hero-reveal').forEach(el => {
        el.style.opacity = '1'; el.style.transform = 'none';
    });


    const stickyCta = document.getElementById('sticky-cta');
    window.addEventListener('scroll', () => {
        if (window.scrollY > 400) {
            stickyCta.hidden = false;
            stickyCta.classList.remove('translate-y-24', 'opacity-0');
            stickyCta.classList.add('translate-y-0', 'opacity-100');
        } else {
            stickyCta.hidden = true;
            stickyCta.classList.add('translate-y-24', 'opacity-0');
        }
    });


    try {
        const response = await fetch('data.json', { cache: 'no-store' });
        if (!response.ok) throw new Error('Website data could not be loaded');
        const data = await loadSiteContent(await response.json());
        rootContent = data.content;
        commercialAvailable = Boolean(rootContent.commercial?.enabled) && !validateCommercial(rootContent.commercial, { launch: true });
        applyMode('residential');
    } catch (error) {

        const services = normalizeServices(getFallbackServices(), getFallbackServices());
        rootContent = {
            services, gallery: getFallbackGallery(), commercial: normalizeCommercial(undefined),
            website: { sections: [{ id: 'spotlight', visible: true }, { id: 'services', visible: true }, { id: 'gallery', visible: true }] }
        };
        activeWebsite = rootContent.website;
        currentServices = services;
        renderServices(services);
        renderServiceOptions(services, 'residential');
        renderGallery(rootContent.gallery);
    }

    window.addEventListener('greatview-preview-content', event => {
        const snapshot = event.detail;
        rootContent = snapshot.rootContent || snapshot;
        currentMode = snapshot.previewMode === 'commercial' ? 'commercial' : 'residential';
        commercialAvailable = Boolean(rootContent.commercial?.enabled) && !validateCommercial(rootContent.commercial, { launch: true });
        applyMode(currentMode, true);
    });
    if (editorPreview && parent !== window) parent.postMessage({ type: 'greatview-preview-ready' }, location.origin);

const modalForm = document.getElementById('modal-quote-form');

modalForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (editorPreview) return;

    const btn = modalForm.querySelector('button');
    if (btn.disabled) return;
    const originalText = btn.innerText;

    btn.innerText = 'PROCESSING...';
    btn.disabled = true;
    modalForm.setAttribute('aria-busy', 'true');
    const quoteStatus = document.getElementById('quote-status');
    quoteStatus.setAttribute('role', 'status');
    quoteStatus.textContent = 'Sending your request…';

    const formData = {
        name: modalForm.querySelector('input[placeholder="Your Name"]').value,
        phone: modalForm.querySelector('input[placeholder="Phone Number"]').value,
        email: modalForm.querySelector('input[placeholder="Email Address"]').value,
        propertyType: modalForm.querySelector('#quote-property-type').value,
        service: modalForm.querySelector('#quote-service').value,
        message: modalForm.querySelector('textarea').value
    };

    try {
        const res = await fetch('/api/quote', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(formData)
        });

        const data = await res.json();

        if (res.ok) {
            document.getElementById('form-container').classList.add('hidden');
            document.getElementById('success-message').classList.remove('hidden');
            document.getElementById('success-message').focus();
            modalForm.reset();
            if (data?.success === true) window.gvTrackLead?.();
        } else {
            quoteStatus.textContent = data.error || 'Your request could not be sent. Please try again or call us.';
            quoteStatus.setAttribute('role', 'alert');
        }

    } catch (err) {
        quoteStatus.textContent = 'Your request could not be sent. Check your connection and try again, or call us.';
        quoteStatus.setAttribute('role', 'alert');
    }

    btn.innerText = originalText;
    btn.disabled = false;
    modalForm.removeAttribute('aria-busy');
});
if (editorPreview) {
    document.addEventListener('click', event => {
        if (event.target.closest('a[href^="tel:"],a[href^="mailto:"]')) event.preventDefault();
    }, true);
    modalForm.querySelectorAll('input, select, textarea, button').forEach(control => { control.disabled = true; });
    document.querySelectorAll('button[onclick="openModal()"]').forEach(button => {
        button.disabled = true;
        button.setAttribute('aria-label', 'Quote form is disabled in preview');
    });
    document.body.dataset.editorPreview = 'true';
}

    setupViewSwitch(editorPreview);


    document.querySelectorAll('.reveal-left, .reveal-right, .section-header').forEach(el => {
        if (!window.gsap || !window.ScrollTrigger || reducedMotion) { el.style.opacity = '1'; el.style.transform = 'none'; return; }
        gsap.to(el, {
            scrollTrigger: {
                trigger: el,
                start: 'top 85%',
            },
            opacity: 1,
            x: 0,
            y: 0,
            duration: 1,
            ease: 'power2.out'
        });
    });
});

function applyMode(mode, preview = false) {
    if (!rootContent) return;
    const next = mode === 'commercial' ? 'commercial' : 'residential';
    if (next === 'commercial' && !commercialAvailable && !preview) return;
    const changed = currentMode !== next;
    if (changed) {
        lightboxItems = [];
        lightboxIndex = 0;
        const lightbox = document.getElementById('lightbox');
        const serviceDialog = document.getElementById('service-gallery-dialog');
        if (lightbox?.open) lightbox.close();
        if (serviceDialog?.open) serviceDialog.close();
    }
    currentMode = next;
    const active = viewContent(rootContent, next, { preview });
    activeWebsite = active.website;
    currentServices = Array.isArray(active.services) ? active.services : [];
    // applyWebsite updates all copy, imagery, visibility, nav and section ordering in place.
    applyWebsite(active);
    renderServices(currentServices);
    renderServiceOptions(currentServices, next);
    renderGallery(Array.isArray(active.gallery) ? active.gallery : []);
    const messageField = document.querySelector('#modal-quote-form textarea');
    if (messageField) messageField.placeholder = next === 'commercial'
        ? 'Tell us about your commercial project...'
        : 'Describe your dream yard...';
    const property = document.getElementById('quote-property-type');
    if (property && !document.getElementById('quote-modal').classList.contains('hidden')) {
        property.value = next === 'commercial' ? 'Commercial' : 'Residential';
    }
    const selector = document.getElementById('view-switch');
    const referenceLabel = document.getElementById('commercial-reference-label');
    if (referenceLabel) referenceLabel.hidden = !(preview && next === 'commercial' && active.hero === COMMERCIAL_REFERENCE);
    if (selector) {
        selector.hidden = !commercialAvailable && !preview;
        selector.dataset.mode = next;
        selector.querySelectorAll('[data-view]').forEach(button => {
            const selected = button.dataset.view === next;
            button.classList.toggle('is-selected', selected);
            button.setAttribute('aria-checked', String(selected));
            button.tabIndex = selected ? 0 : -1;
        });
    }
    const quote = document.getElementById('quote-property-type');
    if (quote) {
        const commercialOption = quote.querySelector('option[value="Commercial"]');
        if (commercialOption) commercialOption.hidden = !commercialAvailable && !preview;
        if (quote.value === 'Commercial' && !commercialAvailable && !preview) quote.value = 'Residential';
    }
    document.body.dataset.viewMode = next;
}

function setupViewSwitch(editorPreview) {
    const selector = document.getElementById('view-switch');
    if (!selector) return;
    selector.addEventListener('click', event => {
        const button = event.target.closest('[data-view]');
        if (button) applyMode(button.dataset.view, editorPreview);
    });
    selector.addEventListener('keydown', event => {
        const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
        if (!keys.includes(event.key)) return;
        event.preventDefault();
        const next = event.key === 'Home' || event.key === 'ArrowLeft' ? 'residential' : 'commercial';
        applyMode(next, editorPreview);
        selector.querySelector(`[data-view="${next}"]`)?.focus();
    });
    const property = document.getElementById('quote-property-type');
    property?.addEventListener('change', () => {
        const selected = property.value === 'Commercial' ? 'commercial' : 'residential';
        renderServiceOptions(currentServicesFor(selected), selected);
    });
    window.prepareQuoteModal = () => {
        const propertySelect = document.getElementById('quote-property-type');
        if (propertySelect) propertySelect.value = currentMode === 'commercial' ? 'Commercial' : 'Residential';
        renderServiceOptions(currentServicesFor(currentMode), currentMode);
    };
}

function currentServicesFor(mode) {
    if (mode === currentMode) return currentServices;
    if (!rootContent) return currentServices;
    const alternate = viewContent(rootContent, mode, { preview: new URLSearchParams(location.search).get('editor-preview') === '1' });
    return Array.isArray(alternate.services) ? alternate.services : [];
}

function renderServices(services) {
    const grid = document.getElementById('services-grid');
    if (!grid) return;
    grid.innerHTML = '';
    const section = document.getElementById('services');
    const sectionEnabled = activeWebsite?.sections?.find(item => item.id === 'services')?.visible !== false;
    if (section) section.hidden = services.length === 0 || !sectionEnabled;
    document.querySelectorAll('a[href="#services"]').forEach(link => { link.hidden = services.length === 0 || !sectionEnabled; });

    services.forEach(s => {
        const card = document.createElement('article');
        card.className = 'service-public-card bg-white rounded-xl overflow-hidden shadow-md hover:shadow-xl transition-all duration-300 border border-stone-200 group';
        const photos = servicePhotos(s);
        const openAlbum = () => openServiceGallery(s);
        const imageButton = document.createElement('button');
        imageButton.type = 'button';
        imageButton.className = 'service-public-image-button';
        imageButton.setAttribute('aria-label', `Explore ${s.title} project photos`);
        imageButton.addEventListener('click', openAlbum);
        if (s.image) {
            const image = new Image();
            image.src = s.image; image.alt = `${s.title} project`; image.loading = 'lazy';
            image.className = 'service-public-image';
            imageButton.append(image);
        } else {
            const placeholder = document.createElement('span');
            placeholder.className = 'service-public-image-empty';
            placeholder.textContent = 'Project photos';
            imageButton.append(placeholder);
        }
        const details = document.createElement('div');
        details.className = 'service-public-details p-8';
        const heading = document.createElement('div');
        heading.className = 'flex justify-between items-start mb-4';
        const title = document.createElement('h4');
        const titleButton = document.createElement('button');
        titleButton.type = 'button';
        titleButton.className = 'service-public-title text-2xl font-serif text-charcoal';
        titleButton.textContent = s.title;
        titleButton.setAttribute('aria-label', `Explore ${s.title} project photos`);
        titleButton.addEventListener('click', openAlbum);
        title.append(titleButton);
        const icon = document.createElement('i');
        icon.setAttribute('data-lucide', SERVICE_ICONS.includes(s.icon) ? s.icon : 'grid');
        icon.className = 'w-6 h-6 text-copper';
        heading.append(title, icon);
        const description = document.createElement('p');
        description.className = 'text-stone-500 text-sm leading-relaxed mb-6';
        description.textContent = s.description;
        const actions = document.createElement('div');
        actions.className = 'service-public-actions';
        const gallery = document.createElement('button');
        gallery.type = 'button';
        gallery.className = 'service-public-gallery-link';
        gallery.textContent = photos.length
            ? `View ${photos.length} project ${photos.length === 1 ? 'photo' : 'photos'}`
            : 'Explore this service';
        gallery.addEventListener('click', openAlbum);
        const inquire = document.createElement('button');
        inquire.type = 'button';
        inquire.className = 'text-xs font-bold uppercase tracking-widest text-copper border-b-2 border-copper/20 hover:border-copper transition-all pb-1';
        inquire.textContent = 'Inquire Now';
        inquire.addEventListener('click', () => window.openModal());
        actions.append(gallery, inquire);
        details.append(heading, description, actions);
        card.append(imageButton, details);
        grid.appendChild(card);
    });
    window.lucide?.createIcons();
}

function servicePhotos(service) {
    if (Array.isArray(service.photos)) return service.photos;
    return service.image ? [{ id: 'cover-photo', url: service.image, caption: '' }] : [];
}

function openServiceGallery(service) {
    const dialog = document.getElementById('service-gallery-dialog');
    const grid = document.getElementById('service-gallery-grid');
    const photos = servicePhotos(service);
    document.getElementById('service-gallery-title').textContent = `${service.title} Projects`;
    document.getElementById('service-gallery-description').textContent = service.description;
    grid.replaceChildren();
    if (!photos.length) {
        const empty = document.createElement('p');
        empty.className = 'service-gallery-empty';
        empty.textContent = 'Project photos are coming soon. Contact us to talk about this service.';
        grid.append(empty);
    } else {
        photos.forEach((photo, index) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'service-gallery-photo';
            const image = new Image();
            image.src = photo.url;
            image.alt = photo.caption || `${service.title} project ${index + 1}`;
            image.loading = 'lazy';
            const caption = document.createElement('span');
            caption.textContent = photo.caption || `Project ${index + 1}`;
            button.append(image, caption);
            button.addEventListener('click', () => openLightbox(photos, index));
            grid.append(button);
        });
    }
    if (!dialog.open) dialog.showModal();
}

function renderServiceOptions(services, mode = currentMode) {
    const select = document.getElementById('quote-service');
    if (!select) return;
    select.replaceChildren();
    if (!services.length) {
        const option = document.createElement('option');
        option.value = mode === 'commercial' ? 'Commercial project' : 'Residential project';
        option.textContent = option.value;
        select.append(option);
        select.disabled = false;
        return;
    }
    select.disabled = false;
    for (const service of services) {
        const option = document.createElement('option');
        option.value = service.title;
        option.textContent = service.title;
        select.append(option);
    }
}

function renderGallery(items) {
    const grid = document.getElementById('gallery-grid');
    if (!grid) return;
    grid.innerHTML = '';

    items.forEach((item, index) => {
        const div = document.createElement('button');
        div.type = 'button';
        div.className = 'gallery-item overflow-hidden rounded-lg cursor-pointer bg-stone-800 aspect-square group relative';
        div.setAttribute('aria-label', `View ${item.title || `project photo ${index + 1}`} full size`);
        const image = new Image();
        image.src = item.url; image.alt = item.title; image.loading = 'lazy';
        image.className = 'w-full h-full object-cover transition-all duration-500 group-hover:scale-110 group-hover:opacity-60';
        const zoom = document.createElement('span');
        zoom.className = 'gallery-zoom-icon';
        zoom.setAttribute('aria-hidden', 'true');
        zoom.innerHTML = '<i data-lucide="maximize" class="text-white w-6 h-6"></i>';
        div.append(image, zoom);
        div.addEventListener('click', () => openLightbox(items, index));
        grid.appendChild(div);
    });
    window.lucide?.createIcons();
}

function updateLightbox() {
    const item = lightboxItems[lightboxIndex];
    if (!item) return;
    const lb = document.getElementById('lightbox');
    const img = document.getElementById('lightbox-img');
    img.src = item.url;
    img.alt = item.caption || item.title || `Project photo ${lightboxIndex + 1}`;
    document.getElementById('lightbox-caption').textContent = item.caption || item.title || '';
    document.getElementById('lightbox-count').textContent = lightboxItems.length > 1
        ? `${lightboxIndex + 1} of ${lightboxItems.length}`
        : '';
    document.getElementById('lightbox-prev').hidden = lightboxItems.length < 2;
    document.getElementById('lightbox-next').hidden = lightboxItems.length < 2;
    if (lb.open && window.gsap && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        gsap.fromTo(img, { scale: 0.97, opacity: 0.7 }, { scale: 1, opacity: 1, duration: 0.2 });
    }
}

window.openLightbox = function(items, index = 0) {
    const lb = document.getElementById('lightbox');
    lightboxItems = Array.isArray(items) ? items : [{ url: items, title: 'Project photo', caption: '' }];
    lightboxIndex = Math.max(0, Math.min(index, lightboxItems.length - 1));
    updateLightbox();
    if (!lb.open) lb.showModal();
};

window.closeLightbox = function() {
    const lb = document.getElementById('lightbox');
    if (lb.open) lb.close();
};

document.getElementById('close-service-gallery').addEventListener('click', () => {
    document.getElementById('service-gallery-dialog').close();
});
for (const [id, direction] of [['lightbox-prev', -1], ['lightbox-next', 1]]) {
    document.getElementById(id).addEventListener('click', () => {
        if (lightboxItems.length < 2) return;
        lightboxIndex = (lightboxIndex + direction + lightboxItems.length) % lightboxItems.length;
        updateLightbox();
    });
}
document.getElementById('lightbox-close').addEventListener('click', window.closeLightbox);
document.getElementById('lightbox').addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' && lightboxItems.length > 1) {
        event.preventDefault();
        lightboxIndex = (lightboxIndex - 1 + lightboxItems.length) % lightboxItems.length;
        updateLightbox();
    } else if (event.key === 'ArrowRight' && lightboxItems.length > 1) {
        event.preventDefault();
        lightboxIndex = (lightboxIndex + 1) % lightboxItems.length;
        updateLightbox();
    }
});
document.getElementById('service-gallery-dialog').addEventListener('click', event => {
    if (event.target === event.currentTarget) event.currentTarget.close();
});
document.getElementById('lightbox').addEventListener('click', event => {
    if (event.target === event.currentTarget) window.closeLightbox();
});

function getFallbackServices() {
    return [
        {
            title: "Pavers",
            icon: "grid",
            image: "https://r2-bucket.flowith.net/f/a278782335dffd8f/586458427_122113877895012245_2767165309102723694_n.jpg",
            description: "Precision-laid stone and brick pavers for driveways, walkways, and patios. Designed to withstand Phoenix heat while adding timeless value."
        },
        {
            title: "Artificial Turf",
            icon: "sprout",
            image: "https://r2-bucket.flowith.net/f/a017fddb66dbc203/559247616_122107584597012245_8187667375546942289_n.jpg",
            description: "High-grade synthetic grass that stays lush and green year-round without the maintenance or water costs. Perfect for families and pets."
        },
        {
            title: "Gravel",
            icon: "mountain",
            image: "https://r2-bucket.flowith.net/f/5a498135cbe6bcc4/586638354_122113878093012245_3861257617622704747_n.jpg",
            description: "Professional desert-scaping using premium Arizona river rock and decorative gravel. Clean, modern, and efficient xeriscaping."
        },
        {
            title: "Irrigation",
            icon: "droplets",
            image: "https://r2-bucket.flowith.net/f/5e5c0e6271c2e18d/image0.jpeg",
            description: "State-of-the-art drip systems and smart timers. We ensure your desert plants thrive while minimizing water waste."
        },
        {
            title: "Custom Designs",
            icon: "pen-tool",
            image: "https://r2-bucket.flowith.net/f/9f8fc9e0aef57e75/d6a5be2ce50ee4074fc4febcb4a067cb.jpg",
            description: "Custom outdoor living spaces built from start to finish. We create functional, clean backyard environments designed for everyday living."
        }
    ];
}

function getFallbackGallery() {
    return [
        { url: "https://r2-bucket.flowith.net/f/f8be9ee56cd17ed1/ac23cded8570c19a68cc3b88d13b6245.jpg", title: "Project Alpha" },
        { url: "https://r2-bucket.flowith.net/f/9f8fc9e0aef57e75/d6a5be2ce50ee4074fc4febcb4a067cb.jpg", title: "Project Beta" },
        { url: "https://r2-bucket.flowith.net/f/75cd91d416b39239/2d6e3b1dbb5674adc751738d03d98414.jpg", title: "Project Gamma" },
        { url: "https://r2-bucket.flowith.net/f/5e5c0e6271c2e18d/image0.jpeg", title: "Project Delta" },
        { url: "https://r2-bucket.flowith.net/f/5a498135cbe6bcc4/586638354_122113878093012245_3861257617622704747_n.jpg", title: "Project Epsilon" }
    ];
}
