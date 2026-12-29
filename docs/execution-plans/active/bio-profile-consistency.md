# Smart Bio creation, social icons and fitted previews

## Report and acceptance

The user's gallery shows designed phone profiles while an agent-created bio has
a plain background, missing social icons and a clipped sidebar preview. Preserve
existing content, intentional appearance choices and public snapshots.

1. Reproduce creation without a template/shared profiles and narrow sidebar
   fitting with an isolated account; retain original browser captures.
2. New browser/API/MCP bios use Sky Ticket unless a creator selects another
   template. Existing explicitly chosen templates remain unchanged. MCP accepts
   a registered ID or background description and reports the selected design;
   expose template metadata so agents can make informed choices.
3. Materialize saved profile defaults during new-page creation, including agent
   creation. Existing unconfigured empty drafts show inherited icons in editor
   and saved previews; intentional empty selections remain empty. Never invent
   social accounts, publish private changes, or resurrect removed Settings URLs.
4. Center portrait/name/username and show accessible social icons horizontally.
   Keep ordinary links in equal-width compact rows; wrap long titles safely.
5. Sidebar preview must fit its actual available width after resize, including
   tablet/desktop simulations. Expanded/saved previews remain phone-first. Check
   all template designs, empty/many accounts, long names/links, responsive widths,
   clicks to exact destinations and publication/draft/revision boundaries.

## Approach and verification

Use existing EJS/vanilla JS, template registry, CSS and MCP scope/approval system.
Use frontend/debugging skills and the user's existing template/reference images;
add no component framework or external model call for template selection.
Description matching is deterministic catalog matching, not image generation.
Use disposable MongoDB, synthetic profiles and Chromium. Record meaningful
regressions, build, route inventory, actual captures and independent source/visual
review. No push, merge, deployment or live provider access authorized here.

## Results

Investigation and original reproduction in progress.
