# Accessibility: WCAG 2.2 Level AA target

## Scope and status

This update targets WCAG 2.2 Level AA for the existing homepage, Residential and
Commercial views, quote form, service albums and photo viewer, legal-page
templates, owner login/password screens, and owner content editor.

It is an accessibility remediation, **not a certification or a claim of complete
WCAG conformance**. Automated checks cannot establish full conformance. Real
assistive-technology testing, the meaning of owner-entered content and photo
descriptions, and authenticated acceptance against the configured Supabase
project still need review before making such a claim. No production content,
database policies, or deployment settings are changed by this update.

## Improvements

- Persistent warm header surface and fine copper border protect navigation
  contrast over photographs. Navigation remains available on phones.
- Main-content landmarks, skip links, appropriate heading levels, and decorative
  logo/icon handling improve orientation.
- Visible quote-field labels and name/phone/email autocomplete replace reliance
  on placeholders. Existing field values and delivery behavior are preserved.
- The quote form uses a native modal dialog: keyboard focus stays inside,
  Escape closes it, background content is inert, and closing restores focus.
  Errors remain beside the form and are announced; success receives focus.
- Light/dark text and copper buttons have stronger contrast, including all three
  curated owner palettes. The hero is darkened sufficiently for light text even
  when the owner changes its photograph.
- Focus indicators, touch dimensions, input borders, keyboard-accessible preview
  scrolling, and focus restoration after editing/reordering improve operation.
  Dragging is not required; existing move buttons remain available.
- Reduced-motion preferences suppress animated reveals and image transitions.
  Decorative infinite pulsing is removed. Essential content remains readable if
  the animation library fails.
- Reflow and short-viewport adjustments keep fixed headers and save controls
  from covering the available viewport. Phone form controls use 16px text to
  avoid automatic input zoom. Forced-colors styling preserves control boundaries.
- Accessible names include visible button text, including service and photo
  actions, supporting speech-input users.

## Reproducible checks

Run the development preview, then:

```sh
npm test
npm run test:accessibility
node tests/accessibility-layout.mjs /repl/tools/bin/chromium
node tests/browser.mjs /repl/tools/bin/chromium
node tests/website-editor-browser.mjs /repl/tools/bin/chromium
node tests/legal-pages-browser.mjs /repl/tools/bin/chromium
node tests/commercial-browser.mjs /repl/tools/bin/chromium 390
node tests/ad-tracking-browser.mjs /repl/tools/bin/chromium
npm run build
```

The accessibility runner accepts a Chromium executable as its first argument.
It checks WCAG A/AA rules through 2.2 and additional axe best-practice rules.
Fixtures exercise 320px, 390px and 1440px layouts, curated palettes,
Residential/Commercial modes, quote dialogs, image viewing, login, the editor,
service editing, Commercial editing, password changes, and legal templates.
It also checks skip-link focus, modal focus containment/restoration, Escape,
phone navigation targets, no page overflow, and quote failures without sending
email. Raw violations and cases requiring human judgment are retained in
`generated-artifacts/accessibility/report.json`, which is ignored and not built
into the production site. Iframe content is audited through the corresponding
public-page scenarios, not assumed to pass from the parent editor scan.

The initial 34-state audit passed with zero automated violations. Its incomplete
findings are not treated as passes: contrast involving images/transparency or
new CSS color syntax needs review, symbolic arrows and close icons need
accessible-name judgment, and the preview frame is covered separately. A
generic album container flagged for ARIA review was given an explicit group
role. The report remains evidence for the tested synthetic content, not a
blanket assertion about future owner edits.

Additional checks passed:

- 38 unit/API tests; production build and syntax/diff checks.
- Nine focused layout checks covering text spacing, 200% text resize, reflow at
  320/640/1440 CSS pixels, a short landscape viewport, and forced-colors focus.
- Existing owner/photo/account workflows on mobile and desktop, plus website
  editor, legal-page, Commercial-phone, and ad-tracking regression suites.
- A successful mocked quote received focus and passed a targeted WCAG scan.
- Nested photo dialogs restored focus in order when closed with Escape.
- Public content and quote success still worked with animation/icon CDNs
  blocked. No real email or conversion was sent.
- Real pointer-driven desktop gallery dragging passed after ensuring automatic
  keyboard-focus scrolling does not interrupt pointer gestures.
- The final service-album markup passed a targeted owner-editor scan after its
  explicit group role was added.

Browser fixtures intercept Supabase and quote requests. They **do not verify
real production sign-in, database saves, email delivery, or account permissions**.
The existing API tests exercise delivery through an injected fake transport.
No accessibility test should submit real leads or fire production ad events.

## Human acceptance before claiming conformance

1. Test with iPhone Safari/VoiceOver and desktop NVDA/Firefox or an equivalent
   screen-reader/browser combination. Review landmarks, heading order, reading
   order, expanded controls, form errors/status announcements, nested photo
   viewers, and modal entry/exit without sight or a pointing device.
2. Verify desktop browser zoom at 200% and 400%, 320-CSS-pixel reflow, larger OS
   text, landscape orientation, and WCAG text-spacing overrides. No essential
   text or control may be clipped, overlap, or require two-direction scrolling.
   The desktop website preview is intentionally a scrollable representation of
   a wider page; the surrounding owner interface must still reflow.
3. Review axe's `incomplete` findings, especially contrast over imagery and
   accessible-name judgments. Automated zero violations is not a substitute.
4. With authorized test accounts, verify the full account and content workflows
   on the actual configured project. Fix missing database prerequisites first.
   Do not publish test content, discard a real draft, revoke an account, or send
   a real quote without explicit authorization.
5. Review every published photo description for its actual meaning. Existing
   generic titles such as “Project photo” may not convey the image's purpose.
   Add accurate, concise descriptions using the existing photo title/caption
   controls. Do not invent what a photo depicts.
6. Repeat the checks with the owner's actual published text, photos, enabled
   legal pages, and Commercial content before release. Recheck on future edits.

## Criteria review guide

- **Perceivable (1.1–1.4):** text alternatives, structure/relationships, meaningful
  order, orientation, input purpose, text and UI contrast, resize/reflow,
  spacing, and no color-only instructions. Current content has no prerecorded
  audio/video, live video, or audio-only experience; media requirements must be
  reassessed if these are added.
- **Operable (2.1–2.5):** keyboard and no traps, pause/stop considerations, no
  flashing, bypass blocks, titles/headings/names, focus order/visibility/not
  obscured, pointer alternatives/cancellation, label-in-name, target size, and
  no required dragging, motion actuation, path gestures, or device motion.
  There are no timed tasks; any future session-expiry behavior needs review.
- **Understandable (3.1–3.3):** page language, predictable navigation and input,
  clear labels, error identification/suggestions, consistent help, no redundant
  entry requirement, and accessible password authentication. Password managers
  and paste remain allowed; no memory puzzle or CAPTCHA was introduced.
- **Robust (4.1):** native semantics and programmatic names/roles/states, live
  error/status feedback, and correctly labeled dialogs and controls.

Preserve existing protected navigation, shared legal/contact/ROC information,
explicit draft/publish confirmation, real service albums, and off-by-default
Commercial behavior. Do not add an “accessibility compliant” badge or legal
claim based solely on this work.
