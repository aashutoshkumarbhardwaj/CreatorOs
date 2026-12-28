# Local visual review evidence

All screenshots use synthetic accounts and disposable local MongoDB. No production
account, token or real user export is included. The corresponding source specs can
regenerate these captures; raw logs remain in ignored `artifacts/harness`.

| Change | Desktop | Mobile |
| --- | --- | --- |
| Integrations setup, read-only handshake and real connection state | [Desktop](integrations-desktop.png) | [Mobile](integrations-mobile.png) |
| Sponsorship inputs, asking range, breakdown, CPM and actions | [Desktop](sponsorship-desktop.png) | [Mobile](sponsorship-mobile.png) |
| Shared social profile Settings | — | [Settings](social-profile-settings.png) |
| Page icons and bottom credit | — | [Page reader](page-social-icons.png) |

Verification: 136 checks in seven suites for profiles/Integrations and 34 checks in
three suites for sponsorship (the assistant suite appears in both runs). Eighteen
profile/Integrations regression journeys plus four sponsorship journeys passed in
final isolated Chromium batches. Builds, 228-file syntax and 321-route inventory
checks passed. Independent reviewers rechecked code fixes and desktop/mobile/dark
captures; see the linked execution plans for findings and exact limitations.

- [Shared profiles plan](../../execution-plans/active/shared-profile-settings.md)
- [Integrations plan](../../execution-plans/active/integrations-page.md)
- [Sponsorship plan](../../execution-plans/active/sponsorship-reference.md)

Google authentication used the authorized local simulator. Real provider OAuth,
native Cursor/Windsurf interoperability, physical devices and hosted deployment
remain unverified. These screenshots establish local UI behavior only.
