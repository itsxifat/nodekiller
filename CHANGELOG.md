# Changelog

## [0.1.0] — 2025-05-07

### Added
- Sidebar view in the Activity Bar showing detected junk folders grouped by project
- Recursive scanner with 16 built-in patterns (node_modules, .next, dist, build, target, etc.)
- Real-time size calculation displayed per folder and per project
- One-click inline delete button on every folder row
- Checkbox multi-select with "Delete Selected" toolbar button
- "Delete All" toolbar button to wipe everything found in one go
- "Scan Folder…" command to scan any directory on disk
- Auto-scan of the current workspace on activation
- Right-click context menu: Delete / Open in Explorer / Reveal in VS Code
- Progress notification during scan and deletion
- Status bar message showing total space freed after deletion
- Safety guardrails: refuses to delete outside scan root or paths with fewer than 3 segments
- EBUSY / EPERM handling on Windows — logs failures and continues
- Four settings: `patterns`, `excludePaths`, `confirmBeforeDelete`, `scanDepth`
