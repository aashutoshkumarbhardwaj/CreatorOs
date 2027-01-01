# Creator Page saves and recovery

The database is authoritative. The editor serializes full draft PATCH requests
with the current `draftVersion`; only an acknowledged revision is labelled
“Saved as draft”. Publishing flushes that queue, checks for intervening edits,
and retains the publish confirmation and optional AI SEO choice. A failed save
cannot publish. Public readers continue serving the previous published snapshot.

## When saving fails

Edits immediately create a device recovery copy before the 800ms network debounce.
Reload restores a matching copy; conflicting cloud versions require review.
Lost acknowledgements and changes to independent fields synchronize without a
reload. The server returns the latest owned draft on409 and offers an owner-only,
uncached latest-draft read. Rich content and profile selections remain atomic.
When both writers change the same field, review both copies in the editor;
Restore keeps independent remote changes even when invoked directly after reload.
All resolution controls share one busy guard. A synchronization that changes
displayed data invalidates the previous publish review.
Choose Restore local edits to load the copy into the editor and save normally,
Keep cloud draft to discard this tab's recovery choice, or download a JSON copy.
Errors distinguish sign-in/session problems, revision conflicts, oversize content,
server responses, connection loss and 15-second timeouts. A timeout can occur after
the database committed: the next version conflict checks the saved content,
never blindly overwrites another editor or automatically publishes.

Copies retain the saved base needed for reconciliation within the same storage
budget, and are scoped to account, page and live tab. Web Locks distinguish duplicated
tabs with cloned sessionStorage. Browsers without this facility use unique keys
and explicit, in-place recovery. Bounded ignored-copy identities prevent retired
copies reappearing during repeated failed restores. Do not retire an original
source until a replacement local write or database acknowledgement succeeds.

Device storage is bounded to ten copies, approximately one million JSON characters
total and 600,000 characters per copy, expiring after seven days. Full/denied
storage reports that backup is unavailable; it does not silently evict unexpired
work from another page. Keep the tab open or download your work in that case.
Successful saves remove this tab's backup. Copies contain page content/profile
fields, never authentication tokens or uploaded file bytes. On shared devices,
download unfinished work and clear site data when finished. Previously discarded
edits that were never saved or backed up cannot be reconstructed.

## Body allowances and reading

Free accounts allow 100 body words; current active/trialing paid plans allow 500.
The server reads the owner's subscription for browser, AI, assistant and MCP
save/publish callers. Existing configured Stripe Pro price records are recognized;
inactive, expired and unpaid subscriptions receive 100. This consumes existing
billing state and does not add payment verification or a billing provider.
Descriptions retain their separate 500-word/20,000-character limit. Existing
oversized drafts remain editable and may shrink without growing, but cannot
publish above the current allowance. No content is silently truncated. An existing
premium publication remains intact after downgrade until explicitly republished.

Preview and public readers use the same rich-document splitter. Pages target 100
words, keep headings with following prose where possible, and retain inline marks,
destinations, ordered numbering, task state and tables. Long list items and tables
remain indivisible, so a complex page can exceed 100 words. Numbered controls and
Previous/Next swap the same region without fetching content. Under 100 words needs
no pager;100 exactly also fits one page.300 plain-prose words yield three pages,
500 yield five. Text stays readable without JavaScript or if the pager asset fails;
the initial enhanced paint does not briefly expose every page.

## Operations

Keep the existing MongoDB configuration durable; this change provisions no hosted
database, backups, Redis or object storage. Page bodies are database JSON; file
bytes retain the existing storage contract. Public reads add no billing/profile
library calls. Authenticated editor entitlement/profile lookups run concurrently
after the page-owner check. Asset versions change together with the editor bundle.
See [evidence](review/creator-page-save-recovery/README.md) for isolated checks and
hosted/device limits. Skills and local agent configuration remain outside Git.
