# Custom form renderers — compile, embed, run

> **Status: written (plugin author reference).** Host integration:
> [`@inflowenger/plugin-sandbox`](../04-frontend/plugin-sandbox.md). Declarative
> default: [Forms — a node with its own UI](forms-and-ui.md).

JSON Schema + JSON Forms + `x-inflow-ui` should carry most plugin dialogs. A **code
renderer** is the escape hatch when the UI must measure, draw, or host a widget vocabulary
JSON Forms does not have.

You still ship the same **`jsonschema` / `jsonui` pair** on `FormBuilder`. They are the data
contract and the fallback when the bundle fails. You **add** an optional **`renderer`**
descriptor and a **single self-contained ES module** the host loads into
[`@inflowenger/plugin-sandbox`](../04-frontend/plugin-sandbox.md).

Today the production host that runs code renderers is **FloMorphic** (`PluginForm.vue`). Any
other `inflowv1` product can adopt the same npm packages; until it does, the host falls back
to the declarative form.

Exhaustive wire shape, SDK tables, and Go embed examples:
[plugin-catalog — custom form renderers](https://github.com/Inflowenger/plugin-catalog/blob/main/docs/custom-form-renderers.md).
Runnable layout: [plugin-ui-renderer-sample](https://github.com/Inflowenger/plugin-ui-renderer-sample).

---

## Compile guests — `@inflowenger/ui-compile`

Public npm CLI in [`inflow-js/packages/ui-compile`](https://github.com/Inflowenger/inflow-js/tree/master/packages/ui-compile).
**No inflow-js git clone** is required in your plugin repo.

```sh
# one-off from plugin root (auto-discovers ui/vue/main.ts, ui/react.ts)
npx @inflowenger/ui-compile

# explicit tree (same layout as plugin-ui-renderer-sample)
npx @inflowenger/ui-compile ./ui
npx @inflowenger/ui-compile './ui/*'

# single entry
npx @inflowenger/ui-compile ./ui/vue/main.ts -o ./ui/renderer-vue.js
```

Add to `package.json` for repeatable builds:

```json
{
  "devDependencies": {
    "@inflowenger/ui-compile": "^0.1.1"
  },
  "scripts": {
    "build:ui": "ui-compile ./ui"
  }
}
```

### Default outputs

| Entry | Default output |
|-------|----------------|
| `ui/vue/main.ts` | `ui/renderer-vue.js` |
| `ui/react.ts` | `ui/renderer-react.js` |
| `ui/my-panel.ts` | `ui/renderer-my-panel.js` |

Each output is **one ES module with no bare imports** — everything the guest needs is
bundled so Worker and iframe sandboxes can load it without a host `node_modules` tree.

### CLI flags

| Flag | Meaning |
|------|---------|
| `-o`, `--out` | Output path (single input only) |
| `-C`, `--cwd` | Project root (default: current directory) |
| `-h`, `--help` | Usage |

### Requirements

- **Node 20+**
- **Vue guests:** `vue` is resolved through this package — `npm install -D @inflowenger/ui-compile` is enough to compile.
- **React guests:** `react` and `react-dom` must be in **your** plugin repo (typically devDependencies).

### Guest source conventions

Keep normal framework sources (e.g. Vue SFC + `main.ts` that does
`createApp(App, { ctx }).mount(ctx.root)`). The guest API (`ctx.root`, `ctx.data`,
`ctx.updateData`, `ctx.call`, themed `ctx.document.createElement`, …) is defined by
[`@inflowenger/plugin-sandbox/guest`](https://github.com/Inflowenger/inflow-js/tree/master/packages/plugin-sandbox).

Vite settings that matter (enforced by the CLI): **bundle everything** (`external: []`),
**one entry per output file** (shared chunks break sandboxes). Details in
[`plugin-sandbox` README — building the bundle](https://github.com/Inflowenger/inflow-js/tree/master/packages/plugin-sandbox#building-the-bundle).

---

## Embed in the plugin (all three SDKs)

After `ui-compile`, attach the `.js` to `FormBuilder.renderer`:

| Language | Typical helper |
|----------|----------------|
| Go | `formkit.MustRendererFS` / `RendererURL` + `IntegrityOf` (**go-plugin-sdk v0.2.9+**) |
| Node | `mustRendererFile` / `rendererURL` + `integrityOf` |
| Python | `must_renderer_file` / `renderer_url` + `integrity_of` |

Go can `go:embed` the built file; Node and Python read it from disk at start-up or serve it
over HTTPS with an SRI hash on the wire.

The **`renderer` field must survive extension sync** in FloMorphic (`flomorphic-api` stores
it on stamped node forms), not only live `@form` fetches — otherwise custom UI disappears
offline or after sync.

---

## Package roles (do not swap them)

| Package | Who installs it | Role |
|---------|-----------------|------|
| `@inflowenger/ui-compile` | **Plugin author** (devDependency) | **Build** guest `.js` in the plugin repo |
| `@inflowenger/plugin-sandbox` | **Host app** (FloMorphic WAPP, …) | **Run** guest in the drawer |
| `@inflowenger/plugin-form-builder` | **Host app** | **Render** declarative `x-inflow-ui` forms |

---

## When you still clone inflow-js

Plugin authors normally **do not** clone the monorepo. Clone or fork only when you:

- run **`inflow-js/lab`** (Sandboxed Renderers page),
- match the lab pipeline via `pnpm --filter @inflowenger/lab build:guests`, or
- change `plugin-sandbox` / `plugin-form-builder` themselves.

Decision tree and host vs author commands:
[`inflow-js/docs/creating-plugin-forms.md`](https://github.com/Inflowenger/inflow-js/blob/master/docs/creating-plugin-forms.md).

---

## Source material

[`packages/ui-compile/README.md`](https://github.com/Inflowenger/inflow-js/tree/master/packages/ui-compile),
[`packages/ui-compile` on npm](https://www.npmjs.com/package/@inflowenger/ui-compile),
`plugin-catalog/docs/custom-form-renderers.md`, SDK `form-builder.md` (Go / Node / Python),
[`plugin-ui-renderer-sample`](https://github.com/Inflowenger/plugin-ui-renderer-sample),
`go-plugin-sdk/formkit/renderer.go`.