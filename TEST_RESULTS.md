# Owner photo manager verification

## Commercial view extension

- **38 unit/API tests passed.** The 22 distinct Commercial browser checks passed across focused viewport runs; four additional visual checks passed for reference credit, control spacing, selected-button contrast and reduced motion. Existing regressions passed: 45 Website Editor, 22 legal-page, 33 photo/account and two ad-tracking browser scenarios. Build and isolated database policy checks passed.
- Added isolated Commercial model/inquiry checks covering off-by-default state, independent content, shared identity, private-only reference image, launch constraints, property-type validation and email inclusion, published service lookup, and disabled Commercial inquiry rejection.
- Temporary PostgreSQL checks cover hidden drafts, real-photo launch requirements, optional-section readiness, old-client preservation, authenticated-only access, and hide/re-enable without content loss. No connected database was modified.
- Browser fixtures exercise 320px, 390px and 1440px layouts: private reference preview, optimized uploads, separate services/gallery/spotlight, Residential preservation, saved draft reload, hidden/live state, keyboard switching, section restoration, property-type inquiries and visibility toggling without data loss.
- Existing Website Editor and ad-tracking browser regressions passed. No real email or ad conversion was sent.
- The feature remains **off** by default. No GitHub push, external database upgrade or production release was performed for this extension. See `COMMERCIAL_SETUP.md` before release.
- The current development preview's `/api/config` returns **503**, so its real owner login/save connection is not configured. The signed-in UI and persistence checks above used test fixtures, not live Supabase accounts. Connect staging before real account acceptance; never bypass auth to show the editor.

## Editable legal pages

- Verified results: **32 unit/API tests**, **22 legal-page browser checks**, **45 existing website-editor browser checks**, ad-tracking regression, isolated PostgreSQL authorization/publishing checks, and the Vercel static build all passed.
- Added model/API checks for blank hidden defaults, old content compatibility, validation limits, unique stable page IDs, safe plain-text rendering, metadata escaping, published-only public routes, and 404/503 behavior.
- Added isolated PostgreSQL coverage for private legal drafts, validation, publish/hide/delete, anonymous denial, and protecting private/published legal pages from older editors that omit them. The migration is also reapplied to verify rerunnability.
- Browser fixtures cover 320px/390px touch layouts and 1440px desktop: rename/edit, footer preview, private draft persistence, cancelled/confirmed publication, standalone page rendering, discard, add/reorder/delete confirmation, blank-page validation, hide/unpublish, and missing-migration guidance.
- The existing ad-tracking test passed with no external ad requests or conversions.
- These checks use synthetic accounts/responses and temporary PostgreSQL, not real signed-in Supabase sessions. No external migrations, GitHub pushes, or production deployments were performed for this extension. See `LEGAL_PAGES_SETUP.md` for rollout.

## Production release preparation

The website editor was reconciled with the newer production photo-limit removal. The frontend, preview, and SQL retain the absence of fixed gallery/service-album photo counts.

- Re-ran 25 unit/API tests, isolated PostgreSQL policy checks (including 1,500 service photos and 100 gallery photos), 33 regression browser checks, 45 website-editor browser checks, and the Vercel build: passed.
- A read-only readiness check using the live site's public config found that `get_site_draft` returned HTTP 404 / `PGRST202` (function absent from the schema cache). The production branch update was therefore held to avoid locking users out of the new editor.
- This readiness check did not inspect installed SQL definitions, access a signed-in production session, change database content, or send emails. Apply the documented database upgrade before completing the code release.

## Website-editor extension verification

Executed for the current extension:

- `npm test`: **25 passing** content/model/API tests. New checks cover original brand/text defaults, constrained palettes/fonts/contact/section controls, text-as-data, change summaries, and specific publish errors.
- `npm run test:policies`: **passed** against isolated temporary PostgreSQL. Runs `setup.sql` followed by `website-editor.sql`. Exercises private draft access, revoked/anonymous denial, version-protected saves/discards, unchanged public content on draft save, branding/contact validation, essential section protection, matching-draft clearing, stale draft publish prevention, and prevention of older clients erasing website settings.
- `npm run build`: **passed**, generating Vercel static output and admin bundle. No new runtime dependencies.
- `npm run test:browser -- /repl/tools/bin/chromium`: **33 passing** existing mobile/desktop regression checks, including auth/password/roles, optimized photo uploads, service albums, public content, ROC, quote flow and empty image states. Updated only obsolete assertions for the new publish confirmation/copy and hidden, sourceless image placeholders.
- `node tests/website-editor-browser.mjs /repl/tools/bin/chromium`: **45 passing** focused checks across touch-enabled phone layouts at **320, 375, 390 and 430px**, plus 1440px desktop. Covers escaped plain text in preview, brand/contact changes, section visibility/order, optimized logo upload/removal, private drafts surviving reload, cancelled/confirmed publication, public rendering, discard, validation/conflicts retaining edits, and missing migration failing closed. Confirms readable 16px fields, minimum 44px primary touch controls, phone-first preview, in-bounds save buttons, no page overflow, and no quote requests during the journey.
- `git diff --check`: **passed**.
- Public homepage visually inspected with the running-app screenshot tool. Signed-in UI was exercised using simulated Supabase in actual Chromium, not a real staging account. Browser screenshots are under ignored `generated-artifacts/browser/`.

Browser verification used local Playwright directly; the specialized browser tester was unavailable in this session. Early test failures identified obsolete test expectations for offscreen lazy images and removed-versus-hidden image nodes; those expectations were corrected before the final passing run.

Phone-focused follow-up: enlarged section/brand/preview controls and checkbox targets, made logo selection a keyboard-accessible button, stacked draft/publish actions, and defaulted smaller screens to the phone preview. After these changes, the 25 unit/API tests and 33 existing browser checks also passed again. Signed-in phone screenshots were inspected using the synthetic Supabase fixture. This is Chromium mobile emulation, not a physical iPhone/Safari test. The unmocked local `/admin` currently displays the setup-required screen; real Supabase account checks remain pending configuration/migration.

**Not performed:** external Supabase migrations/writes, real SMTP delivery, a GitHub push, a Vercel Preview build, or production deployment for this extension. Actual production database function definitions were not available for inspection. This does not establish that the previously reported production `22023` failure has been fixed.

**Before using this editor with real accounts:** review/apply `supabase/setup.sql` and then `supabase/website-editor.sql` on staging; test real uploads/draft privacy/reload/publication there, then obtain approval for a coordinated production update. See `OWNER_SETUP.md`.

## Earlier photo-manager verification (historical)

## Passed in this workspace

- `npm test`: 20 content/API tests, including legacy single-photo service migration, service album validation, cover/order/caption handling, preservation of original photos, ROC validation and safe links, secret-key protection, and quote email behavior with an injected mail transport.
- `npm run test:policies`: the setup SQL and seed ran against isolated PostgreSQL, including migration from the prior single-owner schema. Both roles must complete first-password setup before editing. The owner can remove temporary access; the editor cannot inspect or remove owner access. Anonymous and unapproved users cannot publish or upload, and removing the editor preserves owner access and published content. Invalid service albums, unsafe photos/covers, direct table writes, stale saves, unsafe upload paths and extra account roles are rejected.
- `npm run test:browser`: 33 checks at desktop (1440×1000) and mobile (390×844), using intercepted requests to a synthetic Supabase host:
  - Unconfigured admin fails closed.
  - Existing public homepage, five services, ten gallery images and quote modal work.
  - Email/password login, password-reset request, first-sign-in password change, and recovery work for both roles; editing stays locked until the initial password is changed.
  - Either role can change its password from account settings or cancel the flow without losing the session.
  - The owner can remove temporary website access; the editor does not see the removal control.
  - Actual imported photos and legacy photo-only service data appear in the owner editor.
  - Replacement and multiple uploads optimize to WebP, reducing a 3200-pixel source to 2400 pixels.
  - Deletion confirmation, unsaved draft isolation, discard, arrow reorder and desktop drag work.
  - Services can be added, named, described, reordered and removed. Each service album supports multi-photo uploads, captions, cover selection, removal and accessible/drag reorder controls.
  - Saved service albums appear in public service-specific galleries with full-size photo navigation; the overall project gallery and quote-form service options remain intact.
  - Cover/featured selection, gallery changes and service-area edits update the simulated published record and public rendering.
  - Leading-zero ROC number, business name and official link render prominently below the hero; no verification claim is made.
  - Login/logout and empty/deleted image slots behave correctly.
- `npm run build`: final static output and bundled admin generated successfully for the configured Vercel build.
- `git diff --check`: no whitespace errors.
  - Public homepage and services visually checked with the running-app screenshot tool; signed-in desktop/mobile owner editor and service-album states captured through the browser suite.

## Not yet verified with real external services

The admin browser flow used simulated Supabase data, not the connected staging project. Before testing service albums against that project, run the updated `supabase/setup.sql`; it updates service validation without replacing saved content or deleting photos. This turn did not alter any external Supabase project.

No GitHub push, Vercel Preview build, or production deployment was performed for this task. The local Vercel-compatible build passes; actual Vercel routing, function packaging and headers must be checked on an authorized preview.

No real quote or sign-in emails were sent. The original production Resend credentials were not accessed. Actual Resend delivery requires a controlled staging/sandbox test with an approved recipient.

See `OWNER_SETUP.md` for the one-time setup and connected acceptance checklist. The success condition on `greatviewhardscape.com/admin` is pending that setup, testing and an explicitly approved deployment.
