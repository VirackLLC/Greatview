# Residential / Commercial view

This extension uses the existing static site, Vercel functions, Supabase owner access, content row, draft/version system, optimized photo uploader, and Resend delivery. It does not create new accounts, change the domain, replace the database, or deploy automatically.

## One-time upgrade before release

For the existing installation, review and run **only `supabase/commercial.sql`** in the intended staging Supabase project's SQL Editor, after the already-installed `legal-pages.sql`. Verify with approved staging accounts, then apply the same upgrade to the confirmed production project before releasing this code.

Do not reseed, recreate accounts, or replace the existing content. The transaction adds validation triggers and an authenticated readiness function. It does not reset content, rewrite Residential fields, set Commercial live, or upload/delete files. It can be rerun. Existing drafts and publications without Commercial remain valid.

For a fresh installation the order is `setup.sql`, `website-editor.sql`, `legal-pages.sql`, then `commercial.sql`. Keep the established staging-first migration process. The Commercial validation reuses the current album-aware validators; it does not introduce photo-count limits.

The admin reports a specific `commercial.sql` setup message if the upgrade is unavailable, retaining unsaved local edits. The readiness RPC intentionally requires an approved signed-in editor: an anonymous REST response is **not** a reliable installation check.

The current development preview is not connected to Supabase (`/api/config` returns 503). Configure the existing `SUPABASE_URL` and public `SUPABASE_ANON_KEY` for a staging project using the workspace's environment-variable flow, then restart the preview. Never paste a service-role key or owner password into source code or chat. This does not require changing Vercel's already-configured production settings. Real staging login and persistence cannot be claimed until that connection and the SQL upgrade are ready.

## Where to edit

At `/admin`, use the **Website view** controls near the top:

- **Residential** edits all existing Residential text, photos, services and projects.
- **Commercial** reuses the same fields and upload tools for a completely separate Commercial set.
- Brand, contact details, license, service area, legal pages and navigation are shared; change shared branding/legal details from Residential.
- Use **Describe the Commercial hero photo** below Homepage / Main Photos to provide its screen-reader description.
- Project Spotlight, Services and Project Gallery are initially hidden in Commercial. Enter real content and photos before showing them, or leave unfinished sections hidden with **Page sections**.

The Commercial starter headline is “Hardscape for Commercial Spaces.” and its consultation button is “Discuss Your Project”. It starts with no services, gallery photos or featured projects. It does not copy Residential projects or invent Commercial work, ratings or testimonials.

## Reference photo and launch protection

Until a Commercial hero is uploaded, the private preview uses the supplied A.R. Mays Construction plaza design reference, explicitly labeled **Design reference · A.R. Mays Construction**. This is a design reference, not a claim that Greatview performed that work. It is not stored as a project photo and cannot be used as a published hero.

Use **Add Photo** in Commercial's Homepage / Main Photos to replace it through the existing optimized uploader. Before enabling Commercial:

1. Upload a real, authorized hero photo and enter its alt description.
2. Supply a real spotlight image if Project Spotlight is visible.
3. Supply real gallery images if Project Gallery is visible.
4. Add actual Commercial services and their photos if Services is visible.
5. Hide any unfinished optional sections.

The editor explains missing items. Database validation independently rejects unsafe/reference URLs and an enabled public view with unfinished visible project sections.

Uploaded media continues using the existing public photo bucket. Draft content and preview selections are private/unpublished, but an uploaded photo URL remains publicly viewable if someone knows it, just as with the current photo manager.

## Save, preview and launch

- Select Commercial to see it in the private website preview even while hidden.
- **Save draft** keeps both views privately, including the Commercial visibility choice. Reopening the editor restores the saved draft; changing views does not reset either set of edits.
- **Show Commercial on website** is off by default. Its **Hidden / Live** badge reflects the published state, and the adjacent text explains any pending visibility change.
- To launch, enable the toggle and **Publish changes**, then confirm. This publishes content without a code redeployment.
- To hide Commercial, disable the toggle and publish. The public pill disappears on the next page load; all Commercial content is retained. Re-enable and publish to restore it.
- The toggle deliberately uses the same explicit draft/publish workflow as the rest of the editor. Checking it alone does not change the live website.
- **Discard draft** restores the published versions of both views.

Leave the toggle off at handoff. The owner decides when the completed Commercial content is ready to publish.

## Public behavior and inquiries

Every fresh homepage load starts in Residential. When Commercial is enabled, the in-hero pill switches content in place without reloading or changing the URL. It supports touch, keyboard arrow keys/Home/End, visible focus, and reduced-motion preferences.

The existing inquiry form includes a **Property type** selector. It defaults to the active view, uses that view's service list, and includes Residential/Commercial in the delivered email. The recipient, sender, existing subject format, Resend workflow and success-only tracking remain unchanged. An empty service list uses the explicit “Commercial project” or “Residential project” option so inquiries still work when optional services are hidden. The server rejects Commercial inquiries when Commercial is disabled.

## Verification

Run `npm test`, `npm run test:policies`, `npm run build`, and `node tests/commercial-browser.mjs /path/to/chromium`. To run a viewport separately, append `320`, `390`, or `1440` as the final argument.

Browser fixtures use synthetic Supabase responses and intercepted email requests. SQL tests run in temporary local PostgreSQL, not the connected project. No real inquiry, production data write or ad conversion is sent by these tests. Real signed-in staging acceptance and production migration are release steps, not implied by mocked tests.
