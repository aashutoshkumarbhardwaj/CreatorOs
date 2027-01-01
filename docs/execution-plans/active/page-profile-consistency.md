# Page profile consistency and safe save retries

Latest request: icons visible on desktop/mobile, tighter name/username spacing,
six visible social links (including website) for Creator Pages only, profile
setup before page title/description/body, and fewer reload-based draft errors.
Settings and Smart Bio retain their separate limits.

Reproduced:13.4px name/handle gap caused by a44px toggle sharing the name row;
database-committed/lost HTTP reply followed by retry yields stale-version409.
Basic resizing passed. Public deployed assets matched baseline. A primary
EasyList/Fanboy rule targets .author-socials; the corresponding local cosmetic
filter simulation reproduced hidden icons. All template layouts were then checked.

Implement a compact identity stack and dedicated full-width wrapping icon row,
move profile controls above page fields, enforce six on browser/server/publish
paths without truncating older records, and reconcile only matching or disjoint
version changes. Same-field conflicts keep both copies for explicit review, with
no automatic publication. Use isolated fixtures and preserve prior PR1657.

Verify: failing browser regressions, owner/CSRF/limits/legacy data checks, safe
merge unit cases, multi-tab/lost-reply/publish guards, all template layouts,
seven widths, exact destinations and existing Smart Bio/recovery regressions.
Then independent source/paired visual review and evidence. No push/deploy yet.


Completed locally.57 checks/six suites and29 browser journeys pass across final
isolated groups, including all48 templates per service. Source and paired visual
review accepted after mixed-conflict, direct-restore, legacy-save and async-resolution
corrections. See [evidence](../../review/page-profile-consistency/README.md).
The user authorized a scoped PR; no deployment. Next: review the PR and verify native filters/devices
and hosted behavior after an authorized release. Preserve unrelated sponsorship
work and exclude skills/configs from future staging.
