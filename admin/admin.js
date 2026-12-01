import { createClient } from '@supabase/supabase-js';
import { MAX_SERVICES, MAX_SERVICE_TITLE_LENGTH, MAX_SERVICE_DESCRIPTION_LENGTH, MAX_SERVICE_PHOTO_CAPTION_LENGTH, SERVICE_ICONS, initialServiceArea, normalizeServices, validateServices, validateLicense, validateServiceArea, movePhoto, moveService, moveServicePhoto, setServiceCover, removeServicePhoto, removePhoto } from '../shared/content.mjs';
import { optimizePhoto } from './photos.js';
import { renderWebsiteEditor, drawLogo, drawSections, normalizeContent, validateWebsiteSnapshot, sendPreview } from './website-editor.js';
import { changedAreas, publishErrorMessage } from '../shared/website-editor.mjs';
import { defaultLegalPages } from '../shared/legal-pages.mjs';
import { defaultCommercial, normalizeCommercial, validateCommercial, commercialLaunchIssues, COMMERCIAL_REFERENCE } from '../shared/commercial.mjs';
import { publicationVisibilityWarnings, updateSectionVisibility } from './section-visibility.js';

const $ = id => document.getElementById(id);
let client, user, content, savedContent, publishedContent, version, draftVersion, draftBaseVersion, selected, uploadTarget, draggedId, draggedServiceId, expandedServices = new Set(), originalServices = [];
let persistentDraft = false;
let busy = false, dirty = false, authGeneration = 0, recoveryMode = false;
let isOwner = false, openingSessionId = null, passwordFlow = null;
const clone = value => JSON.parse(JSON.stringify(value));
const disabledStates = new WeakMap();
let editingMode = 'residential';
function editingContent() {
  if (editingMode === 'commercial') {
    if (content.commercial === undefined) content.commercial = defaultCommercial();
    return content.commercial;
  }
  return content;
}
function preview() { if (content) sendPreview($('website-preview'), content, editingMode); }
function drawViewEditor() {
  const active = editingContent();
  $('editor').dataset.editingView = editingMode;
  for (const mode of ['residential', 'commercial']) {
    $(`edit-${mode}`).setAttribute('aria-pressed', String(editingMode === mode));
  }
  renderWebsiteEditor(active.website, () => markDirty(), { commercial: editingMode === 'commercial' });
  drawSections(active.website, () => markDirty());
  for (const label of ['brand-title', 'contact-title', 'legal-pages-title']) {
    $(label).closest('section').hidden = editingMode === 'commercial';
  }
  $('commercial-photo-details').hidden = editingMode !== 'commercial';
  $('commercial-hero-alt').value = editingMode === 'commercial' ? active.heroAlt : '';
  $('commercial-reference-photo').hidden = editingMode !== 'commercial' || !!active.hero;
  if (editingMode === 'commercial' && !active.hero) $('commercial-reference-photo').src = COMMERCIAL_REFERENCE;
  updateCommercialStatus();
}
function updateCommercialStatus() {
  const value = content?.commercial;
  $('show-commercial').checked = value?.enabled === true;
  const live = publishedContent?.commercial?.enabled === true;
  $('commercial-live-status').textContent = live ? 'Live' : 'Hidden';
  const issues = commercialLaunchIssues(value || defaultCommercial());
  $('commercial-launch-help').textContent = issues.length
    ? issues.join(' ') : 'Commercial photos are ready. Save a draft or publish when ready.';
  $('commercial-pending-status').textContent = Boolean(value?.enabled) === live ? '' :
    `${value?.enabled ? 'Show' : 'Hide'} Commercial is selected in your working copy. Publish changes to update the live website.`;
}
for (const mode of ['residential', 'commercial']) {
  $(`edit-${mode}`).addEventListener('click', () => {
    if (busy || !content) return;
    editingMode = mode; expandedServices.clear(); selected = uploadTarget = draggedId = draggedServiceId = null;
    $('photo-dialog').close();
    drawViewEditor(); render(); markDirty();
  });
}
$('show-commercial').addEventListener('change', () => {
  if (busy || !content) return;
  if (content.commercial === undefined) content.commercial = defaultCommercial();
  const enabled = $('show-commercial').checked;
  const issues = commercialLaunchIssues(content.commercial);
  if (enabled && issues.length) {
    $('show-commercial').checked = false;
    message('editor-status', issues.join(' '), true);
    updateCommercialStatus(); return;
  }
  content.commercial.enabled = enabled;
  markDirty();
});
$('commercial-hero-alt').addEventListener('input', () => {
  if (editingMode !== 'commercial' || busy) return;
  editingContent().heroAlt = $('commercial-hero-alt').value;
  markDirty();
});

function message(id, text, error = false) {
  $(id).setAttribute('role', error ? 'alert' : 'status');
  $(id).setAttribute('aria-live', error ? 'assertive' : 'polite');
  $(id).textContent = text;
  $(id).classList.toggle('error', error);
}
let pointerFocus = false;
document.addEventListener('pointerdown', () => { pointerFocus = true; }, true);
document.addEventListener('keydown', () => { pointerFocus = false; }, true);
document.addEventListener('focusin', event => {
  // Do not move the page beneath a mouse/touch drag. This guard is for keyboard focus.
  if (pointerFocus) return;
  const target = event.target;
  if (!(target instanceof HTMLElement) || !target.matches('a,button,input,textarea,select,[tabindex="0"]') ||
      target.closest('dialog, .save-bar')) return;
  const bar = $('save-bar');
  if (!bar || bar.closest('[hidden]')) return;
  const barBounds = bar.getBoundingClientRect();
  const bounds = target.getBoundingClientRect();
  if (barBounds.top > 0 && barBounds.top < innerHeight && bounds.bottom > barBounds.top) {
    target.scrollIntoView({ block: 'center', behavior: 'instant' });
  }
});
function markDirty() {
  dirty = JSON.stringify(content) !== JSON.stringify(savedContent);
  const unpublished = content && publishedContent && JSON.stringify(content) !== JSON.stringify(publishedContent);
  $('save-summary').textContent = dirty
    ? 'Unsaved edits are on this device. Save draft to keep them privately.'
    : unpublished ? 'Your live website has not changed.'
      : 'Your live website is up to date.';
  $('draft-status').textContent = dirty ? 'Unsaved on this device'
    : persistentDraft ? 'Saved privately'
      : 'No private draft';
  $('save-draft').disabled = !dirty || busy;
  $('save').disabled = !unpublished || busy;
  $('discard').disabled = (!dirty && !persistentDraft) || busy;
  if (content) {
    updateSectionVisibility(editingContent(), editingMode, () => {
      drawSections(editingContent().website, () => markDirty());
      markDirty();
    });
    preview(); updateCommercialStatus();
  }
}
function setBusy(value) {
  busy = value;
  // Freeze editing during uploads/publish so changes cannot be overwritten by an in-flight save.
  for (const container of [$('editor'), $('photo-dialog')]) {
    container.querySelectorAll('button, input, textarea, select').forEach(element => {
      if (value) { disabledStates.set(element, element.disabled); element.disabled = true; }
      else if (disabledStates.has(element)) { element.disabled = disabledStates.get(element); disabledStates.delete(element); }
    });
  }
  if (content) markDirty();
  $('save').textContent = value ? 'Please wait…' : 'Publish changes';
  $('save-draft').textContent = value ? 'Please wait…' : 'Save draft';
}
function showPanel(id) {
  for (const panel of ['login-panel', 'password-recovery-panel', 'setup-panel', 'editor', 'loading-status']) $(panel).hidden = panel !== id;
  const heading = $(id).querySelector('h1, h2');
  if (heading) { heading.tabIndex = -1; heading.focus(); }
}
function showPasswordPanel(flow) {
  passwordFlow = flow;
  $('password-recovery-intro').textContent = flow === 'initial'
    ? 'This is your first sign-in. Choose a private password before continuing.'
    : 'Use a strong password you do not use on another website.';
  $('cancel-password-change').hidden = flow !== 'manual';
  showPanel('password-recovery-panel');
}

async function start() {
  try {
    const response = await fetch('/api/config', { cache: 'no-store' });
    if (!response.ok) { showPanel('setup-panel'); return; }
    const config = await response.json();
    const originalResponse = await fetch('/data.json', { cache: 'force-cache' });
    if (!originalResponse.ok) throw new Error('Website content is unavailable.');
    originalServices = (await originalResponse.json()).services;
    recoveryMode = new URLSearchParams(location.search).get('recover') === '1' ||
      new URLSearchParams(location.hash.slice(1)).get('type') === 'recovery';
    client = createClient(config.url, config.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    client.auth.onAuthStateChange((event, session) => {
      // Avoid invoking another auth operation synchronously inside Supabase's auth lock.
      if (event === 'SIGNED_OUT') {
        authGeneration++;
        user = content = savedContent = null; dirty = false;
        isOwner = false; openingSessionId = null; passwordFlow = null;
        $('photo-dialog').close();
        $('main-photos').replaceChildren(); $('services-list').replaceChildren(); $('gallery-photos').replaceChildren(); $('featured-photos').replaceChildren();
        $('license-form').reset(); $('service-area-form').reset();
        recoveryMode = false;
        showPanel('login-panel');
      }
      if (event === 'PASSWORD_RECOVERY') {
        recoveryMode = true;
        showPasswordPanel('recovery');
      }
      if (event === 'SIGNED_IN' && !user) setTimeout(() => { if (!recoveryMode) openEditor(session); }, 0);
    });
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    if (recoveryMode) showPasswordPanel('recovery');
    else if (data.session) await openEditor(data.session);
    else showPanel('login-panel');
  } catch {
    showPanel('setup-panel');
  }
}

async function openEditor(session) {
  if (!session || user || openingSessionId === session.user.id) return;
  openingSessionId = session.user.id;
  const generation = ++authGeneration;
  try {
    const { data: hasAccess, error: accessError } = await client.rpc('has_site_access');
    if (accessError || hasAccess !== true) throw new Error('This account does not have edit access.');
    const { data: needsPasswordChange, error: passwordError } = await client.rpc('needs_password_change');
    if (passwordError) throw new Error('Your account setup could not be checked. Please try again.');
    if (needsPasswordChange === true) {
      showPasswordPanel('initial');
      return;
    }
    const { data: allowed, error: ownerError } = await client.rpc('can_edit_site');
    if (ownerError || allowed !== true) throw new Error('This account does not have edit access.');
    const { data: ownerStatus, error: roleError } = await client.rpc('is_site_owner');
    if (roleError || typeof ownerStatus !== 'boolean') throw new Error('Your account access could not be checked. Please try again.');
    let temporaryEditorActive = false;
    if (ownerStatus) {
      const { data, error } = await client.rpc('temporary_editor_active');
      if (error || typeof data !== 'boolean') throw new Error('Temporary access could not be checked. Please try again.');
      temporaryEditorActive = data;
    }
    const { data, error } = await client.from('site_content').select('content,version').eq('id', 1).single();
    if (error || !data) throw new Error('Your owner tools need to be connected. Please contact the person who set up your website.');
    const { data: draft, error: draftError } = await client.rpc('get_site_draft');
    if (draftError || !draft || typeof draft.version !== 'number') {
      throw new Error(publishErrorMessage(draftError || { code: 'PGRST202' }));
    }
    if (generation !== authGeneration) return;
    user = session.user;
    isOwner = ownerStatus;
    publishedContent = {
      ...clone(data.content),
      services: normalizeServices(data.content.services, originalServices),
      serviceArea: data.content.serviceArea ?? initialServiceArea()
    };
    publishedContent.website = normalizeContent(publishedContent).website;
    version = data.version;
    draftVersion = draft.version;
    draftBaseVersion = draft.base_version ?? null;
    persistentDraft = draft.content != null;
    content = draft.content ? {
      ...clone(draft.content),
      services: normalizeServices(draft.content.services, originalServices),
      serviceArea: draft.content.serviceArea ?? initialServiceArea()
    } : clone(publishedContent);
    content.website = normalizeContent(content).website;
    savedContent = clone(content);
    $('account-role').textContent = isOwner ? 'Permanent owner' : 'Temporary editor';
    $('account-description').textContent = isOwner
      ? 'You can manage the website and remove temporary editing access.'
      : 'You have full editing access to photos and business details.';
    $('owner-access-controls').hidden = !isOwner;
    if (isOwner) {
      $('temporary-editor-status').textContent = temporaryEditorActive
        ? 'A temporary editor can currently update the website.'
        : 'No temporary editor currently has website access.';
      $('remove-temporary-editor').hidden = !temporaryEditorActive;
    }
    editingMode = 'residential';
    render(); renderServiceArea(); renderLicense();
    drawViewEditor();
    markDirty();
    showPanel('editor');
  } catch (error) {
    showPanel('login-panel');
    message('login-status', `${error.message} Your published website is unchanged. Reload the page to try again.`, true);
  } finally {
    if (openingSessionId === session.user.id) openingSessionId = null;
  }
}

$('login-form').addEventListener('submit', async event => {
  event.preventDefault();
  $('sign-in').disabled = true;
  message('login-status', 'Checking your sign-in…');
  try {
    const { error } = await client.auth.signInWithPassword({
      email: $('email').value.trim(),
      password: $('password').value
    });
    if (error) throw error;
    $('password').value = '';
    message('login-status', '');
  } catch {
    message('login-status', 'That email and password could not be verified. Check them and try again.', true);
  } finally { $('sign-in').disabled = false; }
});

$('request-password-reset').addEventListener('click', async () => {
  const email = $('email').value.trim();
  if (!email) {
    $('email').focus();
    message('login-status', 'Enter your email address first, then choose “Forgot your password?”.', true);
    return;
  }
  const button = $('request-password-reset');
  button.disabled = true;
  message('login-status', 'Requesting a password reset…');
  try {
    const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/admin?recover=1` });
    if (error) throw error;
    message('login-status', 'If that email has an invited account, a password-reset link will arrive shortly.');
  } catch {
    message('login-status', 'We could not request a reset right now. Please try again in a minute.', true);
  } finally { button.disabled = false; }
});

$('password-recovery-form').addEventListener('submit', async event => {
  event.preventDefault();
  const flow = passwordFlow || 'recovery';
  const password = $('new-password').value;
  if (password !== $('confirm-password').value) {
    message('password-recovery-status', 'Those passwords do not match.', true);
    $('confirm-password').focus();
    return;
  }
  if (password.length < 12) {
    message('password-recovery-status', 'Use at least 12 characters for your new password.', true);
    $('new-password').focus();
    return;
  }
  const button = $('save-password');
  button.disabled = true;
  try {
    const { error } = await client.auth.updateUser({ password });
    if (error) throw error;
    $('password-recovery-form').reset();
    if (flow !== 'manual') {
      const { data: completed, error: setupError } = await client.rpc('complete_password_setup');
      if (setupError) throw setupError;
      if (flow === 'initial' && completed !== true) throw new Error('This account could not finish its setup.');
    }
    if (flow === 'manual') {
      passwordFlow = null;
      showPanel('editor');
      message('editor-status', 'Your password has been updated.');
      return;
    }
    recoveryMode = false;
    history.replaceState(null, '', location.pathname);
    const { data, error: sessionError } = await client.auth.getSession();
    if (sessionError || !data.session) throw new Error('Please sign in with your new password.');
    user = null;
    passwordFlow = null;
    await openEditor(data.session);
    if (user) message('editor-status', flow === 'initial' ? 'Your new password is ready.' : 'Your password has been updated.');
  } catch (error) {
    const text = error.message === 'Please sign in with your new password.'
      ? error.message
      : error.message === 'This account could not finish its setup.'
        ? error.message
        : 'We could not update your password. Please check the new password and try again.';
    message('password-recovery-status', text, true);
  } finally { button.disabled = false; }
});
$('change-password').addEventListener('click', () => {
  if (!user || busy) return;
  showPasswordPanel('manual');
  $('new-password').focus();
});
$('cancel-password-change').addEventListener('click', () => {
  if (passwordFlow !== 'manual' || !user) return;
  $('password-recovery-form').reset();
  message('password-recovery-status', '');
  passwordFlow = null;
  showPanel('editor');
});
$('remove-temporary-editor').addEventListener('click', async () => {
  if (!isOwner || busy) return;
  if (!confirm('Remove the temporary editor’s website access? They will no longer be able to save changes or upload photos. Your access and published website stay unchanged.')) return;
  const button = $('remove-temporary-editor');
  button.disabled = true;
  message('account-status', 'Removing temporary website access…');
  try {
    const { data: removed, error } = await client.rpc('remove_temporary_editor');
    if (error) throw error;
    button.hidden = true;
    $('temporary-editor-status').textContent = removed
      ? 'The temporary editor can no longer update the website. Your access and published content are unchanged.'
      : 'No temporary editor currently has website access.';
    message('account-status', '');
  } catch {
    message('account-status', 'We could not remove access right now. Please try again.', true);
  } finally {
    button.disabled = false;
  }
});
$('logout').addEventListener('click', async () => {
  if (dirty && !confirm('Leave without saving your changes?')) return;
  const { error } = await client.auth.signOut();
  if (error) message('editor-status', 'Could not log out. Please try again.', true);
  else { $('login-form').reset(); message('login-status', 'You are logged out.'); }
});

function photoUrl(section, key, photoId = null) {
  const content = editingContent();
  if (section === 'gallery') return content.gallery.find(photo => photo.id === key)?.url;
  if (section === 'services') return content.services.find(service => service.id === key)?.image;
  if (section === 'service-photos') return content.services.find(service => service.id === key)?.photos.find(photo => photo.id === photoId)?.url;
  return content[section];
}
function setPhoto(section, key, url, photoId = null) {
  const content = editingContent();
  if (section === 'gallery') content.gallery.find(photo => photo.id === key).url = url;
  else if (section === 'services') {
    const service = content.services.find(item => item.id === key);
    if (service) service.image = url;
  } else if (section === 'service-photos') {
    const service = content.services.find(item => item.id === key);
    const photo = service?.photos.find(item => item.id === photoId);
    if (photo) {
      photo.url = url;
      if (service.coverPhotoId === photo.id) service.image = url;
    }
  }
  else content[section] = url;
}
function button(text, action, label = text) {
  const element = document.createElement('button');
  element.type = 'button'; element.textContent = text; element.setAttribute('aria-label', label);
  element.addEventListener('click', action);
  return element;
}
function photoCard(section, key, label) {
  const content = editingContent();
  const url = photoUrl(section, key);
  const card = document.createElement('article');
  card.className = 'photo-card';
  const preview = button('', () => url ? openPhoto(section, key, label) : chooseUpload({ section, key }), url ? `Edit ${label} photo` : `Add photo for ${label}`);
  preview.className = 'photo-preview';
  if (url) {
    const image = new Image(); image.src = url; image.alt = label; image.loading = 'lazy';
    preview.append(image);
  } else {
    preview.classList.add('empty-photo');
    preview.textContent = 'Add photo';
  }
  const info = document.createElement('div'); info.className = 'photo-info';
  const title = document.createElement('p'); title.className = 'photo-label'; title.textContent = label; info.append(title);
  if (url && (url === content.hero || url === content.featured)) {
    const badge = document.createElement('span'); badge.className = 'photo-badge';
    badge.textContent = [url === content.hero ? 'Cover' : '', url === content.featured ? 'Featured' : ''].filter(Boolean).join(' · ');
    info.append(badge);
  }
  const actions = document.createElement('div'); actions.className = 'photo-actions';
  actions.append(button(url ? 'Edit Photo' : 'Add Photo', () => url ? openPhoto(section, key, label) : chooseUpload({ section, key })));
  if (section === 'gallery') {
    const i = content.gallery.findIndex(photo => photo.id === key);
    const move = direction => {
      if (busy || !movePhoto(content.gallery, key, direction)) return;
      render(); markDirty(); message('editor-status', `Photo moved to position ${i + direction + 1}.`);
      document.querySelector(`[data-photo-id="${key}"] .photo-preview`)?.focus();
    };
    const earlier = button('←', () => move(-1), `Move ${label} earlier`);
    const later = button('→', () => move(1), `Move ${label} later`);
    earlier.disabled = i === 0; later.disabled = i === content.gallery.length - 1;
    actions.append(earlier, later);
    card.dataset.photoId = key;
    // Mouse drag, with large keyboard/touch move buttons for phones and assistive technology.
    card.draggable = true;
    card.addEventListener('dragstart', event => {
      if (busy) { event.preventDefault(); return; }
      draggedId = key; event.dataTransfer.setData('text/plain', key); event.dataTransfer.effectAllowed = 'move'; card.classList.add('dragging');
    });
    card.addEventListener('dragover', event => { if (!busy && draggedId) { event.preventDefault(); card.classList.add('drop-target'); } });
    card.addEventListener('dragleave', () => card.classList.remove('drop-target'));
    card.addEventListener('dragend', () => { draggedId = null; card.classList.remove('dragging'); document.querySelectorAll('.drop-target').forEach(node => node.classList.remove('drop-target')); });
    card.addEventListener('drop', event => {
      event.preventDefault();
      if (busy || !draggedId || draggedId === key) return;
      const from = content.gallery.findIndex(photo => photo.id === draggedId);
      const to = content.gallery.findIndex(photo => photo.id === key);
      if (from < 0 || to < 0) return;
      content.gallery.splice(to, 0, content.gallery.splice(from, 1)[0]);
      draggedId = null; render(); markDirty(); message('editor-status', 'Photo order updated. Save a draft or publish when ready.');
    });
  }
  card.append(preview, info, actions);
  return card;
}
function serviceAdminCard(service, index) {
  const content = editingContent();
  const card = document.createElement('article');
  card.className = 'service-admin-card';
  card.dataset.serviceId = service.id;
  const expanded = expandedServices.has(service.id);
  const label = service.title.trim() || `Service ${index + 1}`;
  const summary = document.createElement('div');
  summary.className = 'service-card-summary';

  const summaryButton = button('', () => toggleEditor(), `Edit ${label}`);
  summaryButton.removeAttribute('aria-label');
  summaryButton.className = 'service-summary-button';
  summaryButton.setAttribute('aria-expanded', String(expanded));
  summaryButton.setAttribute('aria-controls', `service-editor-${service.id}`);
  const cover = document.createElement('span');
  cover.className = 'service-summary-cover';
  if (service.image) {
    const image = new Image();
    image.src = service.image; image.alt = ''; image.loading = 'lazy';
    cover.append(image);
  } else {
    cover.textContent = 'Add cover';
    cover.classList.add('service-summary-cover-empty');
  }
  const summaryText = document.createElement('span');
  summaryText.className = 'service-summary-text';
  const name = document.createElement('strong');
  name.className = 'service-summary-name';
  name.textContent = label;
  const count = document.createElement('span');
  count.className = 'service-summary-count';
  count.textContent = `${service.photos.length} ${service.photos.length === 1 ? 'photo' : 'photos'}`;
  summaryText.append(name, count);
  summaryButton.append(cover, summaryText);

  const summaryActions = document.createElement('div');
  summaryActions.className = 'service-summary-actions';
  const editButton = button(expanded ? 'Close' : 'Edit', toggleEditor, `${expanded ? 'Close' : 'Edit'} ${label}`);
  editButton.className = 'service-edit-toggle';
  const moveEarlier = button('↑', () => move(-1), `Move ${label} earlier`);
  const moveLater = button('↓', () => move(1), `Move ${label} later`);
  moveEarlier.className = moveLater.className = 'service-move-button';
  moveEarlier.disabled = index === 0;
  moveLater.disabled = index === content.services.length - 1;
  summaryActions.append(moveEarlier, moveLater, editButton);
  summary.append(summaryButton, summaryActions);

  const dragHandle = document.createElement('span');
  dragHandle.className = 'service-drag-handle';
  dragHandle.textContent = '⠿';
  dragHandle.title = 'Drag to reorder services';
  dragHandle.setAttribute('aria-hidden', 'true');
  dragHandle.draggable = true;
  dragHandle.addEventListener('dragstart', event => {
    if (busy) { event.preventDefault(); return; }
    draggedServiceId = service.id;
    event.dataTransfer.setData('text/plain', service.id);
    event.dataTransfer.effectAllowed = 'move';
    card.classList.add('dragging');
  });
  dragHandle.addEventListener('dragend', () => { draggedServiceId = null; card.classList.remove('dragging', 'drop-target'); });
  card.addEventListener('dragover', event => {
    if (!busy && draggedServiceId && draggedServiceId !== service.id) { event.preventDefault(); card.classList.add('drop-target'); }
  });
  card.addEventListener('dragleave', event => {
    if (!card.contains(event.relatedTarget)) card.classList.remove('drop-target');
  });
  card.addEventListener('drop', event => {
    event.preventDefault();
    card.classList.remove('drop-target');
    if (busy || !draggedServiceId || draggedServiceId === service.id) return;
    const from = content.services.findIndex(item => item.id === draggedServiceId);
    const to = content.services.findIndex(item => item.id === service.id);
    if (from < 0 || to < 0) return;
    content.services.splice(to, 0, content.services.splice(from, 1)[0]);
    draggedServiceId = null;
    renderServices(); markDirty();
    message('editor-status', 'Service order updated. Save a draft or publish when ready.');
  });
  summary.prepend(dragHandle);

  const editor = document.createElement('div');
  editor.id = `service-editor-${service.id}`;
  editor.className = 'service-card-editor';
  editor.hidden = !expanded;

  const nameField = document.createElement('div');
  nameField.className = 'field-group';
  const nameId = `service-name-${service.id}`;
  const nameLabel = document.createElement('label');
  nameLabel.htmlFor = nameId;
  nameLabel.textContent = 'Service Name';
  const nameInput = document.createElement('input');
  nameInput.id = nameId;
  nameInput.className = 'service-name-input';
  nameInput.type = 'text';
  nameInput.maxLength = MAX_SERVICE_TITLE_LENGTH;
  nameInput.required = true;
  nameInput.placeholder = 'For example, Patio Pavers';
  nameInput.value = service.title;
  nameInput.addEventListener('input', () => {
    service.title = nameInput.value;
    name.textContent = service.title.trim() || `Service ${index + 1}`;
    editButton.setAttribute('aria-label', `Edit ${name.textContent}`);
    markDirty();
  });
  nameField.append(nameLabel, nameInput);

  const descriptionField = document.createElement('div');
  descriptionField.className = 'field-group service-description-field';
  const descriptionId = `service-description-${service.id}`;
  const descriptionLabel = document.createElement('label');
  descriptionLabel.htmlFor = descriptionId;
  descriptionLabel.textContent = 'What We Do';
  const descriptionInput = document.createElement('textarea');
  descriptionInput.id = descriptionId;
  descriptionInput.className = 'service-description-input';
  descriptionInput.rows = 3;
  descriptionInput.maxLength = MAX_SERVICE_DESCRIPTION_LENGTH;
  descriptionInput.required = true;
  descriptionInput.placeholder = 'Describe this service in a few sentences';
  descriptionInput.value = service.description;
  descriptionInput.addEventListener('input', () => {
    service.description = descriptionInput.value;
    descriptionInput.style.height = 'auto';
    descriptionInput.style.height = `${descriptionInput.scrollHeight}px`;
    markDirty();
  });
  descriptionField.append(descriptionLabel, descriptionInput);
  requestAnimationFrame(() => {
    descriptionInput.style.height = 'auto';
    descriptionInput.style.height = `${descriptionInput.scrollHeight}px`;
  });

  const album = document.createElement('section');
  album.className = 'service-album';
  album.setAttribute('aria-labelledby', `service-album-title-${service.id}`);
  const albumHeading = document.createElement('div');
  albumHeading.className = 'service-album-heading';
  const albumTitle = document.createElement('div');
  const albumTitleText = document.createElement('h3');
  albumTitleText.id = `service-album-title-${service.id}`;
  albumTitleText.textContent = 'Project photos';
  const albumHint = document.createElement('p');
  albumHint.textContent = 'Choose a cover, add captions, or change the order.';
  albumTitle.append(albumTitleText, albumHint);
  const addPhotos = button('＋ Add Photos', () => chooseUpload({ section: 'service-photos', key: service.id }), `Add photos to ${label}`);
  addPhotos.className = 'button button-secondary add-service-photos';
  addPhotos.disabled = busy;
  albumHeading.append(albumTitle, addPhotos);
  const uploadFeedback = document.createElement('div');
  uploadFeedback.className = 'service-upload-feedback';
  uploadFeedback.hidden = true;
  const uploadProgress = document.createElement('progress');
  uploadProgress.max = 100; uploadProgress.value = 0; uploadProgress.setAttribute('aria-label', `Uploading photos for ${label}`);
  const uploadStatus = document.createElement('span');
  uploadStatus.setAttribute('role', 'status');
  uploadFeedback.append(uploadProgress, uploadStatus);
  const albumGrid = document.createElement('div');
  albumGrid.className = 'service-photo-grid';
  albumGrid.setAttribute('aria-label', `${label} project photos`);
  albumGrid.setAttribute('role', 'group');
  albumGrid.append(...service.photos.map((photo, photoIndex) => servicePhotoCard(service, photo, photoIndex, index)));
  if (!service.photos.length) {
    const empty = document.createElement('p');
    empty.className = 'service-album-empty';
    empty.textContent = 'No project photos yet. Add a few photos to help customers picture your work.';
    albumGrid.append(empty);
  }
  album.append(albumHeading, uploadFeedback, albumGrid);

  const actions = document.createElement('div');
  actions.className = 'service-editor-actions';
  const cancel = button('Cancel', () => cancelService(service.id), `Cancel edits to ${label}`);
  cancel.className = 'button button-quiet';
  const remove = button('Delete service', () => {
    if (busy || !confirm(`Remove ${label} and its photos from the website? The uploaded photo files will remain safely stored.`)) return;
    content.services = content.services.filter(item => item.id !== service.id);
    expandedServices.delete(service.id);
    renderServices(); markDirty();
    message('editor-status', 'Service removed from your working copy. Save a draft or publish when ready.');
  }, `Delete service ${label}`);
  remove.className = 'button button-danger';
  actions.append(cancel, remove);

  editor.append(nameField, descriptionField, album, actions);
  card.append(summary, editor);
  return card;

  function toggleEditor() {
    if (expandedServices.has(service.id)) expandedServices.delete(service.id);
    else expandedServices.add(service.id);
    renderServices();
    if (expandedServices.has(service.id)) {
      document.querySelector(`#service-editor-${service.id} .service-name-input`)?.focus();
    } else document.querySelector(`[data-service-id="${service.id}"] .service-summary-button`)?.focus();
  }
  function move(direction) {
    if (busy || !moveService(content.services, service.id, direction)) return;
    renderServices(); markDirty();
    document.querySelector(`[data-service-id="${service.id}"] .service-summary-button`)?.focus();
    message('editor-status', 'Service order updated. Save a draft or publish when ready.');
  }
}

function servicePhotoCard(service, photo, photoIndex, serviceIndex) {
  const card = document.createElement('article');
  card.className = 'service-photo-card';
  card.dataset.servicePhotoId = photo.id;
  const imageButton = button('', () => openPhoto('service-photos', service.id, `${service.title || `Service ${serviceIndex + 1}`} photo ${photoIndex + 1}`, photo.id), `View full-size ${service.title} photo ${photoIndex + 1}`);
  imageButton.className = 'service-photo-thumbnail';
  const image = new Image();
  image.src = photo.url; image.alt = photo.caption || `${service.title} project photo ${photoIndex + 1}`; image.loading = 'lazy';
  imageButton.append(image);
  const coverBadge = document.createElement('span');
  coverBadge.className = 'service-photo-cover-badge';
  coverBadge.textContent = service.coverPhotoId === photo.id ? 'Cover photo' : '';
  if (coverBadge.textContent) imageButton.setAttribute('aria-label', `View full-size ${service.title} photo ${photoIndex + 1}, Cover photo`);
  imageButton.append(coverBadge);

  const captionLabel = document.createElement('label');
  captionLabel.className = 'visually-hidden';
  captionLabel.htmlFor = `service-caption-${service.id}-${photo.id}`;
  captionLabel.textContent = `Caption for ${service.title} photo ${photoIndex + 1}`;
  const caption = document.createElement('input');
  caption.id = captionLabel.htmlFor;
  caption.className = 'service-photo-caption';
  caption.type = 'text';
  caption.maxLength = MAX_SERVICE_PHOTO_CAPTION_LENGTH;
  caption.placeholder = 'Add a short caption';
  caption.value = photo.caption;
  caption.addEventListener('input', () => { photo.caption = caption.value; markDirty(); });

  const actions = document.createElement('div');
  actions.className = 'service-photo-actions';
  const cover = button(service.coverPhotoId === photo.id ? 'Cover' : 'Set cover', () => {
    if (busy || !setServiceCover(service, photo.id)) return;
    renderServices(); markDirty();
    message('editor-status', 'Cover photo selected. Save a draft or publish when ready.');
  }, `${service.coverPhotoId === photo.id ? 'Current cover photo' : `Use ${service.title} photo ${photoIndex + 1} as cover`}`);
  cover.disabled = service.coverPhotoId === photo.id;
  const earlier = button('←', () => move(-1), `Move ${service.title} photo ${photoIndex + 1} earlier`);
  const later = button('→', () => move(1), `Move ${service.title} photo ${photoIndex + 1} later`);
  earlier.disabled = photoIndex === 0;
  later.disabled = photoIndex === service.photos.length - 1;
  actions.append(cover, earlier, later);
  const remove = button('Remove photo', () => {
    if (busy || !confirm(`Remove this photo from ${service.title}? The uploaded file will remain safely stored.`)) return;
    removeServicePhoto(service, photo.id);
    renderServices(); markDirty();
    message('editor-status', 'Photo removed from your working copy. Save a draft or publish when ready.');
  }, `Remove photo ${photoIndex + 1} from ${service.title}`);
  remove.className = 'service-photo-remove';
  actions.append(remove);

  const dragHandle = document.createElement('span');
  dragHandle.className = 'service-photo-drag-handle';
  dragHandle.textContent = '⠿';
  dragHandle.title = 'Drag to reorder photos';
  dragHandle.setAttribute('aria-hidden', 'true');
  dragHandle.draggable = true;
  dragHandle.addEventListener('dragstart', event => {
    if (busy) { event.preventDefault(); return; }
    draggedId = `${service.id}:${photo.id}`;
    event.dataTransfer.setData('text/plain', draggedId);
    event.dataTransfer.effectAllowed = 'move';
    card.classList.add('dragging');
  });
  dragHandle.addEventListener('dragend', () => { draggedId = null; card.classList.remove('dragging', 'drop-target'); });
  card.addEventListener('dragover', event => {
    if (!busy && draggedId && draggedId !== `${service.id}:${photo.id}`) { event.preventDefault(); card.classList.add('drop-target'); }
  });
  card.addEventListener('dragleave', event => {
    if (!card.contains(event.relatedTarget)) card.classList.remove('drop-target');
  });
  card.addEventListener('drop', event => {
    event.preventDefault();
    card.classList.remove('drop-target');
    if (busy || !draggedId) return;
    const [fromServiceId, fromPhotoId] = draggedId.split(':');
    if (fromServiceId !== service.id || fromPhotoId === photo.id) return;
    const from = service.photos.findIndex(item => item.id === fromPhotoId);
    const to = service.photos.findIndex(item => item.id === photo.id);
    if (from < 0 || to < 0) return;
    service.photos.splice(to, 0, service.photos.splice(from, 1)[0]);
    draggedId = null; renderServices(); markDirty();
    message('editor-status', 'Photo order updated. Save a draft or publish when ready.');
  });
  card.prepend(dragHandle);
  card.append(imageButton, captionLabel, caption, actions);
  return card;

  function move(direction) {
    if (busy || !moveServicePhoto(service, photo.id, direction)) return;
    renderServices(); markDirty();
    document.querySelector(`[data-service-id="${service.id}"] [data-service-photo-id="${photo.id}"] .service-photo-caption`)?.focus();
    message('editor-status', 'Photo order updated. Save a draft or publish when ready.');
  }
}

function cancelService(serviceId) {
  if (busy || !user) return;
  const content = editingContent();
  const saved = (editingMode === 'commercial' ? savedContent.commercial?.services || [] : savedContent.services).find(service => service.id === serviceId);
  if (!saved) content.services = content.services.filter(service => service.id !== serviceId);
  else {
    const index = content.services.findIndex(service => service.id === serviceId);
    if (index >= 0) content.services[index] = clone(saved);
  }
  expandedServices.delete(serviceId);
  renderServices(); markDirty();
  message('editor-status', 'Edits to this service were canceled. Other changes are still saved as a draft.');
}

function renderServices() {
  const content = editingContent();
  $('services-list').replaceChildren(...content.services.map(serviceAdminCard));
  if (!content.services.length) {
    const empty = document.createElement('p');
    empty.className = 'empty-state';
    empty.textContent = 'No services yet. Add one whenever you are ready.';
    $('services-list').append(empty);
  }
  $('add-service').disabled = content.services.length >= MAX_SERVICES || busy;
}
function render() {
  const content = editingContent();
  $('commercial-reference-photo').hidden = editingMode !== 'commercial' || !!content.hero;
  $('main-photos').replaceChildren(photoCard('hero', null, 'Homepage Cover'));
  renderServices();
  $('featured-photos').replaceChildren(photoCard('featured', null, 'Project Spotlight'));
  $('gallery-photos').replaceChildren(...content.gallery.map((photo, i) => photoCard('gallery', photo.id, `Project ${i + 1}`)));
  if (!content.gallery.length) {
    const empty = document.createElement('p'); empty.className = 'empty-state'; empty.textContent = 'Add your first project photo. The gallery stays hidden on your website until you add photos.';
    $('gallery-photos').append(empty);
  }
}
 $('add-service').addEventListener('click', () => {
  const content = editingContent();
  if (busy || content.services.length >= MAX_SERVICES) return;
  const service = { id: crypto.randomUUID(), title: '', description: '', icon: SERVICE_ICONS[0], image: null, photos: [], coverPhotoId: null };
  content.services.push(service);
  expandedServices.add(service.id);
  renderServices(); markDirty();
  document.querySelector(`[data-service-id="${service.id}"] .service-name-input`)?.focus();
  message('editor-status', 'New service added. Add its name and description, then save your changes.');
});
function renderLicense() {
  $('business-name').value = content.license.businessName;
  $('roc-number').value = content.license.number;
  $('verification-url').value = content.license.verificationUrl;
}
function renderServiceArea() {
  $('area-region').value = content.serviceArea.region;
  $('area-cities').value = content.serviceArea.cities.join('\n');
}
$('license-form').addEventListener('submit', event => event.preventDefault());
$('license-form').addEventListener('input', () => {
  content.license = {
    businessName: $('business-name').value.trim(), number: $('roc-number').value.trim(),
    verificationUrl: $('verification-url').value.trim()
  };
  markDirty();
});
$('service-area-form').addEventListener('submit', event => event.preventDefault());
$('service-area-form').addEventListener('input', () => {
  content.serviceArea = {
    region: $('area-region').value.trim(),
    cities: $('area-cities').value.split(/[\n,]/).map(city => city.trim()).filter(Boolean)
  };
  markDirty();
});

$('choose-brand-logo').addEventListener('click', () => {
  if (!busy && content) $('brand-logo-upload').click();
});
$('brand-logo-upload').addEventListener('change', async () => {
  const file = $('brand-logo-upload').files?.[0];
  $('brand-logo-upload').value = '';
  if (!file || !content || busy) return;
  const progress = $('brand-logo-progress');
  progress.hidden = false; progress.value = 12;
  $('brand-logo-status').textContent = 'Preparing your logo…';
  setBusy(true);
  try {
    const blob = await optimizePhoto(file);
    progress.value = 58;
    const path = `${user.id}/${crypto.randomUUID()}.webp`;
    const { error } = await client.storage.from('site-photos').upload(path, blob, {
      contentType: 'image/webp', cacheControl: '31536000', upsert: false
    });
    if (error) throw new Error('Could not upload the logo. Check your connection and try again.');
    const { data } = client.storage.from('site-photos').getPublicUrl(path);
    content.website.brand.logo = data.publicUrl;
    drawLogo(content.website);
    progress.value = 100;
    $('brand-logo-status').textContent = 'Logo ready. Save draft to keep it private, or publish when ready.';
    markDirty();
  } catch (error) {
    $('brand-logo-status').textContent = error.message;
    $('brand-logo-status').classList.add('error');
  } finally {
    setBusy(false);
    setTimeout(() => { progress.hidden = true; progress.value = 0; }, 1000);
  }
});
$('remove-brand-logo').addEventListener('click', () => {
  if (busy || !content || !content.website.brand.logo) return;
  if (!confirm('Remove the company logo from the website? You can upload it again later.')) return;
  content.website.brand.logo = null;
  drawLogo(content.website);
  $('brand-logo-status').textContent = 'Logo removed from your working copy.';
  markDirty();
});

$('website-preview').addEventListener('load', () => {
  preview();
});
window.addEventListener('message', event => {
  if (event.origin === location.origin && event.source === $('website-preview').contentWindow &&
    event.data?.type === 'greatview-preview-ready' && content) preview();
});
$('preview-desktop').addEventListener('click', () => {
  $('preview-frame-wrap').classList.remove('mobile-preview');
  $('preview-desktop').classList.add('is-selected');
  $('preview-mobile').classList.remove('is-selected');
  $('preview-desktop').setAttribute('aria-pressed', 'true');
  $('preview-mobile').setAttribute('aria-pressed', 'false');
});
$('preview-mobile').addEventListener('click', () => {
  $('preview-frame-wrap').classList.add('mobile-preview');
  $('preview-mobile').classList.add('is-selected');
  $('preview-desktop').classList.remove('is-selected');
  $('preview-mobile').setAttribute('aria-pressed', 'true');
  $('preview-desktop').setAttribute('aria-pressed', 'false');
});
function openPhoto(section, key, label, photoId = null) {
  const content = editingContent();
  if (busy) return;
  selected = { section, key, label, photoId };
  $('photo-dialog-title').textContent = label;
  $('selected-photo').src = photoUrl(section, key, photoId);
  $('selected-photo').alt = label;
  $('selected-photo-caption').textContent = section === 'service-photos'
    ? (content.services.find(service => service.id === key)?.photos.find(photo => photo.id === photoId)?.caption || '')
    : '';
  $('selected-photo-caption').hidden = !$('selected-photo-caption').textContent;
  $('use-cover').hidden = section === 'hero';
  $('use-featured').hidden = section === 'featured';
  $('use-service-cover').hidden = section !== 'service-photos';
  $('photo-dialog').showModal();
}
$('close-photo-dialog').addEventListener('click', () => { if (!busy) $('photo-dialog').close(); });
$('photo-dialog').addEventListener('cancel', event => { if (busy) event.preventDefault(); });
$('replace-photo').addEventListener('click', () => chooseUpload(selected));
$('delete-photo').addEventListener('click', () => {
  const content = editingContent();
  if (!confirm('Remove this photo from the website? The uploaded file will remain safely stored until your changes are saved.')) return;
  if (selected.section === 'service-photos') {
    const service = content.services.find(item => item.id === selected.key);
    if (service) removeServicePhoto(service, selected.photoId);
  } else removePhoto(content, selected.section, selected.key);
  $('photo-dialog').close(); render(); markDirty();
  message('editor-status', 'Photo removed from your working copy. Save a draft or publish when ready.');
});
for (const [id, slot] of [['use-cover', 'hero'], ['use-featured', 'featured']]) {
  $(id).addEventListener('click', () => {
    const content = editingContent();
    content[slot] = photoUrl(selected.section, selected.key, selected.photoId);
    $('photo-dialog').close(); render(); markDirty();
    message('editor-status', `${slot === 'hero' ? 'Homepage cover' : 'Featured project'} selected. Save a draft or publish when ready.`);
  });
}
 $('use-service-cover').addEventListener('click', () => {
  const content = editingContent();
  const service = content.services.find(item => item.id === selected.key);
  if (!service || !setServiceCover(service, selected.photoId)) return;
  $('photo-dialog').close(); renderServices(); markDirty();
  message('editor-status', 'Cover photo selected. Save a draft or publish when ready.');
});
function chooseUpload(target) {
  if (busy) return;
  uploadTarget = target;
  $('photo-upload').multiple = target.section === 'add-gallery' ||
    (target.section === 'service-photos' && !target.photoId);
  $('photo-upload').value = '';
  $('photo-upload').click();
}
$('add-gallery').addEventListener('click', () => chooseUpload({ section: 'add-gallery' }));
$('photo-upload').addEventListener('change', async () => {
  const content = editingContent();
  if (!$('photo-upload').files.length) return;
  const target = { ...uploadTarget };
  const files = [...$('photo-upload').files];
  const service = target.section === 'service-photos'
    ? content.services.find(item => item.id === target.key)
    : null;
  if (target.section === 'service-photos' && !service) return;
  const serviceCard = service
    ? document.querySelector(`[data-service-id="${service.id}"]`)
    : null;
  const progressBox = serviceCard?.querySelector('.service-upload-feedback');
  const progress = progressBox?.querySelector('progress');
  const progressText = progressBox?.querySelector('[role="status"]');
  if (progressBox) progressBox.hidden = false;
  setBusy(true);
  let uploaded = 0;
  try {
    for (const file of files) {
      if (progress) progress.value = Math.round(uploaded / files.length * 100);
      if (progressText) progressText.textContent = `Preparing photo ${uploaded + 1} of ${files.length}…`;
      else message('editor-status', `Preparing photo ${uploaded + 1} of ${files.length}…`);
      const blob = await optimizePhoto(file);
      if (!user || !content) throw new Error('Please sign in again before uploading.');
      const filePath = `${user.id}/${crypto.randomUUID()}.webp`;
      const { error } = await client.storage.from('site-photos').upload(filePath, blob, { contentType: 'image/webp', cacheControl: '31536000', upsert: false });
      if (error) throw new Error('Could not upload this photo. Check your connection and try again.');
      if (!content) throw new Error('Please sign in again.');
      const { data } = client.storage.from('site-photos').getPublicUrl(filePath);
      if (target.section === 'add-gallery') {
        content.gallery.push({ id: crypto.randomUUID(), url: data.publicUrl, title: 'Greatview Hardscape project' });
      } else if (target.section === 'service-photos' && !target.photoId) {
        const photo = { id: crypto.randomUUID(), url: data.publicUrl, caption: '' };
        service.photos.push(photo);
        if (!service.coverPhotoId) setServiceCover(service, photo.id);
      } else setPhoto(target.section, target.key, data.publicUrl, target.photoId);
      uploaded++;
      if (progress) progress.value = Math.round(uploaded / files.length * 100);
      if (progressText) progressText.textContent = `${uploaded} of ${files.length} photos added`;
    }
    message('editor-status', `${uploaded === 1 ? 'Photo ready' : `${uploaded} photos ready`}. Save a private draft to keep your changes, or publish when ready.`);
  } catch (error) {
    message('editor-status', `${uploaded ? `${uploaded} photo(s) ready to save. ` : ''}${error.message}`, true);
  } finally {
    $('photo-dialog').close();
    setBusy(false);
    if (content) { render(); markDirty(); }
  }
});
$('discard').addEventListener('click', async () => {
  if (busy || !confirm('Discard the unpublished website draft and restore the current live version? This also clears the saved private draft.')) return;
  setBusy(true);
  message('save-status', 'Restoring the published version…');
  try {
    const { data: published, error: publishedError } = await client.from('site_content').select('content,version').eq('id', 1).single();
    if (publishedError || !published) throw publishedError || new Error('Could not load the live version.');
    const { data, error } = await client.rpc('discard_site_draft', { expected_draft_version: draftVersion });
    if (error) throw error;
    draftVersion = data.version;
    draftBaseVersion = data.base_version ?? null;
    publishedContent = normalizeContent({
      ...clone(published.content),
      services: normalizeServices(published.content.services, originalServices),
      serviceArea: published.content.serviceArea ?? initialServiceArea()
    });
    version = published.version;
    persistentDraft = false;
    content = clone(publishedContent);
    savedContent = clone(publishedContent);
    render(); renderServiceArea(); renderLicense();
    editingMode = 'residential'; drawViewEditor();
    markDirty();
    message('save-status', 'Unpublished changes were discarded. Your published website is unchanged.');
  } catch (error) {
    message('save-status', publishErrorMessage(error), true);
  } finally { setBusy(false); }
});

function validateSnapshot(snapshot, launch = false) {
  if (Object.hasOwn(snapshot, 'commercial')) {
    const error = validateCommercial(snapshot.commercial, { launch });
    if (error) return error;
  }
  const websiteError = validateWebsiteSnapshot(snapshot.website);
  if (websiteError) return websiteError;
  const servicesError = validateServices(snapshot.services);
  if (servicesError) return servicesError;
  const serviceAreaError = validateServiceArea(snapshot.serviceArea);
  if (serviceAreaError) return serviceAreaError;
  return validateLicense(snapshot.license);
}

async function persistDraft(snapshot) {
  await ensureLegalPagesReady(snapshot);
  await ensureCommercialReady(snapshot);
  const { data, error } = await client.rpc('save_site_draft', {
    new_content: snapshot,
    expected_draft_version: draftVersion,
    expected_published_version: version
  });
  if (error) throw error;
  draftVersion = data.version;
  draftBaseVersion = data.base_version ?? version;
  persistentDraft = true;
  savedContent = clone(snapshot);
}

async function ensureLegalPagesReady(snapshot) {
  const defaults = JSON.stringify(defaultLegalPages());
  if (JSON.stringify(snapshot.website.legalPages) === defaults &&
      JSON.stringify(publishedContent.website.legalPages) === defaults) return;
  const { data, error } = await client.rpc('legal_pages_ready');
  if (error || data !== true) {
    if (error && !['PGRST202', '42883', '42P01'].includes(error.code)) throw error;
    throw { code: 'LEGAL_SETUP' };
  }
}
async function ensureCommercialReady(snapshot) {
  if (snapshot.commercial === undefined) return;
  const { data, error } = await client.rpc('commercial_ready');
  if (error || data !== true) {
    if (error && !['PGRST202', '42883', '42P01'].includes(error.code)) throw error;
    throw { code: 'COMMERCIAL_SETUP' };
  }
}

$('save-draft').addEventListener('click', async () => {
  if (!dirty || busy) return;
  const snapshot = normalizeContent(content);
  const validationError = validateSnapshot(snapshot);
  if (validationError) { message('save-status', validationError, true); return; }
  setBusy(true); message('save-status', 'Saving your private draft…');
  try {
    await persistDraft(snapshot);
    content = snapshot;
    drawViewEditor(); render();
    markDirty();
    message('save-status', 'Draft saved privately. It is not live yet.');
  } catch (error) {
    message('save-status', publishErrorMessage(error), true);
  } finally { setBusy(false); }
});

$('save').addEventListener('click', async () => {
  if (busy || !content) return;
  if (persistentDraft && draftBaseVersion !== version) {
    message('save-status', 'This draft was started before the current live version. Copy any edits you want to keep, then discard the old draft and reapply them to the current live version before publishing.', true);
    return;
  }
  const snapshot = normalizeContent(content);
  const validationError = validateSnapshot(snapshot, true);
  if (validationError) { message('save-status', validationError, true); return; }
  const changes = changedAreas(publishedContent, snapshot);
  if (!changes.length) return;
  const visibilityWarnings = publicationVisibilityWarnings(snapshot);
  const visibilityNotice = visibilityWarnings.length ? `\n\nVisibility reminders:\n${visibilityWarnings.map(warning => `• ${warning}`).join('\n')}` : '';
  if (!confirm(`Publish these changes to your live website?\n\n${changes.map(area => `• ${area}`).join('\n')}${visibilityNotice}\n\nYour section visibility choices will be preserved.`)) return;
  setBusy(true); message('save-status', 'Preparing your changes for publication…');
  let publishedSuccessfully = false;
  try {
    await ensureLegalPagesReady(snapshot);
    await ensureCommercialReady(snapshot);
    if (dirty) await persistDraft(snapshot);
    message('save-status', 'Publishing your website…');
    const { error } = await client.rpc('publish_site', { new_content: snapshot, expected_version: version });
    if (error) throw error;
    publishedSuccessfully = true;
    const { data: published, error: publishedError } = await client.from('site_content').select('content,version').eq('id', 1).single();
    if (publishedError || !published) throw publishedError || new Error('The published website could not be refreshed.');
    publishedContent = {
      ...clone(published.content),
      services: normalizeServices(published.content.services, originalServices),
      serviceArea: published.content.serviceArea ?? initialServiceArea()
    };
    publishedContent.website = normalizeContent(publishedContent).website;
    version = published.version;
    const { data: refreshedDraft, error: draftError } = await client.rpc('get_site_draft');
    if (draftError || !refreshedDraft) throw draftError || new Error('The draft status could not be refreshed.');
    draftVersion = refreshedDraft.version;
    draftBaseVersion = refreshedDraft.base_version ?? null;
    persistentDraft = refreshedDraft.content != null;
    content = clone(publishedContent);
    savedContent = refreshedDraft.content ? clone(snapshot) : clone(publishedContent);
    render(); renderServiceArea(); renderLicense();
    drawViewEditor();
    markDirty();
    const remainingWarnings = publicationVisibilityWarnings(publishedContent);
    message('save-status', remainingWarnings.length
      ? `Published. ${remainingWarnings.join(' ')} Turn on the sections you want visitors to see, then publish again.`
      : 'Published. Your changes are now live on the website.');
  } catch (error) {
    message('save-status', publishedSuccessfully
      ? 'Your changes are live, but the editor could not refresh the saved-draft status. Reload the page to confirm everything is up to date.'
      : publishErrorMessage(error), true);
  } finally { setBusy(false); }
});
window.addEventListener('beforeunload', event => {
  if (!dirty && !busy) return;
  event.preventDefault(); event.returnValue = '';
});
if (matchMedia('(max-width: 760px)').matches) $('preview-mobile').click();
start();
