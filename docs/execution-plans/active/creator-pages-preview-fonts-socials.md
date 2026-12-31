# Creator Pages: Social Icons, Preview Controls Layout, and Expanded Fonts

## Problem Statement

1. **Social icons missing near creator name in Live Preview:** Even when `#social-list` reports active accounts (e.g. `15 shown on this page` via `Use saved profiles` or `Choose from link library`), the Live Preview `.author-socials` bar can render empty or fail to reflect newly applied library selections, and the server-rendered editor view omits initial `.author-socials` SSR markup.
2. **Font & Links controls cut off in Live Preview:** `.preview-controls` uses a single non-wrapping flex row (`display: flex; gap: 8px`) inside the narrow `<= 394px` `.monitor` pane, crushing the `Font` and `Links` `<label>` elements into two-line fragments (`Fo/nt`, `Lin/ks`) and squeezing `#reader-font` to ~`14px` width.
3. **Limited Font options:** `ResourcePage.typography` only supports `theme`, `sans`, `serif`, and `mono`.

## Fix Plan

1. **Always show social icons near the creator's name:**
   - Pass `readerMarkup` to `view/creator-page-editor.ejs` from `routes/creatorPages.js` so `.author-socials` is server-rendered on initial load even before hydration.
   - In `src/creator-pages/accounts.js`, ensure `useSaved.onchange` and `SharedProfileLibrary.open({ onApply })` always materialize rows in `#social-list` for every selected URL and trigger `refresh()` + `scheduleSave()`.
   - In `src/creator-pages/preview.js`, fall back to `page.selectedSocials` / `page.suggestedSocials` when `page.useSavedProfiles` is true and `#social-list` has no rendered checkboxes yet, so `.author-socials` is never blanked out.
   - In `public/css/creator-reader.css`, ensure `.byline .author-links` and `.byline .author-socials` stay visible and wrap cleanly whenever icons exist.
2. **Fix clipped Font & Links preview controls:**
   - Group each control inside `.preview-control-group` (`Font` + `#reader-font`, `Links` + `#reader-links-layout`) with `white-space: nowrap` labels, `min-width: 120px` selects, and `flex-wrap: wrap` on `.preview-controls` so neither labels nor dropdowns nor the `#expand-reader` button are ever clipped.
3. **Add 8 curated Font options:**
   - Expand `ResourcePage.schema.path("typography")` enum in `model/resourcePage.js` to:
     `["theme", "sans", "grotesk", "rounded", "serif", "book", "slab", "mono"]`.
   - Render all 8 options in `view/creator-page-editor.ejs` and define corresponding `--face` rules in `public/css/creator-reader.css`, with Google Fonts loaded for both the editor and `view/creator-resource-public.ejs`.

## Verification Plan

- `npm run build` (bundles `src/creator-pages/editor.js` -> `public/js/creator-pages-editor.js`, Tailwind CSS, and syntax check).
- Playwright visual & DOM verification on `/services/creator-pages/pages/:id/edit` at desktop (`1280x900`) and mobile (`390x844`):
  - Confirm `Font` and `Links` labels and selects are full-width and unclipped.
  - Confirm social icons render under the creator's name in `.author-socials` on initial load, after toggling `Use saved profiles`, and after switching fonts.
- Jest suites: `tests/routes/creatorPages.test.js` and `tests/routes/universalSocialLibrary.test.js`.
