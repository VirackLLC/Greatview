// Browser-only test double. Never imported by application code or copied into dist.
// Intercepts every request to the synthetic Supabase host; no email is sent.
import { readFile } from 'node:fs/promises';
import { initialContent } from '../shared/content.mjs';
const data = JSON.parse(await readFile(new URL('../data.json', import.meta.url), 'utf8'));
export async function installOwnerMock(page, options = {}) {
  const role = options.role || 'owner';
  const userId = role === 'editor' ? '22222222-2222-4222-a222-222222222222' : '11111111-1111-4111-a111-111111111111';
  const state = {
    content: initialContent(data), version: 1, canEdit: options.canEdit !== false,
    hasAccess: options.hasAccess !== false, passwordChangeRequired: options.passwordChangeRequired !== false,
    temporaryEditorActive: options.temporaryEditorActive !== false, role,
    uploads: [], saves: 0, draft: { content: null, version: 0, base_version: null }, draftSaves: 0,
    resetRequests: 0, passwordUpdates: 0, passwordSetupCompletions: 0, calls: []
  };
  if (options.legacyServices) state.content.services = state.content.services.map(service => service.image);
  const files = new Map();
  const user = { id: userId, aud: 'authenticated', role: 'authenticated', email: `${role}@example.invalid`, email_confirmed_at: new Date().toISOString(), app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: {}, created_at: new Date().toISOString() };
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const token = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: userId, aud: 'authenticated', role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })}.test-only-not-signed`;
  await page.route('**/api/config', route => route.fulfill({ json: { url: 'https://testproject.supabase.co', key: 'sb_publishable_test-fixture' } }));
  await page.route('**/api/content', route => route.fulfill({ json: { configured: true, content: state.content, version: state.version } }));
  await page.route('https://testproject.supabase.co/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/rest/v1/rpc/commercial_ready') {
      if (options.missingCommercialSetup) return route.fulfill({ status: 404, json: { code: 'PGRST202', message: 'Missing Commercial upgrade' } });
      return route.fulfill({ json: state.canEdit && state.hasAccess && !state.passwordChangeRequired });
    }
    state.calls.push(`${request.method()} ${url.pathname}`);
    if (url.pathname === '/auth/v1/token') {
      const body = request.postDataJSON();
      if (url.searchParams.get('grant_type') !== 'password' || !body.email || !body.password) {
        throw new Error('Expected email/password sign-in without account creation');
      }
      return route.fulfill({ json: { access_token: token, refresh_token: 'test-only-refresh', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user } });
    }
    if (url.pathname === '/auth/v1/user') {
      if (request.method() !== 'GET' && request.postDataJSON()?.password) state.passwordUpdates++;
      return route.fulfill({ json: user });
    }
    if (url.pathname === '/auth/v1/recover') { state.resetRequests++; return route.fulfill({ json: {} }); }
    if (url.pathname === '/auth/v1/logout') return route.fulfill({ status: 204 });
    if (url.pathname === '/rest/v1/rpc/has_site_access') return route.fulfill({ json: state.hasAccess });
    if (url.pathname === '/rest/v1/rpc/needs_password_change') return route.fulfill({ json: state.passwordChangeRequired });
    if (url.pathname === '/rest/v1/rpc/can_edit_site') return route.fulfill({ json: state.canEdit && state.hasAccess && !state.passwordChangeRequired });
    if (url.pathname === '/rest/v1/rpc/is_site_owner') return route.fulfill({ json: state.role === 'owner' });
    if (url.pathname === '/rest/v1/rpc/legal_pages_ready') {
      if (options.missingLegalSetup) return route.fulfill({ status: 404, json: { code: 'PGRST202' } });
      return route.fulfill({ json: state.canEdit && state.hasAccess && !state.passwordChangeRequired });
    }
    if (url.pathname === '/rest/v1/rpc/temporary_editor_active') {
      return state.role === 'owner'
        ? route.fulfill({ json: state.temporaryEditorActive })
        : route.fulfill({ status: 403, json: { code: '42501', message: 'Only the permanent owner can manage temporary access' } });
    }
    if (url.pathname === '/rest/v1/rpc/complete_password_setup') {
      if (!state.hasAccess) return route.fulfill({ status: 403, json: { code: '42501', message: 'Not an approved editor' } });
      state.passwordChangeRequired = false; state.passwordSetupCompletions++;
      return route.fulfill({ json: true });
    }
    if (url.pathname === '/rest/v1/rpc/remove_temporary_editor') {
      if (state.role !== 'owner') return route.fulfill({ status: 403, json: { code: '42501', message: 'Only the permanent owner can remove temporary access' } });
      const removed = state.temporaryEditorActive;
      state.temporaryEditorActive = false;
      return route.fulfill({ json: removed });
    }
    if (url.pathname === '/rest/v1/site_content') return route.fulfill({ json: { content: state.content, version: state.version } });
    if (['get_site_draft', 'save_site_draft', 'discard_site_draft'].some(name => url.pathname === `/rest/v1/rpc/${name}`)) {
      if (!state.canEdit || !state.hasAccess || state.passwordChangeRequired) return route.fulfill({ status: 403, json: { code: '42501', message: 'Not an approved editor' } });
      if (options.missingDraftSetup) return route.fulfill({ status: 404, json: { code: 'PGRST202', message: 'Missing draft functions' } });
      if (url.pathname.endsWith('/get_site_draft')) return route.fulfill({ json: state.draft });
      const body = request.postDataJSON();
      if (body.expected_draft_version !== state.draft.version) return route.fulfill({ status: 409, json: { code: '40001', message: 'Draft conflict' } });
      if (url.pathname.endsWith('/save_site_draft')) {
        if (body.expected_published_version !== state.version ||
          (state.draft.content && state.draft.base_version !== state.version)) return route.fulfill({ status: 409, json: { code: '40001', message: 'Published conflict' } });
        state.draft = { content: structuredClone(body.new_content), version: state.draft.version + 1, base_version: state.version };
        state.draftSaves++;
      } else {
        state.draft = { content: null, version: state.draft.version + 1, base_version: null };
      }
      return route.fulfill({ json: state.draft });
    }
    if (url.pathname === '/rest/v1/rpc/publish_site') {
      const body = request.postDataJSON();
      if (!state.canEdit || !state.hasAccess || state.passwordChangeRequired) return route.fulfill({ status: 403, json: { code: '42501', message: 'Not an approved editor' } });
      if (body.expected_version !== state.version) return route.fulfill({ status: 409, json: { code: '40001', message: 'Conflict' } });
      if (options.publishError) return route.fulfill({ status: 400, json: { code: options.publishError, message: 'Simulated validation error' } });
      state.content = structuredClone(body.new_content); state.version++; state.saves++;
      if (JSON.stringify(state.draft.content) === JSON.stringify(body.new_content)) state.draft = { content: null, version: state.draft.version + 1, base_version: null };
      return route.fulfill({ json: state.version });
    }
    const storagePath = url.pathname.replace('/storage/v1/object/', '');
    if (request.method() === 'POST' && storagePath.startsWith('site-photos/')) {
      let buffer = request.postDataBuffer();
      const type = request.headers()['content-type'];
      let imageType = type;
      if (type.startsWith('multipart/form-data')) {
        const boundary = type.split('boundary=')[1].replace(/^"|"$/g, '');
        const header = /Content-Type: image\/webp\r\n\r\n/i.exec(buffer.toString('latin1'));
        if (!header) throw new Error('Optimized WebP part missing from upload');
        const start = header.index + header[0].length;
        const end = buffer.indexOf(Buffer.from(`\r\n--${boundary}`), start);
        buffer = buffer.subarray(start, end);
        imageType = 'image/webp';
      }
      files.set(storagePath, buffer); state.uploads.push({ path: storagePath, bytes: buffer.length, type: imageType });
      return route.fulfill({ json: { Key: storagePath, Id: 'test-only' } });
    }
    if (storagePath.startsWith('public/site-photos/')) {
      const image = files.get(storagePath.replace('public/', ''));
      return image ? route.fulfill({ contentType: 'image/webp', body: image }) : route.fulfill({ status: 404 });
    }
    throw new Error(`Unexpected test request: ${request.method()} ${url.pathname}`);
  });
  return state;
}
