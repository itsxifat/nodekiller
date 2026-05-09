# NodeKiller

Free gigabytes of disk space by finding and deleting development junk folders — `node_modules`, `.next`, `dist`, `build`, `target`, and more — across all your projects at once.

## Features

- **Sidebar view** — grouped by project, each folder shows size and last-modified date
- **One-click delete** — inline trash button on every row, no confirmation prompt by default
- **Checkbox multi-select** — tick several folders, then hit Delete Selected
- **Delete All** — wipe every found folder in a single click
- **Scan any folder** — not just the open workspace; scan a whole parent directory
- **16 built-in patterns** — covers Node, Python, Rust, Flutter, Gradle, and more
- **Cross-platform** — Windows, macOS, Linux
- **Safe by design** — refuses to delete outside the scanned root or paths shallower than 3 segments

## Usage

1. Click the **broom icon** in the Activity Bar
2. The sidebar auto-scans your open workspace and lists all junk folders with sizes
3. To scan a different root, click the **search icon** in the panel toolbar and pick a folder
4. Delete a single folder: click the **trash icon** on any row
5. Delete multiple: tick checkboxes → click the **✓ toolbar button**
6. Delete everything: click the **trash toolbar button**

## Settings

Open **File → Preferences → Settings** and search for `nodekiller`.

| Setting | Default | Description |
|---|---|---|
| `nodekiller.patterns` | 16 patterns | Folder names to detect as junk |
| `nodekiller.excludePaths` | `[]` | Absolute paths to never touch |
| `nodekiller.confirmBeforeDelete` | `false` | Show confirmation before deleting |
| `nodekiller.scanDepth` | `5` | Max recursion depth |

### Default patterns

`node_modules` · `.next` · `dist` · `build` · `out` · `.cache` · `.turbo` · `.parcel-cache` · `.vite` · `.nuxt` · `coverage` · `__pycache__` · `.pytest_cache` · `target` · `.gradle` · `.dart_tool`

### Adding custom patterns

```json
"nodekiller.patterns": [
  "node_modules", ".next", "dist", ".myCustomBuildDir"
]
```

### Excluding paths

```json
"nodekiller.excludePaths": [
  "/home/user/projects/keep-this/node_modules"
]
```

### Enable confirmation dialogs

```json
"nodekiller.confirmBeforeDelete": true
```

## Known issues

- On Windows, files locked by another process (EBUSY / EPERM) are skipped — a notification lists which folders failed. Close any terminals or processes using those folders and retry.
- Size shown is the size *at scan time*. If files change between scan and delete the freed amount may differ slightly.

## Requirements

VS Code 1.80.0 or newer. No internet connection required.
