# Episode 2 — Orientation, and the assistant

**Target** 20 min · **Narration** ~3,000 words @150 wpm · **Shots** 24 ·
**Chapter** [02-orientation.md](../../book/08-flomorphic-guide/02-orientation.md)

**Start state** `ep2-start.db` — the Northwind install with nothing built yet: no flows, no
stores, Postgres plugin **not** registered (that is ep3). Sidebar **expanded** for this whole
episode.

> **Reference frames in [`screenshots/`](screenshots/) are from the live dev install**, not
> the Northwind demo. They are correct for *layout, labels and framing*; the data in them must
> not ship. Reshoot each against `ep2-start.db`.

---

## Cold open · 0:00–0:35

### 2.1 — The two hands · canvas, then a chat window · 0:35
**On screen** — Split: the FloMorphic canvas left, an assistant chat right. A node appears on
the canvas; the same node is described in the chat.
**Do** — Pre-recorded, cut together in post. Nothing live.
**Say**
> In the last episode we installed FloMorphic. In this one we learn our way around it — and
> we pick up a second pair of hands.
>
> Everything in this series gets built twice over. Once by hand, on a canvas. Once by talking
> to an assistant. Neither one is the real way. They are peers on the same API, and by the end
> of this episode you will have both working.

---

## Part 1 · The chrome · 0:35–4:00

### 2.2 — The three fixed pieces · `#/workflows` · 0:30
**Frame** `ep2-01-workflows.png`
**On screen** — Workflows list, sidebar expanded, empty state.
**Do** — Land on the page. Don't move the mouse yet.
**Say**
> Three fixed pieces. A header across the top. A sidebar down the left. And the page itself.
> That's the whole frame, and it never changes.

### 2.3 — The header, and the badge that matters · header · 1:05
**Frame** crop from `ep2-01-workflows.png`, top strip
**On screen** — Zoomed to the header: sidebar toggle, logo, Connected badge, theme toggle,
version chip.
**Do** — Slow pan left to right. Pause on the badge for two full seconds.
**Say**
> Left to right: a toggle that collapses the sidebar to an icon rail. The logo, which is a
> link home. And on the right, three things — a status badge, a theme toggle, and the version.
>
> That badge is the one to learn. It says **Connected**, in green. That means this canvas is
> talking to the FloMorphic API. If it said **Local**, in grey, the app would be running
> standalone, saving into your browser, and nothing you built would ever run.
>
> Here's the part that catches people. *Connected* does not mean *it works*. There are two
> separate questions. Is there a backend — that's this badge. And is there an engine that can
> actually execute a flow — that's somewhere else entirely, and we'll go look at it in a
> minute.
>
> Two axes. Telling them apart is the single biggest time-saver in this whole series.

### 2.4 — Build · `#/workflows` → `#/extensions` → `#/node-settings` · 1:15
**Frames** `ep2-01-workflows.png`, `ep2-02-extensions.png`, `ep2-03-node-settings.png`
**Do** — Click each in turn. Pause 3s on each page before clicking the next.
**Say**
> The sidebar reads as a sentence. You **build** a thing, over **data**, then you **operate**
> it.
>
> Build is three items. **Workflows** — every flow you own, and the editor behind it. This is
> the product; it's where you'll spend your time.
>
> **Extensions** — third-party plugins registered in this install. Empty right now. Next
> episode we put Postgres and MySQL in here.
>
> And **Node Settings**. This is the one people skip and then regret. A settings profile is
> where a connection lives — a database host, a provider token — and a node on the canvas
> references it *by id*. So two things follow. Credentials never sit on the graph. And a flow
> you export carries no secret, which is why you can commit one to a public repo.

### 2.5 — Data · `#/memory` → `#/contexts` → `#/prompts` · 1:00
**Frames** `ep2-04-memory.png`, `ep2-05-contexts.png`, `ep2-06-prompts.png`
**Say**
> Data is three more. **Memory** holds vector and document store definitions, and a browser for
> the rows inside them. Episode five lives here.
>
> **Contexts** — and this is the important one for debugging. A context is the JSON document a
> run reads and writes. When a flow does something you didn't expect, this is where the truth
> is. Not the logs. The context.
>
> **Prompts** is a template library with variable placeholders.

### 2.6 — Operate · `#/human-tasks` → `#/processes` · 0:40
**Frames** `ep2-07-human-task.png`, `ep2-08-processes.png`
**Say**
> And Operate. **Human Task** — singular, note — is the queue that a human-in-the-loop node
> feeds. When a flow stops and waits for a person, the question lands here. That's episode six.
>
> **Processes** is every run: status, duration, error, and a jump straight to the context it
> carried.

### 2.7 — Connect · `#/connect` · 0:35
**Frame** `ep2-09-connect.png`
**Say**
> Two items in the footer. **Connect** is not an OAuth screen for one provider — it's a
> gateway. FloMorphic reaches a large catalogue of SaaS providers through it, and it holds the
> handshakes, the token refresh and the keys, so your workflows and your plugins never touch a
> provider credential.
>
> We won't use it in this series. Know it exists, because some plugins in the catalog depend
> on it and are marked FloMorphic-only for exactly that reason.

### 2.8 — Settings, and the check nobody finds · `#/settings` · 1:20
**Frames** `ep2-10-settings.png`, `ep2-10b-settings-scrolled.png`
**Do** — Land on Settings. Scroll slowly to **Engine resources**. Stop there. Don't scroll past.
**Say**
> **Settings** has six sections, and two of them matter today.
>
> **Backend** tells you the same thing the header badge did, plus the API address it resolved.
> That's axis one.
>
> And this — **Engine resources** — is axis two. These are the engine instances a run gets
> dispatched to, read live from the platform. Dispatch round-robins across the pool, and you
> can pin one if you want every run going to the same place.
>
> If this list is empty, nothing you build in episodes five and six will ever run. The flow
> will save. The run will appear. And it will sit there at *scheduled*, forever, with no error
> anywhere.
>
> This is the check nobody finds on their own. Look at it now, before you need it.
**Watch out** — Do **not** reveal the API Secret Key or any provider token on screen.

### 2.9 — Node Registry · `#/settings/node-registry` · 0:35
**Frame** `ep2-11-node-registry.png`
**Say**
> One more, through Settings: the **Node Registry**. It defines the nodes that make up the
> palette. Builtins ship with FloMorphic and get seeded the first time it runs; extensions are
> plugins that users import.
>
> Which tells you something structural. The palette is data — rows in a table — not a
> hardcoded list. You won't edit this. In episode four you'll watch a plugin you wrote show up
> in it.

---

## Part 2 · The canvas · 4:00–10:00

### 2.10 — The editor keeps its chrome · `#/workflows/<id>` · 0:25
**Frame** `ep2-12-editor.png`
**Do** — Open an existing flow.
**Say**
> Open a workflow and the editor takes over the page — but look: the header is still there,
> the sidebar is still there. It's a page like any other. It just adds its own toolbar row.

### 2.11 — The toolbar, group by group · toolbar crop · 1:40
**Frame** crop from `ep2-13-editor-fit.png`, toolbar strip
**Do** — Pan across the toolbar, pausing on each divider-separated group.
**Say**
> Left: a back arrow, the workflow's name as an editable field, and a hint when you have
> unsaved changes.
>
> Right, five groups, and the order is deliberate.
>
> **AI build** and **AI connect** come first, as a pair. We'll spend real time on both in a
> minute.
>
> Then view controls. **Tidy** re-lays the whole graph out left to right — and it replaces
> anything you placed by hand, so know that before you press it. **Fit** frames everything.
> **Map** toggles a minimap.
>
> Then document actions. **Import**, **Export** — which downloads the design as JSON, including
> edits you haven't saved — and **Snapshot**, which saves a PNG of the entire graph. That's how
> every diagram in the FloMorphic cookbook was made.
>
> Then runtime. **Runs** opens a popover of the live runs on *this* flow. **Logs** only appears
> when you're connected to a backend, and it carries a red badge with an error count. And
> **Run**.
>
> And **Save**, on its own at the end.

### 2.12 — The palette has two tabs · palette crop · 1:10
**Frame** crop from `ep2-13-editor-fit.png`, palette panel
**Do** — Pan down the NODES list slowly. Then point at the PLUGINS tab.
**Say**
> The palette floats on the canvas, and it has two tabs.
>
> **Nodes** is the builtins, grouped by intent. Flow. AI and logic. Stores. Integrations.
> Human. Fifteen cards, each with a one-line description — and each annotated with the runtime
> primitive it compiles down to.
>
> That annotation is the thing to notice. The product is showing you its own compiler output.
> Fifteen nodes on this palette, and between them they use all six primitives the engine can
> execute. Nothing was added to the runtime to make any of these work.
>
> And then **Plugins** — which only exists once you've imported something. On a fresh install
> there's one tab. That absence is itself information: it's telling you what this install can
> and can't reach.
**Watch out** — On `ep2-start.db` the PLUGINS tab will be **absent**. That is correct and the
narration says so. Do not reshoot against an install that has plugins.

### 2.13 — Three fields on every node · inspector · 1:15
**Do** — Click a node. The inspector opens on the right. Point at title, key, scope.
**Say**
> Click any node and an inspector opens on the right. Whatever kind of node it is, three
> fields are always the same.
>
> **Title** is the label. **Key** is where this node's output gets written into the context.
> And **scope** is the slice of context this node reads and writes.
>
> Scope does far more work than it looks like. It's a JSONPath — and its *cardinality* decides
> how many times the node runs. `$` runs it once, over everything. But point it at
> `$.records[*]` and the node runs once per element. One pass per record, queued inside the one
> node.
>
> That's how you iterate a collection here. There is no loop node. We'll use this constantly in
> episode five, and we'll hit the one rule that limits it.

### 2.14 — Where triggers live · Start node drawer · 0:30
**Do** — Select the Start node, open its drawer, show the trigger section. Do not create one.
**Say**
> One thing that isn't in a menu: triggers. A flow's webhook and its schedule live in the
> **Start node's drawer**. One trigger per flow — and in episode five that constraint turns
> into an architecture.

### 2.15 — Watching a run · canvas + log drawer · 0:45
**Do** — Pre-recorded run from the demo install, cut in. Canvas animates, log drawer streams.
**Say**
> Press Run, pick a context document, and the canvas animates while the log drawer streams
> underneath.
>
> That movement isn't a built-in feature of the product. It's an npm package called flow-trace,
> doing exactly what it would do inside *your* application. Nothing about live run visualisation
> is reserved for FloMorphic.
**Watch out** — Costs an LLM call. Record once, reuse the footage.

---

## Part 3 · The two AI paths · 10:00–18:30

### 2.16 — AI build is not what it looks like · `Build with AI` dialog · 1:30
**Frame** `ep2-14-ai-build-dialog.png`
**Do** — Click **AI build**. Let the dialog settle. Point at "14 nodes already on canvas".
**Say**
> **AI build.** And the first thing to say about it is what it does *not* do.
>
> It does not call a model. There's no API key here, and nothing you type leaves your machine.
>
> What it does is generate a *prompt*. Box one: describe what you want. Then **Copy designer
> prompt** — and look at what that prompt carries. This install's real node catalog. The wiring
> rules. Any plugins you've imported. And the ids of the nodes already on this canvas — see,
> up here, it says *fourteen nodes already on canvas*.
>
> So the model wires into what's actually here, instead of inventing nodes that don't exist in
> your install.
>
> You run that prompt wherever you already have a model. A chat tab. A desktop app. A
> subscription you're already paying for. Then you paste the answer back into box two.

### 2.17 — The preview is the feature · dialog, step 3 · 1:10
**Do** — Paste a prepared patch. Step 3 *Review* appears and fills in live as it parses.
**Say**
> And here's the part that makes this safe. Box three — **Review** — fills in as you type.
> There's no validate button; it's just derived.
>
> An unknown node kind gets dropped, and named. An edge leaving a port that doesn't exist gets
> dropped, and named. And the things a model genuinely cannot know — which settings profile,
> which store, which server URL — come back as warnings for you to fill in.
>
> Nothing is added until you press **Add to canvas**. The model proposes. You decide.
**Watch out** — Have the patch JSON in the clipboard beforehand. Do not type it on camera.

### 2.18 — The second path · `AI connect` dialog · 0:50
**Frame** `ep2-15-ai-connect-dialog.png`
**Do** — Close AI build. Click **AI connect**. Show both tabs.
**Say**
> Its partner button is **AI connect**, and it's pure help — two tabs explaining the two ways
> in.
>
> The first is what we just did. The second is the bigger one: FloMorphic's API *is* an MCP
> server. Point Claude, or Codex, or Cursor at this install and the assistant can reach in
> directly.

### 2.19 — Connecting it · terminal · 0:45
**Do** — Type the command live. Then `/mcp` in Claude Code to list the tools.
**Say**
> One command.
>
> `claude mcp add --transport http flomorphic http://localhost:8026/mcp`
>
> No bridge — Claude Code speaks this transport natively. Claude Desktop connects by URL
> through its connector settings. Cursor takes the same URL in its config.
>
> And now `/mcp` lists the tools.
**Watch out** — If `AUTH_ENABLED=true`, a token goes on this command. Use a throwaway.

### 2.20 — Don't conflate the two directions · slide · 0:40
**Do** — Slide, no UI.
**Say**
> One distinction to get straight now, because it catches everyone within an hour.
>
> FloMorphic **as** an MCP server: your assistant is the client, this install is the server,
> and it's for designing and running and inspecting flows.
>
> FloMorphic's **MCP node**: the *flow* is the client, and some external server is the server.
> That's a node you put on a canvas.
>
> Same three letters. Completely different things.

### 2.21 — The tool catalog · slide · 0:40
**Say**
> The tools are all prefixed `flo_`, and they mirror the whole REST surface — workflows,
> contexts, runs, memory stores, triggers, human tasks, prompts, settings profiles, extensions.
> Read and write for every one.
>
> Plus the designer tools, which are the same brain the AI build dialog uses. `flo_get_design_guide`
> returns the *exact* guidance that dialog builds its prompt from.

### 2.22 — The prompt pattern · slide + chat · 1:30
**Say**
> Here's the shape you'll reuse for every flow in this series. Four moves.
>
> **Build.** And the single highest-leverage instruction in the whole series is this: *make it
> read the guide first*. Models that skip it invent node kinds and wire ports that don't exist.
> Then plan — not apply — and read the problems list it hands back.
>
> **Debug.** Get the process, get the context, and compare against the workflow. The context is
> the truth.
>
> **Test.** Build a context document by hand with exactly the JSON a real trigger would deliver,
> then start a run against it. That's how you test a webhook flow without firing a webhook.
>
> **Amend.** Read it first, keep the node ids, plan before you apply.
>
> Build, debug, test, amend. By episode four you'll be writing these yourself.

---

## Part 4 · Prove it · 18:30–20:00

### 2.23 — Design, run, inspect · chat + canvas · 1:10
**Do** — In the assistant: design guide → apply patch → upsert context → start process → get
context. Cut to the canvas to show the flow that appeared.
**Say**
> Let's prove the whole thing works before we start the real build.
>
> Load the design guide. Apply a two-node flow — a start node, and an LLM node that summarises
> some text. Read the problems list.
>
> Create a context with a paragraph in it. Start a run. And read the context back.
>
> There's the summary. And there — on the canvas — is the flow, which I never drew.

### 2.24 — Checkpoint · slide · 0:20
**Say**
> That's orientation. You've got an assistant that lists `flo_` tools, one throwaway flow that
> ran, and a context document with its output in it.
>
> Next episode we stop playing and meet the organisation we're building a brain for.

---

## Pre-flight

- [ ] `ep2-start.db` restored. No flows, no stores, no plugins.
- [ ] Sidebar **expanded**. Theme **dark**. Zoom 100%.
- [ ] LLM provider profile exists and has been used once today.
- [ ] Patch JSON for 2.17 in the clipboard.
- [ ] Run footage for 2.15 already recorded.
- [ ] Engine resources shows ≥1 resource — otherwise 2.23 cannot complete.
- [ ] `history -c`, fresh terminal, shortened prompt.

## Known gotchas

| | |
| --- | --- |
| **"Unsaved changes" on open** | The editor can mark a freshly-opened flow dirty before you touch anything. Either accept it or open, save once, and reload before rolling |
| **PLUGINS tab absent** | Correct on `ep2-start.db`. 2.12's narration depends on it |
| **`Runs` ≠ Processes** | The toolbar button opens a per-flow popover. The sidebar item is the global list. Don't say "jumps to Processes" |
| **Dialog screenshots dim the background** | The modal overlay darkens the canvas. Fine on video, poor as a still — crop to the dialog for slides |
