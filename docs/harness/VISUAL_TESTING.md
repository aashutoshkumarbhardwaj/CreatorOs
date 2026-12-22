# Visual testing and baseline review

Use widths 360, 390, 768, 1366, 1440 and 1920. Keep fixture, viewport height, device scale, motion preference, scroll position, browser version and font availability consistent for a comparison. Capture the original state before editing meaningful UI. Inspect the actual image and keyboard focus, navigation, clipping, contrast, table/dialog reachability and surrounding hierarchy.

Store labeled before/after images under `artifacts/harness/screenshots/` and candidate diffs under `visual-diffs/`. Record the paths and the reviewer in the defect. Inspect changed regions at the capture size. Keep a previous baseline until an independent reviewer has checked and accepted an intentional visual change. Missing images or uninspected captures remain unverified.
