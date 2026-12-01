# Editable footer legal pages

This extends the existing Vercel/Supabase website. It does not replace authentication, change the public homepage design, change ads, or send emails.

## One-time database upgrade

For an existing installation that already has the website editor:

1. Review `supabase/legal-pages.sql` and run it in the staging Supabase SQL Editor.
2. Verify editing, Save Draft, reload, preview, Publish Changes, and hiding/removing a page using the approved staging accounts.
3. Apply that same file to the production Supabase project before publishing the matching code to GitHub's production branch.
4. After the code deployment finishes, reload `/admin`.

Do **not** reseed the website or recreate accounts. This transaction adds validation and updates the existing draft/publish functions; it does not rewrite published content, erase drafts, remove photos, or reset approved accounts. It is safe to rerun.

For a new installation, the SQL order is `setup.sql`, `website-editor.sql`, then `legal-pages.sql`. Re-running either earlier file can replace the new functions, so run `legal-pages.sql` last. Keep the existing database backup and staging-first release process.

If the upgrade is missing, editing the rest of the website continues to work, but saving or publishing changed legal pages shows a specific setup message and retains the local edits. An old browser tab cannot silently remove legal pages from a newer saved draft or publication; reload the editor after upgrading.

## Everyday use

1. Sign in at `/admin` and open **Website Editor → Legal Pages**.
2. Open **Privacy Policy** or **Terms of Service**, edit its page name, and enter reviewed plain text. Blank lines separate paragraphs. HTML is displayed literally rather than executed.
3. Turn on **Show link in website footer** only when the text is ready. An enabled page requires nonblank content.
4. Use **Read-only preview** or the footer links inside the website preview to check the current working copy.
5. Choose **Save draft** to retain the changes privately, or **Publish changes** and confirm to update the public site. A saved draft is not a publication.
6. **Discard draft** restores the last published content. It does not undo an already published change.

Use **Add a legal page** for additional documents, up to eight pages. Each title supports 80 characters and each body 50,000 characters. Move pages with **Up/Down**, rename them without breaking their links, or delete with confirmation. Changes remain private until published.

The two initial pages have empty text and hidden footer links. No policy language or legal claims are invented. Only enabled, complete, published pages appear in the footer. Turning a page off also makes its public address return 404 rather than exposing its hidden text.

## Public pages and security

- Published legal pages have stable `/legal/<page-id>` addresses and readable, responsive pages. Changing a title does not change its address.
- Vercel rewrites those routes to `api/legal.js`, which loads only the existing publicly readable `site_content`. It never loads private drafts.
- Server-rendered titles, descriptions, contact information, and page text are escaped. Hidden/deleted pages return 404, and provider failures return an explicit 503.
- The existing two approved accounts can edit legal pages. Account-removal rights remain with the permanent owner. No new public signup or secret browser keys are introduced.
- The homepage and legal-page endpoints are not a consent-management system. A privacy policy alone does not provide ad-cookie consent or establish legal compliance.

## Content review

The owner must provide accurate text suitable for the business, including actual quote-request data handling and Google Ads/Meta tracking practices. Have privacy/terms content reviewed by a qualified adviser before publication. No legal text is prefilled, and publishing a document does not certify its legal adequacy.

## Verification

Use `npm test`, `npm run test:policies`, `npm run build`, and `node tests/legal-pages-browser.mjs /path/to/chromium`.

The browser suite uses synthetic Supabase responses and an injected server handler, not real owner sessions. Policy tests use temporary PostgreSQL, never a connected database. No tests send emails or real ad conversions. Real Supabase and Vercel acceptance checks remain part of staging and production release.
