# Creator Page saving, recovery and paged reading

User symptom: publishing displays a generic save error; refreshing loses edits.
Source mechanisms: a second enhancement script writes without the editor revision;
the primary queue hides string errors and HTML sign-in redirects; an800ms autosave
debounce has no reload recovery. Reproduce using isolated503 and immediate reload.

Acceptance: one revision-checked writer; recover full edits before debounce and
after failed saving; truthful cloud/local status, retry/download and explicit
conflict review. Preserve publishing confirmation, AI SEO choice and snapshot
isolation. No truncation, secrets in backups or production data access.

New policy: free 100 body words; active/trialing paid plans 500, derived from the
owner's database subscription. Descriptions retain their separate 500-word limit.
Older oversized drafts may shrink and remain recoverable but cannot publish.
Reader pages target 100 words, keep rich formatting and atomic tables/media, and
replace content in the same region; no pager for short documents. Preview and
public use the same splitter. Public reads require no billing query.

Steps: reproduce → save/recovery → entitlement/pager → focused DB/browser checks
→ independent source/visual review → evidence and handoff. Preserve the existing
uncommitted profile-header changes. No deployment/push in this task.


Completed locally: source/paired visual review accepted after cloned-tab,
keep-cloud, list-item, early-input, source-retention and retired-history fixes.
58 checks/six Jest suites and10 final recovery browser journeys passed, plus
three profile/header and four isolated library regressions. Evidence records intermediate failing runs,
separate library verification and hosted limitations. See
[operations](../../CREATOR_PAGE_RECOVERY.md) and
[visual/test evidence](../../review/creator-page-save-recovery/README.md).
The user has now authorized a PR for all changes. Publish the reviewed branch;
deployment and hosted/device checks remain separate.
