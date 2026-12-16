# Status — iPhone app (milestone "Apple App iPhone 17 Pro Max")

Updated by every session that works on `app/iphone`. Newest notes first in each task.
Legend: [ ] open · [~] written, not verified (e.g. Swift not compiled) · [x] done and verified.

| # | Ticket | Task | State |
|---|---|---|---|
| 01 | #77 | skeleton | [~] |
| 02 | #78 | core (TypeScript) | [ ] |
| 03 | #79 | PlebusKit | [ ] |
| 04 | #80 | app glue | [ ] |
| 05 | #81 | menus | [ ] |
| 06 | #82 | terrain + camera | [ ] |
| 07 | #83 | map objects | [ ] |
| 08 | #84 | building | [ ] |
| 09 | #85 | panel | [ ] |
| 10 | #86 | top bar | [ ] |
| 11 | #87 | research | [ ] |
| 12 | #88 | market | [ ] |
| 13 | #89 | stats, menu, encyclopedia | [ ] |
| 14 | #90 | nerd, tooltips | [ ] |
| 15 | #91 | polish | [ ] |
| 16 | #92 | Mac tests | [ ] |
| 17 | #93 | Mac setup | [ ] |

## Notes per task

### 01 skeleton
- Folders, `project.yml`, xcconfigs, asset catalog (hand-written JSON), README, minimal app,
  `LaunchTests`. YAML and JSON validated. Not run through `xcodegen` (needs the Mac).
- `PlebusKit/Package.swift` uses `swift-tools-version: 6.0` instead of 5.10: `.macOS(.v15)`
  only exists from 6.0. Language mode stays 5 (`swiftLanguageModes: [.v5]`).
- Swift 6.1.2 toolchain installed on the Linux machine: PlebusKit builds and tests here.

## Not verified / needs the Mac
- 01: `xcodegen` and the first app build.

## Questions for Milan
-
