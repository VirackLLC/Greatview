// Progressive accessibility behavior; no provider, account, or content writes.
const header = document.getElementById('main-header');
if (header && 'ResizeObserver' in window) {
  new ResizeObserver(() => {
    document.documentElement.style.setProperty('--header-height', `${header.offsetHeight}px`);
  }).observe(header);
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
