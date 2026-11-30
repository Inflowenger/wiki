# Sandboxed plugin UI — `@inflowenger/plugin-sandbox`

> **Status: written (developer reference).** Production use today: **FloMorphic**
> (`flomorphic-wapp/src/components/plugin/PluginForm.vue`).

Declarative forms are the default — see [Dynamic forms](plugin-form-builder.md).
When JSON Forms cannot describe a dialog, a plugin adds an optional **`renderer`**
field on the same `FormBuilder` document and ships a compiled ES module. This
package runs that module in isolation and keeps the host's theme.

```sh
pnpm add @inflowenger/plugin-sandbox
pnpm add vue   # peer — the host is Vue 3 today (FloMorphic)
```

---

## Wire field

Absent `renderer` ⇒ JSON Forms. Present ⇒ one of:

| `type` | Runs in | Prefer when |
|--------|---------|-------------|
| `remote` | Web Worker, tree mirrored into host DOM | Almost always — inherits CSS/theme |
| `iframe` | Sandboxed frame with its own document | Canvas, layout measurement, heavy widgets |

Exactly one of `module` (URL) or `code` (inline) is set. URL modules should carry
`integrity` (`sha384-…`).

Full contract and SDK helpers (Go / Node / Python):
[plugin-catalog — custom form renderers](https://github.com/Inflowenger/plugin-catalog/blob/main/docs/custom-form-renderers.md).

---

## Host integration

```vue
import { resolveRenderer, PluginSandbox } from '@inflowenger/plugin-sandbox'

const resolved = computed(() => resolveRenderer(form.renderer))

<PluginSandbox
  v-if="resolved.type !== 'jsonforms'"
  :renderer="form.renderer"
  :schema="parsedSchema"
  :data="body"
  :call="pluginFn"
  :settings="settingsProfile"
/>
<!-- #fallback: declarative InflowForm with the same schema -->
```

FloMorphic threads `renderer` through extension sync (`flomorphic-api`) so
cached node forms keep the descriptor — not only live `@form` fetches.

---

## Guest module

Default export `mount(ctx)` (or framework mount on `ctx.root`). The guest API
(`ctx.call`, `ctx.data`, `ctx.updateData`, themed `ctx.document.createElement`, …)
is documented in
[`packages/plugin-sandbox/README.md`](https://github.com/Inflowenger/inflow-js/tree/master/packages/plugin-sandbox).

**Build one ES module, no bare imports.** Plugin authors use the published CLI
[`@inflowenger/ui-compile`](https://www.npmjs.com/package/@inflowenger/ui-compile) — not
a clone of this monorepo. Full workflow:
[Custom form renderers](../03-plugins/custom-form-renderers.md).

```sh
npx @inflowenger/ui-compile          # auto: ui/vue/main.ts, ui/react.ts if present
npx @inflowenger/ui-compile ./ui     # → ui/renderer-vue.js, …
npm install -D @inflowenger/ui-compile && npm run build:ui   # package.json script
```

| Entry | Default output |
|-------|----------------|
| `ui/vue/main.ts` | `ui/renderer-vue.js` |
| `ui/react.ts` | `ui/renderer-react.js` |
| `ui/<name>.ts` | `ui/renderer-<name>.js` |

React guests need `react` + `react-dom` in the plugin repo; Vue compile needs only
`ui-compile`. Node **20+**.

Contributors hacking **inflow-js** use `pnpm --filter @inflowenger/lab build:guests`
instead of the npm CLI.

Embed in Go with `formkit.MustRendererFS`; Node/Python with `mustRendererFile`. See
[plugin-catalog — custom form renderers](https://github.com/Inflowenger/plugin-catalog/blob/main/docs/custom-form-renderers.md).

---

## Source material

[`inflow-js/packages/plugin-sandbox`](https://github.com/Inflowenger/inflow-js/tree/master/packages/plugin-sandbox),
[`inflow-js/lab`](https://github.com/Inflowenger/inflow-js/tree/master/lab),
[`plugin-ui-renderer-sample`](https://github.com/Inflowenger/plugin-ui-renderer-sample),
[`packages/ui-compile`](https://github.com/Inflowenger/inflow-js/tree/master/packages/ui-compile),
`book/03-plugins/custom-form-renderers.md`, `go-plugin-sdk/formkit/renderer.go`,
`plugin-catalog/docs/custom-form-renderers.md`.