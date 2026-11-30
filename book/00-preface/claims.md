# What Inflowenger claims

> **The page to read before you say what this is.**
>
> Every claim the ecosystem makes, in one place, with **what backs it** and **what it does
> not cover** beside it. Written to be reviewed, corrected and argued with — not to persuade.

Positioning is not a paragraph you write once; it is a set of claims, each of which is
either defensible or not. This chapter is the inventory. It exists so that *"what exactly
are we, and where do we stand?"* is answered by reading one page rather than by
reconstructing the answer from eight parts of the book.

## How to read it

Three rules govern this page, and they are what keep it usable:

1. **No claim without a backing reference.** Every row names the chapter, the code or the
   test that makes it true. A claim with nothing in that column is not a claim yet — it is
   an intention, and it belongs in the [thesis](the-thesis.md) until it has one.
2. **Every claim carries its limit.** The right-hand column is not a disclaimer; it is the
   part that makes the rest credible. If a limit is missing, nobody has looked hard enough.
3. **Comparisons are segment-aware, never scoreboards.** Other systems occupy other
   segments. The only comparative claim made here is about *where a mechanism lives*, not
   about who has more — see [§ Where we stand](#4--where-we-stand).

> **Where the authority is.** Claims backed by **code** cite a repository path, and that
> code is the authority. Claims backed by a book chapter cite the chapter; several of those
> chapters are still **outlines**, which means the claim is agreed and the prose is pending
> — not that the claim is unverified. Where the two disagree, the code wins and the chapter
> is wrong.

---

## The short answer

If there are thirty seconds:

> **Inflowenger is a computational model and runtime for software whose logic is a durable,
> cyclic graph over living context — not an automation app.** Its products, FloMorphic and
> Venapce, are samples of what the model produces; anyone can build their own, including
> something Camunda-shaped or n8n-shaped, because the vocabulary belongs to the host
> product rather than to the runtime.

If there are two minutes, add the three structural facts that distinguish it from everything
it gets compared to:

- **Context is the unit of execution** — a run is the evolution of one durable document,
  not a call stack that dies with the process.
- **The graph is cyclic and the nodes are real** — a loop is an edge, and an Extrinsic node
  *is* a subject your own service answers on. It is a control layer over backends that
  already exist, not a diagram above them.
- **The runtime holds nothing** — no domain state, no timers, no history. That is what
  makes it embeddable, and it is also the honest cost.

And the sentence to use when someone asks what it is *for*:

> A product team that already has a backend uses it to make their own users' processes a
> living, inspectable artifact — authored on their canvas, in their vocabulary, over their
> database.

---

## 1 · Identity claims — what we are

| # | The claim | What backs it | What it does not mean |
| --- | --- | --- | --- |
| I1 | Inflowenger is a **computational model**, not an application | [the computational model](../01-platform/computational-model.md): context / workflows / fractals / adapters | There is no UI to log into. Someone must build the product on it |
| I2 | **FloMorphic is a sample**, not the thing itself — one product built on the runtime | [how FloMorphic was built](../05-flomorphic/how-it-was-built.md), [build your own workflow product](../02-fusion/build-a-workflow-product.md) | FloMorphic is not the reference implementation of a *standard*; it is one set of choices |
| I3 | Nothing in the runtime is **reserved** for our own products | [customization](../07-architecture/customization.md), [builtin nodes are plugins](../05-flomorphic/builtin-nodes.md) | Not that every seam is documented yet — several chapters are outlines |
| I4 | The AI nodes have **no privileged access** — they are ordinary plugins | [builtin nodes are plugins](../05-flomorphic/builtin-nodes.md) | Not that any model is bundled; models are yours to bring |
| I5 | **Everything you build *with* is open** (Apache-2.0): `inflow-fusion`, the three SDKs, the `inflowv1` protocol, the frontend packages, FloMorphic's API and canvas, the catalog. **Infra and Fractal are closed source**, documented by their contracts — subjects, endpoints, guarantees | [about this book](index.md), repository licences | **Never say "it is open source" unqualified.** Say what is open and what is contract-documented, in that order |
| I5b | **Self-hosted, with no hosted-only capability** holding the interesting part back | [what FloMorphic is § 4](../05-flomorphic/what-it-is.md) | Closed-source ≠ hosted-only: you run the engine yourself, you just do not get its source |
| I6 | The discipline is **flow engineering**, and the user is a flow engineer | [the thesis § 5](the-thesis.md), *Flow Engineering Is an Architecture* | **Not** a no-code tool for wiring a mailbox to a chat channel. That is a different, good product |

---

## 2 · Structural claims — the architecture, not the feature list

These six are the ones worth defending in a room. Every other claim on this page is a
consequence of one of them.

| # | The claim | What backs it | The limit |
| --- | --- | --- | --- |
| S1 | **Context is the unit of execution.** A run is the continuous evolution of one durable document; nodes read and write it rather than passing values along edges | [computational model § 1](../01-platform/computational-model.md), fractal-core `engine/process.go` (`docHeader`, `docContext`) | Every node completion is a context write — that throughput is the real bottleneck ([scaling § 6](../07-architecture/scaling.md)) |
| S2 | **Not a DAG.** The graph is cyclic and durable: a loop is a backward edge plus a condition, bounded by `ProcessNodeLimit` rather than by acyclicity | [coverage § control flow](../02-fusion/coverage.md), [the thesis § 5](the-thesis.md) | A runaway loop is bounded by a node-visit cap, not by analysis. Nobody proves termination for you |
| S3 | **Nodes and edges are real.** An Extrinsic node *is* a subject your service answers on; a Plugin node *is* a process you deployed. The graph is a dynamic control layer over existing backends, not a model of them | [the backend contract](../02-fusion/the-backend-contract.md), [attaching legacy](../07-architecture/attaching-legacy.md) | Your backend must be reachable over request/reply. A system that cannot answer a subject needs a plugin in front of it |
| S4 | **A closed primitive set** — six primitives, five compiled and one live; a product's vocabulary is authored on top, never added to the engine | [the six primitives](../01-platform/the-six-primitives.md), [node primitives](../02-fusion/node-primitives.md), [coverage](../02-fusion/coverage.md) | The claim is that the *axes* are exhaustive, not that six is elegant. [Coverage](../02-fusion/coverage.md) names the awkward cases rather than hiding them |
| S5 | **The engine holds no domain state.** Everything durable is in the context document your backend owns, which is why a second engine instance needs no coordination | [scaling § 1](../07-architecture/scaling.md), [fractal](../01-platform/fractal.md) | The runtime therefore guarantees no timers, no retries and no replay. See [§ 5](#5--what-we-do-not-claim) |
| S6 | **Isolation is enforced by the substrate.** A space *is* a NATS account; a plugin's credentials are scoped to its own subject prefix | [spaces and isolation](../07-architecture/spaces-and-isolation.md), Infra's `PluginCredentialStrictPermission` | A forgotten scope is a connection that will not authorise — loud, not silent. But operators still have to issue credentials correctly |

---

## 3 · Capability claims — what it actually does

### The plugin layer

| # | The claim | What backs it | The limit |
| --- | --- | --- | --- |
| C1 | A plugin node is a **live process**, not a compiled rule — holding connections, pools, background loops | [Part III overview](../03-plugins/index.md), [`inflowv1`](../03-plugins/inflowv1-protocol.md) | It is your process to deploy, monitor and scale. Sharing one `PLUGIN_ID` across instances is a recorded open question ([scaling § 4](../07-architecture/scaling.md)) |
| C2 | Every action **ships its own UI** — a JSON Schema + UI Schema form the host renders, with fields that call back into the plugin *while the form is open* | [forms and UI](../03-plugins/forms-and-ui.md), [`plugin-form-builder`](../04-frontend/plugin-form-builder.md) | The host must render it. A product that does not use the form builder has to implement the contract itself |
| C3 | A plugin holds **no user credentials** — it declares what a connection needs; the platform stores the profile and folds it into each call | [Part III overview](../03-plugins/index.md) | Secrets still live somewhere: in the platform's settings store, which is the host's to protect |
| C4 | **Four classes of long-running work**, all from ordinary actions: in-job, cross-run, cross-flow, ambient | [long-running work](../03-plugins/long-running-work.md) | No durable timer: something must re-enter the node. One job's command budget is ~1500 |
| C5 | **Three SDKs, one wire** — Go, Node, Python are indistinguishable to the runtime | [the SDK matrix](../03-plugins/sdk-matrix.md), [SDK spec](../03-plugins/plugin-sdk-spec.md) | Python is beta; feature parity is tracked per-feature, not assumed |

### Control, decision and AI

| # | The claim | What backs it | The limit |
| --- | --- | --- | --- |
| C6 | **One routing mechanism, three deciders** — tags on transitions, driven by a contract, a backend reply or a job | [tag routing](../02-fusion/tag-routing.md) | There is no branch *node type*, which surprises people arriving from BPMN |
| C7 | **The model proposes, the graph decides.** A model's callable functions are bound to ports the author drew; it cannot invent a third edge | [the AI harness § 2](../05-flomorphic/ai-harness.md) | The model can still choose the wrong drawn port. The guarantee is about the corridor, not the judgment |
| C8 | **Reasoner and decider are different nodes.** A calibrated decider cannot refuse to answer, and below `min_confidence` it routes `_exception` with its scores attached | [the AI harness § 2 and § 7](../05-flomorphic/ai-harness.md), [the exception port](../02-fusion/tag-routing.md#the-exception-port--fail-and-still-route) | A threshold is a real bound, not a correctness proof |
| C9 | RAG, agent loops, memory, tool use, guardrails and multi-agent need **no runtime support** — each is nodes over one context | [the AI harness](../05-flomorphic/ai-harness.md) | "No runtime support" means no engine feature, not no work. You still draw them |
| C10 | **Policy is evaluated outside the model** — Rego contracts before or after it | [the AI harness § 7](../05-flomorphic/ai-harness.md), [node primitives](../02-fusion/node-primitives.md) | Rego is a real language with a real learning curve |

### Observability and change

| # | The claim | What backs it | The limit |
| --- | --- | --- | --- |
| C11 | **The run's record is its state**, not a log about it: the executed path, the reason per branch, and the data are one object | [observing a run](../02-fusion/observing-a-run.md), [flow-trace](../04-frontend/flow-trace.md), [log taxonomy](../04-frontend/log-categories.md) | There is no time-travel debugger: you read a snapshot, you do not step backward through one |
| C12 | A long node shows **progress**, not a spinner — percent plus a frame the plugin author defines | [log taxonomy § progress](../04-frontend/log-categories.md#progress--a-job-reporting-as-it-goes), [long-running § Class I](../03-plugins/long-running-work.md#class-i--in-job-the-plugin-holds-the-job-open) | Cadence is the author's problem, with a command ceiling behind it |
| C13 | **Update · integrate · extend — no redeploy.** Change the process by editing the flow; attach a system by answering a subject; add a capability by installing a plugin | [customization](../07-architecture/customization.md), [attaching legacy](../07-architecture/attaching-legacy.md), *Flow Engineering Is an Architecture* | Versioning a flow that has **live runs** against it is an unsolved problem ([the thesis § 6](the-thesis.md)) |
| C14 | The whole platform reaches the browser as **two npm packages and a socket** | [Part IV overview](../04-frontend/index.md), [build a process product](../04-frontend/build-a-process-product.md) | Your canvas, your design system, your work |

### Scale and deployment

| # | The claim | What backs it | The limit |
| --- | --- | --- | --- |
| C15 | **The same artifact runs on a laptop and in a cluster without changing shape** | [topology](../01-platform/topology.md), [scaling](../07-architecture/scaling.md) | "Without changing shape" is about the artifact, not about your database's capacity |
| C16 | **Engine scale-out is additive**: start a second Fractal, it registers with Infra, new runs round-robin — no code change, no inter-instance coordination | [scaling § 1](../07-architecture/scaling.md) | Instance *count* is rarely the constraint, which also means adding instances rarely fixes a slow run |
| C17 | **Infra clusters** and NATS clusters; traffic can be tagged and pinned to specific Fractals | [scaling § 2–3](../07-architecture/scaling.md) (`FRACTAL_TAGS`, `PinResource`, `INFRA_CLUSTER`) | Enterprise shapes are documented as outlines today |
| C18 | The honest bottleneck ordering is **your context store, then NATS, then plugins, then engine count** | [scaling § 6](../07-architecture/scaling.md) | Stated plainly because the first item is the host's, not ours |
| C19 | A decade-old system can **join** the graph without a rewrite or a migration | [attaching legacy](../07-architecture/attaching-legacy.md), [the wire](../02-fusion/the-wire.md) | It must speak request/reply, and someone must write the handlers |

---

## 4 · Where we stand

Two things make this section honest rather than promotional, and both must survive any edit:

**Each system below is in its own segment.** The analogy to keep in mind is programming
languages: Rust, Java, C++ and Go are all multi-paradigm and all do concurrency, but nothing
in the first three is *what concurrency is* in Go, because goroutines and channels are the
language's own model rather than a library. Each has its own scope. The only useful question
is "how is the thing expressed there, and how here?"

**The two hard bars come from our own public argument** (*Flow Engineering Is an
Architecture*): **real loops** and **durable long-running**. They are not a wishlist — the
original 2024 definition of a flow (iterative, multi-agent, self-refining) requires both.

| | Segment | Real loops | Durable long-running | The third axis: change model |
| --- | --- | --- | --- | --- |
| **Inflowenger / FloMorphic** | a model others build products on | ✅ emergent — an edge plus a condition | ✅ context snapshot + resume (host-scheduled) | **update · integrate · extend — no redeploy** |
| **n8n** | a finished automation app | ⚠️ back-wire / loop node over a DAG | ⚠️ Wait node parks the *execution* | flow edits live; a new stance is a feature request |
| **Camunda 8 / Zeebe** | a BPMN engine | ✅ in the notation; the instance is the container | ✅ engine-held, instance-bound | a new BPMN element |
| **Temporal** | durable-execution SDK + service | ✅ a language loop | ✅ the gold standard, platform-held | redeploy (code) |
| **LangGraph** | an agent framework | ✅ conditional edges | ✅ checkpointer | redeploy (code) |
| **Airflow** | a data-pipeline scheduler | ✗ acyclic per run | ⚠️ reschedule / deferrable + a Trigger class | redeploy (code) |

**How to state the result without overclaiming.** Three families clear both bars:
code frameworks (LangGraph, Temporal), the BPMN engine, and this. Of those, this is the only
one where the process is a **governed, visual, no-redeploy artifact that belongs to the host
product's vocabulary** — and that is a difference of segment, not of score. Anyone needing
platform-guaranteed durability should use a platform that provides it, reached from a plugin
if a graph should drive it.

### Segment coverage, stated per segment

| Segment | Our coverage | What is genuinely missing |
| --- | --- | --- |
| **Automation app** (n8n-shaped) | **Full in kind** — canvas, palette, catalogue, generated forms, AI harness, MCP | Catalogue *size*. [Integration count is a vanity metric](../03-plugins/catalog.md) is an argument, not a substitute |
| **Process orchestration** (Camunda-shaped) | **Full functionally** — human-in-the-loop, contracts, executed path with a reason per branch, per-tenant isolation | Compliance *signalling*: a notation auditors recognise, DMN artifacts, process mining |
| **Durable execution** (Temporal-shaped) | **Shapes yes, guarantees no** — the four long-running classes express the patterns | Engine-held durable timers, retries, replay. A deliberate refusal, not a gap |
| **Data pipelines** (Airflow-shaped) | **Partial** — scheduled triggers, scope fan-out, DB/vector/HTTP plugins | Backfill, dataset lineage, Python-native authoring |
| **Agent framework** (LangGraph-shaped) | **Full, and visual** — cyclic, durable, model bounded by drawn ports | A code-first ergonomics story for programmers who want no canvas |

---

## 5 · What we do not claim

The most useful section on the page. Say these before someone else does.

| Not claimed | Why, and where it is written down |
| --- | --- |
| **Durability guarantees in the engine** | No durable timer, no retry policy, no replay. Durability is the context document plus *your* scheduled rows ([the backend contract](../02-fusion/the-backend-contract.md)) |
| **Exactly-once** | A re-entry may re-execute an action; a handle is what prevents duplicate work ([long-running § the limits](../03-plugins/long-running-work.md#the-limits)) |
| **Safe versioning of flows with live runs** | Named as an open problem in [the thesis § 6](the-thesis.md). It matters more, not less, when runs last weeks |
| **Time-travel debugging** | You can read a run's state; you cannot step backward through it ([observing a run](../02-fusion/observing-a-run.md)) |
| **Sub-second scheduling** | Belongs inside one streaming job, not in the graph ([coverage § the awkward cases](../02-fusion/coverage.md#the-awkward-cases-stated-plainly)) |
| **A compliance or audit certification** | The *record* is strong; the paperwork and the recognised notation are not ours |
| **An integration catalogue the size of an incumbent's** | True today, and [deliberately not the metric we compete on](../03-plugins/catalog.md) |
| **That the engine is the bottleneck we optimise** | The context store is first ([scaling § 6](../07-architecture/scaling.md)). Saying otherwise would send people to the wrong fix |
| **A no-code product for everyone** | It assumes the flow-engineering vocabulary. Stated as a boundary, not an apology ([I6](#1--identity-claims--what-we-are)) |
| **That the book is finished** | Several chapters are outlines. The code is the authority where they disagree |

---

## 6 · The five questions, with short answers

For when the page is being used rather than read.

**"How is this different from n8n?"**
> Segment, not feature list. n8n is a finished app an operator logs into; this is the model
> a product team builds *their* app on, in their own vocabulary. The structural difference
> is that the graph here is cyclic and the nodes are real — an Extrinsic node is a subject
> your service already answers on.

**"Why not just use Temporal?"**
> If you need a platform to guarantee your long-running state, use Temporal — and drive it
> from a plugin if a graph should orchestrate it. The case for this is when the process has
> to arrive as a node in a product *you* are selling, authored by your users, over your
> database.

**"Is this BPMN?"**
> No, and the difference is the point. BPMN's bet was that analysts model and developers
> implement; the diagram ends up being an artifact *about* the implementation. Here the
> graph *is* the control flow, the vocabulary belongs to the host product rather than to a
> standard, and a custom step ships its own UI — something BPMN has no contract for.

**"Do I have to migrate?"**
> No. Your backend joins the graph by answering a subject. The center of gravity moves from
> code to context one governed process at a time ([attaching legacy](../07-architecture/attaching-legacy.md)).

**"Who is it for?"**
> A product team with a backend and users who have processes. Not an individual automating
> their inbox — that is a good product and a different one.

---

## 7 · Claim hygiene

Rules for editing this page, so it stays worth trusting:

- **Add the backing reference in the same commit as the claim.** A row whose middle column
  is empty gets deleted, not researched later.
- **Add the limit in the same commit too.** A claim with no limit has not been examined.
- **No comparative superlatives.** "Better than", "the only platform that", "unlike every
  other" — all out. Name the segment and describe the mechanism.
- **When the code changes, this page is a review item.** Especially §2 and §5: a new engine
  guarantee moves a row out of *what we do not claim*, and that is a positioning change, not
  a changelog entry.
- **The public voice lives elsewhere.** This is the inventory; the narrative versions are
  [*Context-Oriented Software Development*](the-thesis.md) and *Flow Engineering Is an
  Architecture* in `inflow-vue/inflow-nuxt/content/blog/`. A new public claim is derived
  from this page, never the reverse.

## Next

- **[The thesis](the-thesis.md)** — the narrative form of §2: software as a graph over
  living context, and what it costs.
- **[The coverage argument](../02-fusion/coverage.md)** — the per-requirement audit that
  backs S4, requirement by requirement.
- **[Long-running work](../03-plugins/long-running-work.md)** — C4 in full, including the
  segment-aware comparison this page summarises.
- **[Scaling out](../07-architecture/scaling.md)** — C15–C18, with the bottleneck ordering.

**Source material:** this book, the repositories it documents, and the positioning posts in
`inflow-vue/inflow-nuxt/content/blog/` — in particular
*Context-Oriented Software Development* (the Software V3 / COSD framing) and
*Flow Engineering Is an Architecture, Not a Prompting Trick* (the two hard bars, the third
axis, and the market map).
