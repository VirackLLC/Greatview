// Progressive accessibility behavior; no provider, account, or content writes.
const header = document.getElementById('main-header');
if (header && 'ResizeObserver' in window) {
  new ResizeObserver(() => {
    document.documentElement.style.setProperty('--header-height', `${header.offsetHeight}px`);
  }).observe(header);
}

const menuToggle = document.getElementById('mobile-menu-toggle');
const navigation = document.getElementById('primary-navigation');
if (header && menuToggle && navigation) {
  const mobileHeader = window.matchMedia('(max-width: 900px)');
  const isMenuOpen = () => menuToggle.getAttribute('aria-expanded') === 'true';
  const closeMenu = (restoreFocus = false) => {
    header.removeAttribute('data-menu-open');
    menuToggle.setAttribute('aria-expanded', 'false');
    menuToggle.setAttribute('aria-label', 'Open navigation menu');
    if (restoreFocus) menuToggle.focus({ preventScroll: true });
  };
  menuToggle.addEventListener('click', () => {
    if (!mobileHeader.matches) return;
    if (isMenuOpen()) return closeMenu();
    header.setAttribute('data-menu-open', '');
    menuToggle.setAttribute('aria-expanded', 'true');
    menuToggle.setAttribute('aria-label', 'Close navigation menu');
    navigation.querySelector('a:not([hidden])')?.focus({ preventScroll: true });
  });
  navigation.addEventListener('click', event => {
    if (event.target.closest('a')) closeMenu();
  });
  document.getElementById('header-quote')?.addEventListener('click', () => closeMenu());
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && isMenuOpen()) {
      event.preventDefault();
      closeMenu(true);
    }
  });
  document.addEventListener('pointerdown', event => {
    if (!header.contains(event.target)) closeMenu();
  });
  document.addEventListener('focusin', event => {
    if (!header.contains(event.target)) closeMenu();
  });
  mobileHeader.addEventListener('change', () => {
    const active = document.activeElement;
    closeMenu(mobileHeader.matches && navigation.contains(active));
    if (!mobileHeader.matches && active === menuToggle) {
      navigation.querySelector('a:not([hidden])')?.focus({ preventScroll: true });
    }
  });
}

let pointerFocus = false;
document.addEventListener('pointerdown', () => { pointerFocus = true; }, true);
document.addEventListener('keydown', () => { pointerFocus = false; }, true);
document.addEventListener('focusin', event => {
  if (pointerFocus) return;
  const target = event.target;
  if (!(target instanceof HTMLElement) || target.closest('dialog, .skip-link')) return;
  const bounds = target.getBoundingClientRect();
  const top = header?.getBoundingClientRect().bottom || 0;
  const sticky = document.getElementById('sticky-cta');
  const bottom = sticky && !sticky.hidden && sticky.getClientRects().length ? sticky.getBoundingClientRect().top - 12 : innerHeight - 12;
  if (bounds.top < top + 12 || bounds.bottom > bottom) {
    target.scrollIntoView({ block: 'center', behavior: 'instant' });
  }
});
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('[data-lucide]').forEach(icon => icon.setAttribute('aria-hidden', 'true'));
});
