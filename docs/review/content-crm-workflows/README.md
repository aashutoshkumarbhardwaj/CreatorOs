# Content OS and Creator CRM review captures

All captures use synthetic accounts and disposable local MongoDB. No production
account, credential, actual payment or external send is represented here.

| Workspace | Desktop | Mobile | Dark |
| --- | --- | --- | --- |
| Content OS | [Board](content-desktop.png) | [390 px](content-mobile.png) | [Dark](content-dark.png) |
| Creator CRM | [Pipeline](crm-desktop.png) | [390 px](crm-mobile.png) | [Dark](crm-dark.png) |

Final combined PR verification passed 93 tests in 11 Jest suites and five Chromium
journeys. Earlier individual runs overlap; their counts must not be added together.
The production build, 230-file syntax check, 321-route inventory and whitespace
checks passed. Both workspaces were reviewed independently in code and through
mobile/desktop/dark captures. Read the plans for corrected findings and exact limits.

- [Content OS plan](../../execution-plans/active/content-os-reference.md)
- [CRM plan](../../execution-plans/active/crm-reference.md)
- [MCP tools and boundaries](../../MCP.md)

Raw logs/captures remain under ignored artifacts/harness/content-crm-pr and
artifacts/harness/content-crm-pr-handoff. Reproduce using the two workspace service
suites, controller/model/validator suites, CRM contact/mass-assignment/payment
suites, MCP/assistant suites, and the four browser specs content-reference,
content-intelligence, creator-crm and crm-reference.

Native Hermes execution, physical devices and hosted/provider interoperability
remain unverified. Financial/payment/contract writes stay outside MCP. Private
agent mutations retain owner, linked-record, version and replay checks; scheduling
continues to require its existing review workflow.
