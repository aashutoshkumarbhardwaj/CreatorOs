# Local workflow evidence

| Workflow | Local checks | Remaining review |
| --- | --- | --- |
| [Coming Soon](harness/defects.json) | Agent Browser covered six widths, collapsed and mobile navigation, both themes, keyboard use, 23 entries, 12 signed-in preview destinations and Task Manager restoration. Jest renders each restoration in all three sidebar layouts. Chromium checks unauthenticated redirects. | Independent review of the paired captures and the visibility registry. |
| [Inbox](harness/defects.json) | Signed-in empty and populated fixtures at 390 and 1440 px. Checked filtering, flags, archive and restore across reloads. Chromium covers delayed saves, retry and mobile controls. MongoDB tests cover ownership and CSRF. | Independent review. External provider delivery was outside the saved-message workflow. |
| [Login after CRM activity](harness/defects.json) | MongoDB regression verifies that general API traffic leaves the sign-in budget intact. Five Chromium cases passed together on a single server. | Independent review of the general API counter change. |
| [Titli creation](harness/defects.json) | MongoDB tests exercise the HTML and API paths, owner checks and redirects. Chromium covers mode switching, campaign tags, protection, copy, duplicate choices and QR exports. Agent Browser found no overflow or page errors at six widths. | Independent visual review and physical-device scanning. Analytics combines QR and direct visits to the same short link. |
| Titli beta | Chromium checked emoji alias redirects, clipboard formats, photo handling, contrast and PNG export. jsQR and macOS Core Image recovered both expected URLs from the test images. | Check physical scans at intended print sizes under different lighting. Photo designs only persist in downloaded PNGs. |
| [Creator Pages and Smart Bio](harness/defects.json) | Chromium covers the editor, selection toolbar, links, AI review and undo with a stubbed response, social links, both 48-design galleries, draft recovery and public snapshots. Public views use local fixtures at five widths per template per service. Server checks cover ownership, publishing contrast, saved light palettes and tracked links. | Independent visual review and real provider quality. Production Creator Pages file uploads still require object storage. |

See [progress](../PROGRESS.md) for run details and limitations.
