# Local workflow evidence

| Workflow | Local checks | Remaining review |
| --- | --- | --- |
| [Titli creation](harness/defects.json) | MongoDB tests exercise the HTML and API paths, owner checks and redirects. Chromium covers mode switching, campaign tags, protection, copy, duplicate choices and QR exports. Agent Browser found no overflow or page errors at six widths. | Independent visual review and physical-device scanning. Analytics combines QR and direct visits to the same short link. |
| Titli beta | Chromium checked emoji alias redirects, clipboard formats, photo handling, contrast and PNG export. jsQR and macOS Core Image recovered both expected URLs from the test images. | Check physical scans at intended print sizes under different lighting. Photo designs only persist in downloaded PNGs. |

See [progress](../PROGRESS.md) for run details and limitations.
