# Reference frames

Captured from the **live from-source dev install** on 2026-10-02 with Playwright
(headless Chromium, 2560×1440, deviceScaleFactor 1, dark theme, sidebar expanded) against
`http://localhost:5173` — Vite dev server, API on `:8025`, Infra on `:8022`.

## These are reference, not final

They are correct for **layout, labels, framing and proportions**. They are *not* shippable:

- **The data is real internal project data** — Venapce, Jev-Judge, ClickHouse-Dev,
  MCP-Whitelist-Enforcement-Test and others. Every frame must be reshot against
  `ep<N>-start.db` with Northwind demo data before anything is published.
- The version chip reads **`dev`**, not a release number.
- The editor shows **"Unsaved changes"** on open without anything having been touched.

## What they confirm

Three things the written chapter had wrong, now corrected:

| | |
| --- | --- |
| The editor keeps the header and sidebar | `chromeless` is declared in the router but never consumed |
| The toolbar button is **`Runs`**, not `Processes` | It opens a per-flow popover of live runs |
| The palette has **NODES / PLUGINS tabs** | Not one list with plugin accordions appended. The PLUGINS tab only exists once something is imported |

## Reproducing

The capture script is [`../capture.js`](../capture.js):

```bash
npx playwright install chromium
NODE_PATH=<npx-cache>/node_modules OUT=./screenshots node shoot.js
```

`addInitScript` sets `flomorphic:theme` to `"dark"` and `flomorphic:sidebarCollapsed` to
`false` before the app boots, so no theme-toggle click is needed and every frame is consistent.

Routes are hash-based (`#/workflows`, `#/settings/node-registry`, …) because the SPA uses
`createWebHashHistory` — it has to run from a static host, a sub-path or a `file://` path.

## Inventory

| File | Route / action |
| --- | --- |
| `ep2-01-workflows.png` | `#/workflows` |
| `ep2-02-extensions.png` | `#/extensions` |
| `ep2-03-node-settings.png` | `#/node-settings` |
| `ep2-04-memory.png` | `#/memory` |
| `ep2-05-contexts.png` | `#/contexts` |
| `ep2-06-prompts.png` | `#/prompts` |
| `ep2-07-human-task.png` | `#/human-tasks` |
| `ep2-08-processes.png` | `#/processes` |
| `ep2-09-connect.png` | `#/connect` |
| `ep2-10-settings.png` | `#/settings`, top |
| `ep2-10b-settings-scrolled.png` | `#/settings`, scrolled to Engine resources |
| `ep2-11-node-registry.png` | `#/settings/node-registry` |
| `ep2-12-editor.png` | editor, as opened |
| `ep2-13-editor-fit.png` | editor after **Fit** — the reference frame for toolbar and palette crops |
| `ep2-14-ai-build-dialog.png` | **Build with AI** dialog |
| `ep2-15-ai-connect-dialog.png` | **AI connect** dialog |
| `ep2-16-sidebar-collapsed.png` | sidebar collapsed to the 60px rail |

Nothing was clicked that mutates state: no Save, no Run, no delete. The two dialogs are
read-only until *Add to canvas*, which was never pressed.
