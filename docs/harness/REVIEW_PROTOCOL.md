# Reviewing a change

Record the original symptom, fixture, expected result and acceptance test before implementation. The developer supplies changed paths, regression and command results. A separate reviewer reads the diff and traces it through normal callers, permissions and partial failure. Browser QA reproduces the user action after the fix. A visual reviewer inspects paired captures for a meaningful UI change.

A finding needs a location, consequence and reproducible observation or code path. Return actionable findings for correction and rerun the affected checks. Mark VERIFIED only after independent verification, and retain the evidence. After two unsuccessful attempts on the same approach, record the blocker and select another actionable issue. See [known issues](../KNOWN_ISSUES.md).
