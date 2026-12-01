# Greatview website editor

## What is ready, and what is not connected

The website-editor extension is maintained on `feature/admin-services` and released through GitHub's `main` branch. Updating `main` may trigger Vercel to publish; database migrations must be applied separately.
The HTML/CSS/JavaScript public website, existing Cloudinary images, contact information, page metadata and Resend recipient/sender remain in place.

**Owner login, persistent uploads and live publishing require a Supabase project and the one-time setup below.** Until then `/admin` is locked and the homepage uses its original photos. The development preview intentionally cannot send quote emails.

## Website-editor upgrade for an existing installation

For the optional Residential/Commercial extension, see **[COMMERCIAL_SETUP.md](COMMERCIAL_SETUP.md)**. It requires `supabase/commercial.sql` after the existing legal-page upgrade. Commercial remains off until the owner completes its photos and explicitly publishes the visibility toggle.

For the optional admin-editable privacy/terms/footer pages, see **[LEGAL_PAGES_SETUP.md](LEGAL_PAGES_SETUP.md)**. Apply `supabase/legal-pages.sql` after the website-editor migration and before releasing that extension. Do not reseed an existing website.

Do this on an isolated staging Supabase project and Vercel Preview first. Do not point testing at production: both uploads and publishing affect whichever Supabase project is configured.

1. Review and run the current **`supabase/setup.sql`**, then **`supabase/website-editor.sql`**, in that order. The first installs the service-album validation that matches this code; the second adds the private draft functions and website-editor validation. Both are transactional. Neither reseeds the website, changes existing published content, deletes photos, nor resets existing approved accounts.
2. Do **not** run the seed again as an upgrade requirement. Existing service image strings and older service objects are normalized by the editor without deleting their images. Website text and brand settings default to the original site until explicitly published.
3. Apply both SQL files together when installing/upgrading. Re-running `setup.sql` alone later replaces `publish_site` with the photo-only implementation; always re-run `website-editor.sql` after it to restore the draft-aware publisher and its checks.
4. The editor fails closed if the draft RPCs are missing; it never pretends a local-only draft was saved. SQLSTATE `22023` means rejected content, not a failed login. A mismatched database validator is one possible cause; inspect the installed definitions rather than weakening security policies.
5. After staging checks pass, obtain approval for a coordinated production SQL/code release. Keep a database backup and the previous release before changes. No production account, database, GitHub branch or Vercel deployment is modified automatically by this work.

### What the owner can edit

- Brand: existing logo (upload/replace/remove), company name, three curated palettes, and three font pairings.
- Page text: hero headings/introduction/buttons, Project Spotlight and its existing testimonial/statistics, services/gallery headings, footer About/contact text, and quote form headings/buttons/success copy. Descriptions and names of individual services remain in **Our Services**.
- Contact phone/email update public links only; they **never** change the server's Resend sending identity or lead recipient.
- Photos: all existing homepage, spotlight, gallery, and service-album controls, with the same immutable Supabase uploads.
- Sections: show/hide and reorder the actual Project Spotlight, Services, and Project Gallery sections. Hero, license, header/navigation and footer/contact remain protected. The site does not contain standalone About or Reviews sections; their existing text belongs to the footer and Spotlight.
- Existing service-area and business-license controls remain available. This editor does not verify business claims; only publish accurate owner-provided information.

### Drafts, preview, and publication

Open **`/admin`** with an existing approved account. **Save Draft** stores the current complete, validated website privately in Supabase. It persists across sign-out and reload and is shared by the two approved editors. Anonymous visitors cannot read drafts.

**Publish Changes** confirms the categories that will change and updates the public record only after validation succeeds. Saved drafts and the published site are separate, with conflict checks preventing outdated tabs from silently overwriting newer work. A matching saved draft is cleared on successful publication. If a different draft was saved in another tab, it is retained and its old base version will require review before saving.

**Discard unpublished changes** confirms before clearing the saved draft and restoring the last published content in the editor; it does not undo previously published changes or delete stored photos. This is not a historical revision/rollback system.

The same-site preview switches between phone and desktop widths and uses the real public renderer. Draft content travels only through a same-origin parent/iframe message, never a URL or public database record. Preview forms cannot send mail; contact links/buttons cannot navigate or make calls from the embedded preview. Uploaded files remain publicly accessible at unguessable URLs even before publishing, as with the existing photo system; do not upload confidential images.

### Verification boundaries

Local automated browser checks use intercepted synthetic Supabase responses. SQL authorization tests use an isolated temporary PostgreSQL instance, not a connected project. Neither proves that the production SQL matches the code. Before releasing, confirm both approved accounts can load, save/reopen drafts, preview and publish, that anonymous users cannot read drafts, and that a real staging upload persists. Use an explicitly approved sandbox recipient for any real SMTP/Resend delivery check.

## Architecture

- Vercel continues to serve the static website and Node serverless `/api` endpoints.
- Supabase Auth checks passwords for two pre-created accounts: one permanent owner and one temporary editor. There is no signup UI.
- A private PostgreSQL allowlist authorizes those accounts by immutable user ID, not browser-supplied email or editable profile metadata. Database constraints allow at most one account in each role.
- Public content is one versioned record. Anonymous visitors may read it. Direct inserts, updates and deletes are denied, including to the owner.
- Either approved account can call `publish_site` after completing first-sign-in password setup. The permanent owner alone can remove the temporary editor's website access. Publishing validates the whole document and checks its version before saving; a stale tab cannot overwrite newer changes.
- A public Supabase Storage bucket holds optimized WebP photos. Only approved editors may insert into their own folder. No service-role key is used anywhere in the application.
- The current service-area name and city list are published with the photos. The admin displays cities one per line; public text updates on Save.
- New files have random, immutable names. Replacing/removing photos changes the published record on Save; it does **not** delete original Cloudinary files or stored images. Existing open pages remain safe.
- Uploaded files are publicly accessible if their unguessable link is known, even before Save. They are not confidential storage. Unpublished changes are not linked from the website. Only upload photos intended for public use.
- Discarding changes can leave unlinked uploads in the bucket. Retain these initially; do not delete a stored file until you have confirmed no published cover, service, spotlight or gallery references it. This deliberately favors preservation over automatic cleanup.
- Provider outages fall back to the imported public photos and log a warning. This may temporarily show original photos instead of the last published edits. No failed save is reported as successful.

## One-time Supabase setup (website administrator)

Use a new/dedicated Supabase project so existing permissive Storage policies cannot bypass the policies supplied here. Keep this project separate from production until the preview checks pass.

1. Create a Supabase project in your own account. Keep its database password and service-role/secret keys private; this application does not need them.
2. Open SQL Editor and run **`supabase/setup.sql`**. It creates the content table, two-role account allowlist, validated publish function, and `site-photos` bucket with approved-editor-only upload rules. It preserves and promotes an existing single-owner account if upgrading this setup. Do not weaken or disable RLS.
   - If this project already uses the earlier service editor, run the updated `supabase/setup.sql` before saving service albums. It updates the server-side content checks without replacing saved website content or deleting photos. Existing service photos are carried into each service album automatically.
3. Locally run:

   ```sh
   node scripts/print-seed.mjs
   ```

   Copy its generated SQL into SQL Editor and execute it. It copies every original image reference from `data.json`, preserves the original cover and spotlight, and leaves all license fields blank. It does not download, move or delete images. Re-running it does not overwrite saved changes.
4. In Authentication, enable the Email provider and password sign-in. Disable **Allow new users to sign up** and disable unused providers / anonymous sign-ins.
5. Under Authentication → Users, create exactly two confirmed users: the permanent owner's email and your temporary editor email. Set a different, randomly generated temporary password for each using Supabase's secure account-creation controls. Do not put passwords in chat, source files, or shared setup notes. Each person will be required to replace their temporary password at first sign-in before they can edit the website.
6. Copy both users' UUIDs from the Users page. In SQL Editor, replace the two placeholders and run:

   ```sql
   insert into app_private.site_editors(user_id, role) values
     ('REPLACE-WITH-OWNER-USER-UUID', 'owner'),
     ('REPLACE-WITH-TEMPORARY-EDITOR-USER-UUID', 'editor');
   ```

   The database allows one permanent owner and one temporary editor. Both initially require a password change and receive the same photo and content editing access afterward. It rejects extra accounts or a second account in either role. Existing saved photos and business content remain unaffected.
7. The permanent owner can remove the temporary editor in **Your access** on `/admin`. This immediately blocks future editing, uploads, and publishing without affecting the owner's access or published content. It does not delete the person's Supabase login identity; if you also need to disable that identity or end existing login sessions, do that separately under Authentication → Users.
8. Either person can change a password from **Your access** on `/admin`, or use **Forgot your password?**. Supabase manages password storage and sends reset messages; this app never stores passwords. Configure **custom SMTP** for reliable production reset emails. You may use your existing Resend account's SMTP credentials and a verified sending domain. This is separate from the existing quote API; do not change or remove its API key.

9. Authentication → URL Configuration: set Site URL to `https://greatviewhardscape.com`. Allow the exact `/admin?recover=1` password-reset redirect on production and any staging preview you use; do not allow arbitrary wildcard destinations.
10. Project Settings → API: obtain the project URL and **publishable** key (`sb_publishable_...`) or legacy **anon** key. These keys are intentionally public and constrained by RLS. Never use a secret key (`sb_secret_...`) or legacy `service_role` key; the config endpoint rejects them.

Official references:
- [Supabase email/password authentication](https://supabase.com/docs/guides/auth/passwords)
- [Production SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
- [Storage access control](https://supabase.com/docs/guides/storage/security/access-control)

## Vercel setup (no hosting migration)

Keep the existing GitHub repository, Vercel project, domain, and root directory. Root directory should remain the repository root, not `/api`.

Configure these values in the existing Vercel project's Environment Variables:

| Variable | Value | Where used |
|---|---|---|
| `SUPABASE_URL` | Your `https://PROJECT.supabase.co` project URL | Serverless endpoints |
| `SUPABASE_ANON_KEY` | Your public publishable/anon key | Returned to admin; constrained by RLS |
| `RESEND_API_KEY` | **Keep the existing value** | Quote email endpoint only |

No Supabase service-role key, Replit database, filesystem upload directory, or Replit hosting is required.

For an isolated Vercel Preview, use a separate Supabase staging project with its own test owner, bucket, and SMTP inbox. Pointing a feature-branch preview at the production Supabase project means **Save Changes can change the live site**, even before merging the code.

`vercel.json` sets `npm run build`, static output `dist`, clean URLs and `/admin` rewrites. Framework preset can remain Other. Remove conflicting old overrides in Vercel project settings if needed. Vercel installs the root dependencies from the lockfile and packages `/api` Node functions, including Resend and server helpers. No CLI or framework migration is necessary.

Prepare and inspect a **Vercel Preview** from the feature branch only after you authorize pushing it. **Do not merge, change DNS, or deploy production automatically.** The initial code/config installation needs one authorized deployment; subsequent photo/license saves do not.

## Running locally / in this workspace

```sh
npm ci
npm run dev
```

Port 5000 serves the built static site and public content/config endpoints. The local quote route always returns “Email sending is disabled in local preview.” This guard is only in `scripts/dev.cjs`, never in the production quote handler.

For connected testing, put staging `SUPABASE_URL` and `SUPABASE_ANON_KEY` in your local environment or the workspace's secure settings, not browser code or Git. Do not paste credentials into chat.

```sh
npm test              # content + API checks; Resend transport is a test double
npm run test:policies # isolated temporary PostgreSQL; requires PostgreSQL tools
npm run build         # Vercel static build; dist is ignored
npm run test:browser  # requires Playwright Chromium; uses simulated Supabase only
node tests/website-editor-browser.mjs /path/to/chrome # draft/preview/publish checks
```

The policy tests emulate Supabase's auth/storage schemas in an isolated temporary PostgreSQL instance, never against a live database. Browser test mocks in `tests/browser-mocks.mjs` intercept a synthetic Supabase host and are never bundled into the application.

For the browser suite, install a Playwright-compatible Chromium on your test machine. You can pass a system browser and an already-running preview URL: `npm run test:browser -- /path/to/chrome https://your-preview-host`. Screenshots are generated under ignored `generated-artifacts/browser/`. `.npmrc` uses the public npm registry and replaces mirror hosts in lockfile URLs so the Vercel install is not tied to this workspace.

## Owner's everyday instructions

1. Visit **greatviewhardscape.com/admin**.
2. At your first sign-in, replace the temporary password with a private password before the editing tools open. Later, use **Change password** in **Your access** or **Forgot your password?**.
3. Under **Our Services**, tap **Edit** on a service to change its name or description. Use **Add Photos** to select one or several pictures from your phone. Choose **Set cover**, add optional captions, and change photo order with drag and drop on desktop or the arrow buttons on any device. There is no fixed photo count per service.
4. Tap a service photo to view it full size, replace it, or remove it after confirmation. Removing a photo only unlinks it from the website; its stored file is retained. Save Changes publishes the album and its service cover.
5. On the public site, visitors can open a service to browse its project album. The separate **Project Gallery** remains the overall gallery; use its existing controls to add, reorder, feature or remove those photos.
6. Tap a homepage thumbnail, then **Replace photo**, and choose a phone photo. Tap a photo to choose it as the homepage cover or featured project.
7. Under **Service Area**, edit the area name and type one city per line. You may leave the city list blank.
8. Under **Business License**, enter the registered business name and the six-digit ROC number, including leading zeros. The official verification link is optional. To remove the license display, clear all three fields.
9. Tap **Save draft** to retain private edits. Choose **Publish changes**, review the confirmation and wait for publication before opening **View website**. Public pages show changes on their next load/refresh. **Discard draft** restores the last published content without deleting stored files.
10. The permanent owner can remove the temporary editor under **Your access**. Use **Log out** on shared devices. Session tokens are stored by Supabase in that browser; protect the owner email account, ideally with MFA.

Uploads are resized to a maximum 2400-pixel long edge and encoded as WebP at quality 88%, without carrying source filenames or photo GPS metadata. JPEG, PNG and WebP work in modern browsers. HEIC/HEIF requires browser decoding support; if unavailable, the owner gets instructions to export JPEG or use their phone's “Most Compatible” format. Service albums and the general gallery have no fixed photo count. Hosting request limits, browser capacity, and Supabase storage quotas still apply.

The public license block appears directly below the homepage hero on a solid background, not behind a photo or only in the footer. License format is checked, **not** its official status. The site never claims “ROC Verified.” Accepted verification hosts are `roc.az.gov`, its subdomains, and the official contractor-search portal `azroc.my.site.com`. As requested, the current public license block does not render ROC links; the optional official verification field is retained.

## Required connected acceptance check before production

The local automated tests do not prove real SMTP delivery, Supabase project configuration or Vercel production behavior. Complete these checks on the isolated Vercel Preview/staging Supabase project:

- Verify original homepage photos, responsive layout, metadata, contact links, quote modal and gallery lightbox.
- Sign in to both approved accounts using their temporary passwords; verify each must set a new password before editing. Confirm the permanent owner can remove temporary access and the temporary editor cannot; exercise password recovery on a staging inbox. Confirm signups are disabled and an unapproved test user cannot publish or upload, including via direct API calls.
- Save a test-only service-area name and city list, verify they render in the hero/footer, then restore the original coverage text.
- On phone and desktop, add service albums, replace and remove individual photos, edit captions, choose a cover, reorder with drag and arrow controls, save, refresh, log out/in, and confirm every photo persists. Confirm the public service card opens its album and the lightbox can navigate photos.
- Confirm an unsaved edit does not change the public page; a saved one does. Confirm a second stale tab is prevented from overwriting a newer save.
- Delete the last gallery photo and each fixed photo slot; confirm there are no empty/broken public image elements.
- Enter test-only ROC information on staging, confirm its prominent public display and safe official links, then clear it. **Do not publish an invented license on the live site.** The owner must supply the actual business name and number.
- Trigger a controlled failed upload/save and confirm clear errors without a false saved message.
- Check Supabase Storage policies and bucket MIME/size limits; anonymous and unapproved account uploads must fail.
- Remove the temporary editor from the allowlist and confirm their session can no longer publish or upload, while the permanent owner and existing public content remain available.
- Restart/redeploy the preview and confirm photos and published license data persist.
- `npm run build` must pass; confirm Vercel packages the API routes and security/no-cache headers.
- Quote tests use an injected mail transport and send no email. To verify actual Resend delivery, use an explicitly approved staging recipient/sandbox setup, not the production lead mailbox. Preserve the existing sender/recipient in production. The existing `onboarding@resend.dev` sender remains unchanged and is subject to Resend's account restrictions; if delivery fails, the UI now correctly reports it rather than showing false success.

After these pass, obtain approval to merge/deploy to the existing Vercel project. No automatic production deployment has been performed.
