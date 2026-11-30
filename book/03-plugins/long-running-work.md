# Long-running work — four kinds of time, one node type

> **A plugin is not a function call. It is a process with an opinion about time.**
>
> Four stances fit behind one node type: do the work now; hold the job open and
> report progress; start work that **outlives the process** and observe it across runs;
> or name work that **outlives the flow entirely** and let any flow, any node, any
> process report on it. The graph never learns which one it got — it only sees ports,
> one of which may mean *not yet*.

Every workflow platform eventually meets the same wall. A user drops a node that calls
something slow — a code-property-graph build, a render, a migration, a nightly scan, a
human — and the platform's answer is a new node type: an *async task* node, a *poll* node,
a *wait for job* node, a *sensor*, each with bespoke engine support and its own semantics
to learn.

Inflowenger adds nothing. Long-running work is not a feature of the runtime; it is a
**property of a plugin action**, and the plugin node already has everything the case
needs:

- a **progress channel** open for the life of a job, whose vocabulary the plugin author
  defines;
- a **two-phase handshake**, so the plugin decides what the job *is* before the runtime is
  told about it;
- a **node memory** (`_registry`) that lives in the context document, not in the process;
- **routing from inside a job** (`next_tags`), so a job can say *not yet* and hand the
  branch to a different part of the graph;
- **context reads and writes by path**, so a handle to work can be left in the document
  for somebody else to pick up.

This chapter is the taxonomy those five compose into. It is deliberately a taxonomy and
not a recipe, because the mistake teams make here is not implementing one of these badly —
it is **implementing the wrong one**, usually the heaviest one, for work that wanted the
lightest.

It is also written for the **plugin developer**, not for the person who will later wire the
node. Each class is a low-level mechanism chosen on purpose for a use case that needs it,
and how much of the choice reaches a flow author is itself a decision the plugin makes —
[§ Whose decision each of these is](#whose-decision-each-of-these-is) covers that before
any of the mechanics.

---

## The taxonomy

One question produces it: **what does the work outlive?**

| | **Class I — In-job** | **Class II — Cross-run** | **Class III — Cross-flow** | **Class IV — Ambient** |
| --- | --- | --- | --- | --- |
| *Title* | **Live long work** | **Detached and observed** | **A named work item** | **Work the plugin owns** |
| The work outlives | nothing — it ends with the job | the **process** | the **flow** and its context document | every flow; no flow started it |
| Typical duration | seconds → tens of minutes | hours → days | hours → months | indefinite |
| Who starts it | this job | a previous run of **this node** | some flow, once | the plugin, at boot, or an outside event |
| Where the handle lives | nowhere — the job *is* the work | `_registry` (the document header, keyed by call site) | the work's own id, in a place both sides can read | the plugin's own side |
| `jobId` relationship | a uuid; irrelevant | `jobId` **is** the work's id (adopted) | `jobId` ≠ the work's id — deliberately | `jobId` is per observation |
| The engine during the wait | a live process, subscribed | **nothing is open** | **nothing is open** | **nothing is open** |
| What the flow sees | one node, a progress ring | a node with a *not yet* port | the same, in any flow | the same, in any flow |
| Reporting | `progress` frames, live | a committed snapshot per run | a committed snapshot per observer | a committed snapshot per observer |
| Cancellation | the work **should** die with the flow | the work should usually **survive** it | nobody's single flow may kill it | out of the flow's hands |
| Needs | nothing beyond `progress` | `_registry` + an adopted id + a *not yet* port | a shared **name**, and an observer action | an attach-and-report action |
| Chapter § | [§ Class I](#class-i--in-job-the-plugin-holds-the-job-open) | [§ Class II](#class-ii--cross-run-the-work-outlives-the-process) | [§ Class III](#class-iii--cross-flow-a-named-work-item) | [§ Class IV](#class-iv--ambient-work-no-flow-started) |

Two properties of this table are the argument of the whole chapter:

**The classes are an implementation detail of the action.** One plugin can hold all four.
A settings test is synchronous, an upload is Class I, a CPG build is Class II, the CPG
*itself* — a built graph many flows query for a month — is Class III, and the plugin's
queue consumer is Class IV. The flow author's entire interface to the choice is which
ports the node has.

**Nothing in the runtime names any of them.** There is no async node, no poll node, no job
type, no sensor. Everything below is composed from mechanisms that exist for other
reasons.

---

## Whose decision each of these is

Before the mechanisms, the three parties — because the classes above are not one
decision, and the chapter is useless if a reader takes them for a platform behaviour that
happens to them.

### 1 · The plugin developer decides which classes an action supports

This is a **low-level mechanism aimed at a deliberate use case**, and it belongs to
whoever writes the plugin. They are the only party who knows whether their service answers
in three milliseconds or three days, whether its ids survive a restart, whether two
observers of one work item are safe, and what an abandoned job costs. Everything in this
chapter is theirs to choose and theirs to guarantee.

> **It is not a switch to hand to someone who does not know what it does.** A flow author
> who selects "detach and observe" without understanding that something must come back and
> look again has drawn a flow that silently never finishes. Where the plugin exposes the
> choice at all, it exposes it with the guard rails on — a default that is safe, a
> description that says what the branch is for, and a port the author cannot help noticing.

### 2 · The flow author may be given the choice, as an action parameter

The stance does not have to be fixed at compile time. A plugin can put it in the action's
**form**, so the person wiring the node picks the mechanism that suits the job they have —
which is often the right design, because the same service call is a 3-second one for a
small input and a 6-hour one for a large one, and only the author knows which they are
submitting.

```go
// One action, three stances, chosen by whoever draws the node.
p.AddAction(sdkv1.Action{
    Method: "cpg.build",
    Title:  "Build CPG",
    // The form carries the choice; the handler honours it.
    //   mode = "wait"     → Class I: do it here, report progress, finish when done
    //   mode = "detach"   → Class II: start it, report state, route "pending"
    //   mode = "attach"   → Class III: observe work named in `graphId`, start nothing
    Middleware: sdkv1.Use(attachOrStart), // a no-op unless mode says otherwise
    RequestHandler: func(job sdkv1.Job) {
        in, err := sdkv1.CastRequestTo[BuildInput](job.Req.Data)
        if err != nil {
            job.DoneWithError(fmt.Sprintf("bad request: %v", err))
            return
        }
        switch in.Body.Mode {
        case "wait":
            buildInline(job, in) // blocks, reports frames — bounded by the run
        case "attach":
            observeNamed(job, in) // never starts anything
        default:
            observeOwn(job, in) // the detached default
        }
    },
    Outbound: []sdkv1.OutboundPort{
        {Title: "Done", Tags: []string{"ready"}},
        {Title: "Still running", Tags: []string{"pending"},
            Description: "Only reached in detach/attach mode — wire it to a delay or a re-check"},
        {Title: "Failed", Tags: []string{"_exception"}},
    },
})
```

Two obligations come with exposing it, and they are the plugin developer's:

- **The ports must cover the loosest mode.** A *pending* port exists whether or not this
  node's mode will ever route it, and its description has to say what the author must wire
  it to. An unexposed port is how a detached node becomes a dead end.
- **The safe mode is the default.** `wait` for work that fits, so an author who changes
  nothing gets the behaviour they expect, and reaches for `detach` on purpose.

### 3 · The host decides what a run's context is — and whether runs overlap

This is the one most easily mistaken for a platform rule, so it is worth being exact. The
context document is **named by whoever starts the run**:

```go
inflow.NewProcess([]string{startNode},
    inflow.WithFlowId(flowId),
    inflow.WithContextDocument(contextId), // required — the engine never invents one
    inflow.WithPID(pid),                   // the run's own id; defaults to a fresh uuid
)
```

`contextId` is **mandatory** (`NewProcess` refuses without it), the document behind it is
in **your** storage, and the engine only reads and writes it through your handlers
([the backend contract](../02-fusion/the-backend-contract.md)). So every arrangement below
is legitimate, and which one you get is a decision in your product, not in the runtime:

| The host launches… | Then | Suits |
| --- | --- | --- |
| a **fresh document per run** | every run is a clean slate; no node has a memory of a previous one | one-shot automation; nothing detached to reattach to |
| **one document per subject** (customer, asset, case, device) | a re-run over that subject finds its own last handle — this is what makes Class II work | a process that is *about* something, re-entered over time |
| **one document shared by several flows** | those flows read and write one body of data; each plugin node still has its **own** registry slot | a pipeline split across flows — ingest, decide, retire |
| **several runs concurrently over one document** | allowed, and it is the launcher who is asserting it is safe | parallel work over shared data, when the writes do not collide |

That last row is the one to be deliberate about rather than afraid of. Two parallel runs
over one document share the document, and a plugin node reached by both shares **one
registry slot** — so the handle in it is last-writer-wins. That is a constraint on
`_registry`, not on the platform: a design that genuinely wants parallel observation puts
the work's name in the document's **data**, where any number of readers is fine, and that
is exactly what [Class III](#class-iii--cross-flow-a-named-work-item) is. The rule is not
*don't*; the rule is **whoever launches it owns the claim that it is safe**, and the plugin
developer has to have made that possible.

> **Anything can go in the context, at any path.** A job is not confined to its own node's
> scope: `commit_on` (and `job.CmdSetOnPath`) take a JSON path, with `$this` resolved
> against the node's location. So a handle can be deposited exactly where another flow has
> agreed to look for it. The document is a shared, open workspace — the registry header is
> the only per-call-site part of it.

---

## The three budgets

Start with the constraints, because they are what sort a piece of work into a class. A
plugin node is bounded three times over, and each bound is the runtime protecting a run
from a plugin that hangs.

| Budget | Value | What trips it | Then |
| --- | --- | --- | --- |
| **Accept** | 15s (`initRequestTimeout`) | no `jobId` replied | the node fails: the plugin is unreachable |
| **Idle between commands** | the node's `idle_min` (`CancelAfterIdle`) — **15 minutes** as `nodes.NewPluginNode` builds it, which every compiler inherits, or `Settings.ExecuteTimeOut` in minutes when the field is left `0` | the job went quiet for that long | conclusion `long_time_without_command`; the node gives up on it |
| **The whole run** | `Settings.ExecuteTimeOut` | the clock | the process ends, whatever it was doing |

And one ceiling that is not a clock, which matters only to Class I and is documented in
[§ The command ceiling](#the-command-ceiling-1500): **about 1500 commands per job**, after
which the engine stops honouring them.

A plugin that blocks for six hours therefore has two bad options and two good ones:

- **Block silently** → the node is concluded `long_time_without_command` and the flow moves
  on while the job runs unwatched. The work is not lost — but nobody is holding its handle.
- **Block with keepalive progress it does not mean** → a live engine process is pinned open
  for an afternoon, every heartbeat is a round trip, a canvas node sits at 40% all
  afternoon, and the run still dies at `ExecuteTimeOut`. Nothing was gained but the
  illusion of attention.
- **Hold the job open and report progress that is true** — Class I. The right answer
  whenever the work *fits* inside the run's budget and somebody wants to watch it; the
  wrong answer the moment it does not fit, which is the whole difference between this
  option and the one above.
- **Do not block at all.** Report where the work has got to, route a *not yet* port, and
  finish the job in seconds — Classes II–IV.

The last is not a workaround. It is what the protocol was designed for, and fractal-core
says so at the accessor that serves `_registry`:

> *"A plugin's job can outlive the process that started it, so on the next run the plugin is
> handed back its own last jobId and can ask its own side how that job is getting on.
> Nothing here is per-execution — it is a node's memory."*
> — `engine/task_accessors.go`, `GetRegistry`

---

## Class I — In-job: the plugin holds the job open

> **The natural case, and the one that needs nothing.** No external service, no
> `_registry`, no ports, no re-entry. A plugin action that takes twenty minutes is
> already a long-running process, and the only thing it has to do about it is *say so*.

This is where most long-running work in Inflowenger actually lives, and it is the class
most often skipped past on the way to the clever one. A job is not a request/response
exchange — it is a **session**. Once the runtime has accepted a `jobId`, the engine holds
a subscription to that job's command subjects and will keep holding it as long as the job
keeps talking. There is no polling, no callback registration, no task row: the plugin just
does the work and narrates it.

A plugin that unpacks a 4 GB archive, walks ten thousand network devices, trains a small
model, or streams tokens out of an LLM is a long-running process of this class. Nothing is
detached. One flow, one process, one job, one node — for as long as the work takes, up to
the budgets above.

### Progress is the plugin author's own vocabulary

The whole mechanism is one command. From the plugin's side:

```go
func syncDevices(job sdkv1.Job) {
    in, _ := sdkv1.CastRequestTo[SyncInput](job.Req.Data)
    devices, err := inventory.List(job.Context(), in.Body.Site)
    if err != nil {
        job.DoneWithError(err.Error())
        return
    }

    total := len(devices)
    if total == 0 {
        job.Done(map[string]any{"ok": 0, "failed": 0, "site": in.Body.Site}, "sync")
        return
    }

    // The cadence comes off the WORK, not off the loop: one frame per percent,
    // so ten devices report ten times and ten thousand still report a hundred.
    step := max(total/100, 1)

    ok, failed := 0, 0
    for i, d := range devices {
        if job.Context().Err() != nil {
            return // stopped: the runtime is already gone — see § Cancellation
        }
        if err := push(job.Context(), d); err != nil {
            failed++
        } else {
            ok++
        }
        if i%step == 0 {
            // The percent, the words and the cadence are ALL the plugin's to choose.
            job.Progress(1+99*i/total, sdkv1.Frame{
                Title:   fmt.Sprintf("%d of %d devices", i+1, total),
                Content: d.Hostname,
            })
        }
    }

    job.Done(map[string]any{"ok": ok, "failed": failed, "site": in.Body.Site}, "sync")
}
```

That is a complete long-running node. Note what is *absent*: no middleware, no outbound
ports, no registry read, no id adoption, no delay node downstream, no scheduler.

What the plugin author decides — and nobody else can — is **what progress means**:

| The author chooses | The runtime's rule |
| --- | --- |
| **The percentage** and what it measures (items, bytes, stages, elapsed-over-estimate) | `1–99` is a frame; `100` or more **ends the job** and commits |
| **The words**: `Frame{Title, Content}` | rendered beside the ring; `Frame.Meta` is a reserved open bag for extras a specific plugin and a specific UI agree on |
| **The cadence** | each command resets the idle window; roughly 1500 commands per job in total |
| Whether a frame carries **data** | the protocol's progress payload has a `Details` field — a partial result on a frame — reachable through `job.Command(sdkv1.ProgressCommand, sdkv1.CommandPayload{…})`; `job.Progress` itself takes only a percent and a frame |

Three details are worth knowing exactly, because each one is a mistake somebody has made:

- **`Progress(0, …)` is a silent keepalive.** The engine acks it and logs nothing: percent
  `0` matches neither the terminal branch nor the frame branch
  (`engine/prim_nodes/plugin.go`). It resets the idle window without putting a line in the
  run's log — which is what you want from a heartbeat and *not* what you want from a
  progress report.
- **`Progress(100, …)` is not a progress report.** Anything above 99 is the terminal
  command: it commits `Details` at the node's scope and ends the job. The percent cap at
  99 exists so a UI that draws frames and node-exit from different events never renders a
  finished node that is still running
  ([log categories](../04-frontend/log-categories.md#progress--a-job-reporting-as-it-goes)).
- **A frame is a log, not state.** It streams to the canvas and into the run's log trail;
  it does **not** go into the context document. Anything a later node must read has to be
  committed — `job.Done(data, key)` at the end, or `job.CmdSetOnPath` along the way.

### What the flow author and the canvas see

One node, with a ring instead of a spinner. The `progress` log category carries
`percent`, `frame` and optional `details`, and
[`flow-trace`](../04-frontend/flow-trace.md) delivers them in order to whatever draws the
node. A twenty-minute Class I node is legible the whole way through — which is the actual
product reason to prefer it over detaching work that would have fit.

### The command ceiling (1500)

This is the one ceiling of Class I that is not a clock, and it is worth stating plainly
because its failure mode is confusing.

The engine counts the commands it handles for a job. From roughly the **1500th**, it stops
dispatching them: the command is answered `exceeded request`, an `anomaly` is reported,
and **nothing else happens** — no frame, no commit, no routing
(`engine/prim_nodes/plugin.go`, `reqCount >= 1500`). Because the check comes before the
command is dispatched, that includes the **terminal** command: a job that has spent its
budget cannot finish. The plugin believes it reported `Done`; the engine commits nothing;
the node ends on its idle window as `long_time_without_command`.

So the cadence is a design decision, not a taste:

| Cadence | Frames in an hour | Verdict |
| --- | --- | --- |
| every 100 ms | 36 000 | spends the budget in ~2.5 minutes, then the node cannot finish |
| every second | 3 600 | spends it in ~25 minutes |
| every 5 seconds | 720 | comfortable for a two-hour job |
| per item, 10 000 items | 10 000 | **wrong** — report every *n*th item, or per stage |

> **Rule of thumb.** Frames are for a human watching a node. Pick a cadence a human can
> read — a handful per minute — and derive it from the work (every 1 %, every stage, every
> *n*th item), never from the loop.

### Cancellation: here the work *should* die with the flow

Class I is the class where [`jobstop`](https://github.com/Inflowenger/go-plugin-sdk/blob/main/docs/jobs-and-commands.md#stopping-a-job-with-its-flow--package-jobstop)
earns its place. The work is inside the job, so a stopped flow means the work is waste: a
stream nobody will read, a paid call nobody will use, a lock nobody should still hold.

```go
Middleware: sdkv1.Use(stops.Middleware),   // files the job under its id
...
p.OnSignal(stops.OnSignal)                 // cancels its context on a stop
```

Then the handler's one obligation is to **check `ctx.Err()` and return without
reporting**. After a stop the runtime has concluded the node and stopped listening, so a
`Done` published into that silence is a request with no responder.

### When Class I is the wrong answer

| Symptom | The class it wanted |
| --- | --- |
| The work is longer than the run's `ExecuteTimeOut`, or longer than any sane `idle_min` | **II** |
| A restart, redeploy or user stop would throw away expensive progress | **II** |
| The flow is one of several that care about this work | **III** |
| The work is not really *started* by the flow at all | **IV** |
| The useful cadence is sub-second | Class I, with a *coarser* reported cadence — the frames are for a human, and the ceiling is real |

### Class I checklist

- [ ] The percent measures something the author can name, and never exceeds 99 before the end
- [ ] The cadence is derived from the work, and fits inside the command ceiling
- [ ] Frames carry words a human can read; anything a *node* must read is **committed**
- [ ] The handler honours `job.Context()` and returns **without reporting** after a stop
- [ ] `stops.Middleware` + `p.OnSignal(stops.OnSignal)`, registered **before** `Start()`
- [ ] `idle_min` on the node is larger than the longest quiet stretch the work can have

---

## Class II — Cross-run: the work outlives the process

> **The plugin as a middleman.** Work has been handed to something else — an external
> service, a queue, a farm — and the only sane thing a flow can do is *look*, report, and
> come back later.

This is the class the first version of this chapter described in full, and it remains the
canonical answer for *hours-to-days* work that one node owns. The plugin **returns
immediately** with the work's state, the flow's process finishes normally, the external
work carries on, and a **later run of the same node over the same context document** picks
the story up where it left off.

### 1 · What the plugin knows before it accepts

The execution request carries exactly two things:

```json
{ "_registry": { "jobId": "q-8f21c47b3d", "reqAt": 1782773000, "doneAt": 0, "conclusion": "done" },
  "body":      { "project": "acme/api", "query": "cpg.method.name(\"auth.*\")" } }
```

`body` is the node's form input. `_registry` is **the node's memory**: what the engine
recorded about this call site's previous run over this same context document.

Nothing else is available yet — and this is a protocol property, not an SDK limitation. The
runtime subscribes to a job's command subjects only once the plugin has replied a `jobId`,
so there is no context read, no progress and no routing until the job is accepted. The
accept stage has one input channel, and it is the one that remembers.

What the engine writes there (`engine/task.go`, `pluginTypeProcess`):

| Key | Written | Meaning |
| --- | --- | --- |
| `jobId` | at accept | the id this node's last run accepted — **the handle** |
| `reqAt` | at accept | unix seconds when that run began |
| `doneAt` | `0` at accept; a timestamp on a clean finish | `0` means that run did not finish cleanly |
| `conclusion` | when the job ends | `done`, `failure`, `flow_stop_by_user`, `timeout`, … |

Two properties of that memory matter as much as its contents:

- **It is keyed by call site.** The key is `"<flow instance>:<node id>"`
  (`registryKey` → `getNodeStoreKey`), so a `GoTo` that mounts the same sub-flow twice
  gives each copy its own entry and one call's handle cannot overwrite the other's.
  fractal-core tests exactly that (`engine/registry_test.go`).
- **It lives in the context document, not in a process.** Anything running over the same
  context sees it: a resumed run, a scheduled continuation, a loop edge. A run over a *new*
  document starts with an empty memory — correctly, because a new document means different
  work *by the host's own definition*. Which runs share a document is the host's call
  ([§ Whose decision each of these is](#3--the-host-decides-what-a-runs-context-is--and-whether-runs-overlap)),
  so Class II is a contract between a plugin that expects to find its handle again and a
  launcher that re-enters over the same document.

> **The scoping is the feature.** When the host gives each subject its own document — the
> usual arrangement, and its choice — one flow serving ten thousand subjects has ten
> thousand independent memories, because the memory is a slot in *each subject's* document
> rather than a slot on the flow. The nearest mechanism in a comparable app scopes its
> memory to the workflow instead —
> [§ How long-running work is provided elsewhere](#how-long-running-work-is-provided-elsewhere).

### 2 · Adopt the handle, or start new work

The accept-stage decision is one question: *does the external service still hold the work my
last run started?*

```go
// Runs before the job is accepted. Either adopts the previous run's job, or
// registers new work and adopts the id the service gives back.
func attachOrStart(ctx context.Context, job sdkv1.Job) (context.Context, error) {
    in, err := sdkv1.CastRequestTo[QueryInput](job.Req.Data)
    if err != nil {
        return nil, fmt.Errorf("bad request: %w", err)
    }

    if prev, ok := in.Registry["jobId"].(string); ok && prev != "" {
        if joern.Has(ctx, prev) {
            return sdkv1.WithJobIDContext(ctx, prev), nil // observe it; start nothing
        }
        log.Printf("joern: previous query %s is gone; starting a new one", prev)
    }

    queryId, err := joern.Register(ctx, in.Body.Project, in.Body.Query)
    if err != nil {
        return nil, fmt.Errorf("joern refused the query: %w", err)
    }
    return sdkv1.WithJobIDContext(ctx, queryId), nil
}
```

This is where the class leans on a second pattern: the job runs under **the external
service's own id**. The plugin registers the query, Joern answers `{"queryId": "…"}`, and
the plugin binds that as its `jobId` — so `_registry["jobId"]` is not a plugin-local token
but a handle the external service itself understands. No correlation table, nothing to lose
in a restart, and a handle that means the same thing on both sides for as long as the work
exists. The mechanics, constraints (an adopted id must be **at least 10 characters** and a
usable NATS subject token) and failure modes are in the SDK's
[external job identity](https://github.com/Inflowenger/go-plugin-sdk/blob/main/docs/external-job-identity.md).

> **Why "does it still hold it", not "is it still running".** A query that *finished* while
> nobody was looking must also be adopted — that run is the one that collects the result.

### 3 · Report, route, end

```go
func observe(job sdkv1.Job) {
    status, err := joern.Poll(job.Context(), job.JobId) // job.JobId IS the queryId
    switch {
    case err != nil:
        job.DoneWithError(err.Error())

    case status.Failed:
        job.CmdNextFilter([]string{"_exception"}) // fail the node AND route
        job.DoneWithErrorData(status.Error, map[string]any{"queryId": job.JobId}, "joern")

    case !status.Done:
        job.CmdNextFilter([]string{"pending"})    // a SUCCESSFUL "not yet"
        job.Done(map[string]any{"state": "running", "percent": status.Percent}, "joern")

    default:
        joern.Release(context.WithoutCancel(job.Context()), job.JobId)
        job.CmdNextFilter([]string{"ready"})
        job.Done(map[string]any{"state": "done", "result": status.Result}, "joern")
    }
}
```

Three outcomes, three ports, declared on the action so the canvas shows them before anything
runs — the same author-time declaration every other decider uses
([tag routing](../02-fusion/tag-routing.md#declared-outbound-ports--author-time-tag-routing)):

```go
Outbound: []sdkv1.OutboundPort{
    {Title: "Still running", Tags: []string{"pending"}},
    {Title: "Result ready",  Tags: []string{"ready"}},
    {Title: "Query failed",  Tags: []string{"_exception"}},
},
```

Two details carry most of the design:

**"Still running" is a success.** The job was asked to look, and it looked. Reporting a
failure there would be a lie about a healthy query, and would route the error branch for
work that is going fine. The *node* succeeded; the *work* is unfinished; those are different
facts, and the graph gets both — one as the conclusion, one as the selected port.

**The snapshot is committed, not just reported.** `Done(data, "joern")` commits at that key
on the node's scope, so the flow can read progress between runs: a dashboard, a contract
that escalates after N attempts, a human reading the context document. A bare `Done` with no
key commits nothing, and the next run finds an empty scope.

### 4 · The shape over time

```
run #1  09:00   accept: no memory → POST /query → q-8f21c47b3d
                observe: 2%  → commit → route "pending" → Done
                process ends (done).   registry: {jobId: q-8f21c47b3d, reqAt: …}
                                                      ▲
                ──── joern keeps building the CPG ────┼──────────────────────▶
                                                      │
run #2  09:30   accept: Has(q-8f21c47b3d) → adopt the SAME id
                observe: 38% → commit → route "pending" → Done
                                                      │
run #3  15:00   accept: adopt again                   │
                observe: done → commit result → release → route "ready" → Done
                                                      ▼
                the flow continues down the "ready" branch, six hours later,
                with the result on its context — and no process ever waited
```

**Nothing is pinned open between those runs.** No goroutine, no held connection, no engine
state, no timer thread. The economy is the same one that makes
[Continue After](../02-fusion/waiting.md#part-2--continue-after-a-delay-is-a-pattern-not-a-primitive)
cheap — *the run ended; a record survived it* — reached from the plugin's side instead of
the backend's.

### Who comes back and looks again

The plugin reports state. Something has to re-enter the node, and that is a **graph**
decision the pattern is deliberately indifferent to — and it is shared by Classes II, III
and IV:

| Shape | How it re-enters | Suits |
| --- | --- | --- |
| **Continue After** | the `pending` branch ends in a delay node; the backend records a row and resumes later over the same context | hours–days; the canonical answer |
| **A scheduled trigger** | a backend calls `NewProcess` on a tick, over the same context | a fixed cadence, many observations at once |
| **A loop edge + contract** | `pending` leads back to the node; a contract counts attempts in context | short waits, bounded retries |
| **An event** | a webhook from the service resumes the parked flow | when the service can call back |

All four are the same on the plugin's side: read the memory, adopt the handle, report,
route. The one requirement Class II adds is the one that makes a memory a memory:

> **Re-enter over the same context document.** `_registry` is a node's entry in that
> document's header. A resume, a scheduled continuation and a loop edge all satisfy this;
> a run launched with a different `contextId` does not — and the plugin will correctly
> start new upstream work. Since the `contextId` is the launcher's to pass, this is a line
> in the contract between your scheduler and your plugin, and it is worth writing down in
> both.

This is also where [the coverage argument](../02-fusion/coverage.md) gains a row. *Wait for
an external event* was listed as an **Extrinsic** that stops the branch plus a resume from a
webhook — a backend-side reduction. The plugin-side reduction is this class: the same
outcome with no park handler and no scheduler of its own, as long as something re-enters the
flow. Two reductions, no new primitive.

### Class II checklist

- [ ] A *not yet* port, declared in the action's outbound ports
- [ ] The accept stage reads `_registry["jobId"]` and adopts it **only if the service still
      holds that work**
- [ ] The adopted id is validated: ≥ 10 characters, a usable subject token, unique
      plugin-wide
- [ ] *Still running* ends as a **success** and routes the pending tag
- [ ] The state snapshot is **committed** to the node's scope, not merely reported
- [ ] The completing run commits the result and consumes the upstream work
- [ ] Upstream failure routes `_exception` **and** reports the failure with its partial state
- [ ] No stop middleware on the observer action, unless the single poll must really abort
- [ ] Re-entry is over the **same context document**, and the loop has a floor
- [ ] The stale-handle path is implemented and tested

---

## Class III — Cross-flow: a named work item

> **The work is bigger than the flow that started it.** A built code-property graph, a
> trained model, a migration, an open incident, a tenant-wide re-index: one piece of
> long-lived work that *many* flows, many nodes and many processes legitimately need to
> start, observe, use and finish — none of which owns it.

This is the most deliberate of the four, and the least suited to being discovered by
accident: a plugin developer reaches for it because a specific use case needs it, and then
decides how much of it a flow author ever sees. Read the rest of this section as notes for
that developer.

Class II has one owner: a single call site, remembering its own handle in one document.
That is the right shape for *this subject's* nightly scan. It is the wrong shape the moment
a second flow has a reason to care, and three ordinary situations make that happen:

- The work is **expensive and reusable.** A CPG for `acme/api` costs six hours; eleven
  different analysis flows want to query it.
- The work is **started by one flow and consumed by another.** An ingestion flow builds;
  a decision flow reads; an operations flow retires it.
- The work is **long enough to outlive the flow definition.** A ninety-day retention job
  will see the flow that started it edited, versioned or deleted.

### What crosses a document, and what does not

Two flows **can** share a context document — that is a normal arrangement and the host's
to arrange — and when they do they share all of its data. What they do *not* share is a
registry slot, because `_registry` is keyed `"<flow instance>:<node id>"` (`registryKey` in
`engine/task_accessors.go`). The header is per call site by design; the body is shared.
That split is the whole reason Class III exists, and it is a design decision rather than a
gap: a node's memory of its *own* last job must not be writable by a different node.

| Two runs… | Share a registry entry? | Share the document's data? | Why |
| --- | --- | --- | --- |

| same flow, same node, same document, one after another | **yes** | yes | identical key — this is Class II |
| same flow, same node, **different** documents | no | no | different documents, different headers |
| **different** flows, over one document | no | **yes** | the flow instance is in the registry key; the data is not keyed at all |
| the same sub-flow, mounted by two `GoTo`s | no | yes | each mount is its own namespace — deliberately |
| two **overlapping** runs of one flow over one document | yes — one slot, two writers | yes | the launcher is asserting this is safe |

So a second flow cannot inherit the first flow's handle through the node's memory, but it
can read it off the **document**, if the first flow put it somewhere both agreed on. The
name of the work travels as **data**, not as header — and once it does, the number of
flows, nodes and processes that may hold it is unbounded.

### The rule that forces the design: one live job per name

Class II adopts the work's id *as* the `jobId`. That works because exactly one job is ever
live against it: the node's own observer, once per run. It does not generalise, and the
reason is in the wire.

A job's `jobId` is its **command channel**: every command travels on
`inflow.cpu.<PLUGIN_ID>.<JOB_ID>.<cmd>`, and the engine subscribes to
`inflow.cpu.<PLUGIN_ID>.<JOB_ID>.>` for the life of the job
(`engine/prim_nodes/plugin.go`, `Init`). Two live jobs sharing one name therefore share one
subject: each engine process receives the other's progress, commits and routing — and the
plugin cannot even tell, because a command is a request and it reads the **first** reply.
Two runs would commit each other's snapshots and route each other's ports, silently. The
SDK's identity rules say this already — *unique plugin-wide* — and this is what it means.

> **The property to know.** A work item's **name** may be held by any number of flows,
> nodes and processes, over any span of time. A `jobId` may be carried by **one live job at
> a time**. Those are different requirements, which is why Class III keeps them as two
> different names — not because parallel observation is forbidden, but because it is
> perfectly fine *as long as each observer has its own job id*. Mint the uuid, pass the
> work's name as data, and two hundred concurrent observers are safe. Share the job id
> instead and two are not. The developer who shares a name deliberately is the one who has
> to own that claim.

There is a second, quieter reason, and it is the one that settles the design. The handle a
cross-flow observer needs usually lives in the **context document** — and a job cannot read
context until it is accepted, while the `jobId` is chosen *before* accept. Reading the
handle and naming the job are on opposite sides of the handshake. So:

| | Class II | Class III |
| --- | --- | --- |
| The work's name is obtained | at the accept stage, from `_registry` or a registration call | in the **handler**, from the request body or a context read |
| The job's name is | **the work's name** | an ordinary uuid |
| Concurrent observers | one | any number |
| Middleware needed | a namer | none |

### Where the work's name lives

Four places, in rough order of how often they are right:

| The handle lives in | How a node gets it | Suits |
| --- | --- | --- |
| **The context document** | the starting flow commits it (`job.Done(data, key)`); a later node's job reads it with `job.CmdGetScope("$.cpg.build.id")` | flows over one shared subject/document — a tenant, an asset, a case |
| **The node's form** | the author or the compiler puts a literal or a selector in `body`; the plugin's form can offer a **picker** that lists live work from the service | a standing work item a human chooses — "query the `acme/api` graph" |
| **Your backend** | the plugin asks through `job.CmdSvcCall("lookup.cpg", …)` and your handler answers from your own table | when the mapping is domain data, and belongs in your database |
| **The plugin's own side** | no handle travels at all: the job asks the service *by description* — "the newest ready graph for `acme/api`" | when the service can answer that question, which is the cheapest of all |

Note the last row. A great deal of cross-flow long-running work needs no handle plumbing
whatever, because the external service already indexes its own work by something the flow
knows. "Is there a ready CPG for this project?" is a better question than "what was the id
of the build some other flow started?", and it survives a lost document.

### An observer action anyone can wire

```go
// cpg.graph.state reports on a build NOBODY in this flow started.
// No middleware: the job keeps its own uuid, and the work's name is data.
p.AddAction(sdkv1.Action{
    Method: "cpg.graph.state",
    Title:  "CPG graph state",
    RequestHandler: func(job sdkv1.Job) {
        in, err := sdkv1.CastRequestTo[GraphInput](job.Req.Data)
        if err != nil {
            job.DoneWithError(fmt.Sprintf("bad request: %v", err))
            return
        }

        // The name of the work: from the form, or — when the form left it to the
        // flow — from the context document. This read is only possible HERE,
        // after accept.
        name := in.Body.GraphId
        if name == "" && in.Body.GraphIdPath != "" {
            // CmdGetScope answers the JSON encoding of whatever is at that path
            // (or an error): decode it, never type-assert it to a string.
            if raw, ok := job.CmdGetScope(in.Body.GraphIdPath).([]byte); ok {
                _ = sonic.Unmarshal(raw, &name)
            }
        }
        if name == "" {
            // Nothing to observe yet is a legitimate answer, and its own port.
            job.CmdNextFilter([]string{"absent"})
            job.Done(map[string]any{"state": "absent"}, "cpg")
            return
        }

        st, err := joern.Graph(job.Context(), name)
        switch {
        case err != nil:
            job.DoneWithError(err.Error())
        case st.Missing:
            job.CmdNextFilter([]string{"absent"})       // forgotten, retired, never built
            job.Done(map[string]any{"state": "absent", "graphId": name}, "cpg")
        case !st.Ready:
            job.CmdNextFilter([]string{"pending"})       // the shared "not yet"
            job.Done(map[string]any{"state": "building", "percent": st.Percent, "graphId": name}, "cpg")
        default:
            job.CmdNextFilter([]string{"ready"})
            job.Done(map[string]any{"state": "ready", "graphId": name, "builtAt": st.BuiltAt}, "cpg")
        }
    },
    Outbound: []sdkv1.OutboundPort{
        {Title: "Still building", Tags: []string{"pending"}},
        {Title: "Ready",          Tags: []string{"ready"}},
        {Title: "Not there",      Tags: []string{"absent"}, Description: "No such graph — build one, or escalate"},
    },
})
```

> **Reading context is not reading a variable.** A plugin node's `body` is handed to the
> plugin **verbatim** — the engine resolves `{{ $.a.b }}` variables in an Extrinsic node's
> operation data and in a plugin's own `svc` calls, not in a plugin node's form body. So a
> handle that lives in the document is fetched by the **job**, with `context/path`, and the
> reply is the JSON encoding of the value there (`null` when nothing is at that path). A
> form field that names a path — `GraphIdPath` above — is the usual way to let the flow
> author point at it.

Two things changed from Class II, and both are consequences of the invariant above, not
style: **no namer middleware**, and **a fourth outcome**. `absent` exists because a
cross-flow observer is the one that genuinely meets work it did not start and that is not
there — retired by another flow, swept by a TTL, never built at all. In Class II that case
collapses into "start it"; here, starting it may not be this flow's business.

### Fan-in: many flows, one work item

```
   flow A (ingest)        ──── starts ────▶  ┌──────────────────────────┐
   pid a1                                    │  cpg:acme/api            │
                                             │  one work item,          │
   flow B (daily audit)   ──── observes ───▶ │  named, outliving all    │
   pid b7, b8, b9 …                          │  of them                 │
                                             │                          │
   flow C (on-demand query, 40×/day)  ─────▶ │  40 concurrent observer  │
   pid c…                                    │  jobs, 40 uuids, one name│
                                             └──────────────────────────┘
   flow D (retire)        ──── releases ───▶             ✗
```

What makes this safe is that **every observation is complete in itself**: its own `jobId`,
its own process, its own node scope. Nothing is shared except the name and the service's
answer about it — so parallel observation needs no coordination, and two flows asking at
the same moment is an ordinary thing rather than a race. (They may even be two runs over
*one* document, as long as what each commits does not collide; that is the launcher's
claim to make.) Three consequences to design for:

- **Reads are free; the lifecycle is not.** Any flow may observe. *Starting* and
  *retiring* are privileged operations, and the design should say which flow owns them —
  usually a single *owner* flow, with every other flow holding a read-only action. Giving
  an observer the power to `Release` is how a work item eleven flows depend on disappears
  at 3 a.m.
- **Refcounting is the service's job, not the graph's.** If a work item must survive until
  the last interested flow is done, that bookkeeping belongs to the plugin or the service
  behind it. A graph cannot count its own observers — a flow can be deleted, re-authored
  or simply never run again, and nothing is published for *that*.
- **A TTL is the only honest backstop.** The same argument as Class II's third
  cancellation case, one level up: work that nobody will ever collect must expire on the
  service's clock.

### Reporting across many processes

A Class III work item is observed from many runs, each with its own `pid`, each writing
into its own document. What joins them in a human's view is the **name**, so put it
everywhere:

- in the **committed snapshot** (`graphId` above), so each document records what it was
  looking at;
- in the **progress frame** of any Class I node that works *on* the item, so the run log
  carries it;
- in the plugin's own logs, so the plugin's side of the story can be joined to the flows'.

That is the whole of cross-process reporting, and the reason it is this cheap is the one
from [external job identity](https://github.com/Inflowenger/go-plugin-sdk/blob/main/docs/external-job-identity.md):
one name for one piece of work, settled before anything is reported. Without it, joining
eleven flows' views of one build is a human matching timestamps.

### Class III checklist

- [ ] The work has **one name**, and the plugin never mints a second one for it
- [ ] The observer action keeps its own `jobId` — **no namer middleware** — so any number
      of flows may observe at once
- [ ] Where the name comes from is **in the form**: a literal, a picker, or a path into the
      document — not a convention a flow author has to guess
- [ ] The name arrives from the **body** or from a **context read in the handler**
- [ ] There is an `absent` outcome, with its own port, for work that is not there
- [ ] Starting and retiring live on **separate actions** from observing
- [ ] Nothing in an observer releases, consumes or cancels the shared work
- [ ] The service (or the plugin) owns expiry: a TTL, a sweeper, or a refcount
- [ ] Every committed snapshot and every frame carries the name

---

## Class IV — Ambient: work no flow started

> **The plugin *is* the long-running process.** Its lifetime is the deployment's, not any
> flow's. Flows do not start this work — they attach to it, ask about it, claim from it,
> and report.

The plugin layer's own definition says a plugin can hold "long life: a persistent process
[that] holds connections, runs background loops, and surfaces queues, webhooks, hardware or
third-party APIs as nodes on a canvas"
([Part III overview](index.md)). Class IV is that sentence taken seriously as a
long-running-work class: the work exists whether or not a flow is running, and a flow's job
is a window onto it.

| Shape | What the work is | What a flow's job does | What *pending* means |
| --- | --- | --- | --- |
| **A queue consumer** | a subscription the plugin holds continuously | claims the next item, or reports the depth | "nothing to consume yet" |
| **A webhook receiver** | an endpoint the plugin serves | reports what arrived since a cursor | "nothing has arrived" |
| **A standing session** | an SSH/serial/device session, a warm connection pool | runs a command on it, reports its health | "the session is not up" |
| **A human process** | an approval, a ticket, a review | reports whether anyone has answered | "nobody has answered yet" |
| **A collector** | a continuous sensing loop ([Venapce's collectors](../06-venapce/collectors.md)) | returns the latest frames | "no frames in this window" |

The protocol does not change at all. The node has a *not yet* port; the job reports and
ends in seconds; the graph decides what happens next. What changes is **where the state
lives** and **who may claim it**:

- **The plugin owns the memory.** There is no `_registry` to read, because no previous run
  of this node started anything. The plugin's own process — or its own store, or the
  service behind it — is the source of truth, and a flow's job is stateless against it.
- **Work is found by description, not by handle.** "The oldest unacknowledged alert for
  this tenant", "frames since this cursor", "the task for this case id". A handle may come
  back *out* of the job (and then becomes a Class III name, committed to the document), but
  one is rarely needed going in.
- **Claiming needs a lease, and the lease is the plugin's.** Two flows observing is
  harmless; two flows *consuming* the same queue item is a bug. A Class IV action that
  hands out work must claim it atomically on the plugin's side — and must expect the flow
  that claimed it to vanish, which is what makes the lease a lease rather than a flag.
- **Cancellation is out of the flow's hands.** Stopping a flow must not stop a queue
  consumer that eleven flows feed from. Class IV actions take no stop middleware for the
  *ambient* work; at most the one observation aborts.

> **The human case is the one to keep in mind**, because it is the proof that this is not
> about external services. A *Human in the Loop* step is long-running work with no
> machine doing anything at all: the state lives in a task store, *pending* means nobody has
> answered yet, and the flow re-enters when they do. FloMorphic implements it as an
> [Extrinsic that records a task and stops](../05-flomorphic/the-palette.md) — the
> backend-side reduction. The plugin-side reduction is this class, with the same ports and
> no scheduler of its own.

### Class IV checklist

- [ ] The ambient work's lifecycle is the **plugin's**, documented in its README
- [ ] No action assumes a previous run of its node started anything
- [ ] Anything that *consumes* work takes a lease, expects the claimer to vanish, and is idempotent
- [ ] No stop middleware kills the ambient work with a flow
- [ ] Handles that come *out* of a job are committed, so they can become Class III names
- [ ] The plugin's own state has a story for restart — a store, or a rebuild on boot

---

## Three names, kept apart

Most of the confusion in this area is one mistake: collapsing three different names into
one. They have different scopes and different uniqueness rules, and every class above is a
particular way of relating them.

| Name | What it identifies | Who mints it | Unique across | Lives in |
| --- | --- | --- | --- | --- |
| **`jobId`** | one accepted job — *one observation, one stretch of work* | the plugin, before accept (`sdkv1.JobID`, or a namer) | **live jobs of this plugin** | the wire: `inflow.cpu.<PLUGIN_ID>.<JOB_ID>.<cmd>` |
| **The work's name** | the long-running work itself | whoever starts the work — usually the external service | the work's whole lifetime | the service, the document, your backend |
| **The call-site key** | *which node, in which flow instance* | the engine (`registryKey`) | a context document | the document header — `_registry` |

Read the classes off that table:

- **Class I** needs only the first. The job *is* the work.
- **Class II** makes the first two **the same string**, which is why its memory is one
  field: `_registry["jobId"]` is simultaneously the job's name and the work's name.
- **Class III** keeps the first two **deliberately apart**, because many observations, and
  many flows, must be able to address one work item.
- **Class IV** has no third name at all, and often no second one travelling into the job.

> If you remember one sentence from this chapter: **adopt the work's name as your `jobId`
> only when exactly one job will ever hold it at a time.** Otherwise pass the work's name
> as data.

---

## Two reporting channels, and what each is for

Every class above reports twice, into two different places, and they are not
interchangeable.

| | **Progress frames** | **Committed snapshots** |
| --- | --- | --- |
| Command | `progress` (1–99), optionally with `details` | `commit`, or the terminal `Done(data, key)` |
| Goes to | the run's log stream → the canvas | the **context document** |
| Lifetime | the run that emitted it | as long as the document |
| Readable by | a human, a UI | the next node, a contract, the next run, another flow |
| Ordering | the event stream's (`flow-trace` deduplicates and orders) | last write wins at the path |
| Right for | "where is this up to, right now" | "what state is this work in, between runs" |
| Class | mostly **I** | **II**, **III**, **IV** |

The failure this prevents is specific and common: a detached observer that *reports* its
state with a progress frame and commits nothing. The frame streams past, the run ends, the
document is empty, and the next run has learned nothing — so the flow can neither escalate
after N attempts nor show the user how far along a six-hour build is. **A frame is for the
person watching; a commit is for the flow.** Long-running work needs both, and Classes
II–IV need the second one most.

---

## Cancellation, per class

Detached work usually must *not* be stopped, and that cuts differently in each class.

| Class | What a user stopping the flow should mean | Mechanism |
| --- | --- | --- |
| **I** | stop the work — it was only ever for this run | `stops.Middleware` + `p.OnSignal(stops.OnSignal)`; the handler checks `ctx.Err()` and **does not report** afterwards |
| **II** | stop *looking*; leave the work alone — the next run reattaches | **no** stop middleware. Add an upstream abort only when abandoned work costs money or capacity, and then from the signal handler, keyed on `sig.JobId` (which *is* the upstream id) |
| **III** | stop looking. Never touch the work — other flows depend on it | no stop middleware; no `Release` in an observer, ever |
| **IV** | stop this observation. The ambient work is not the flow's to kill | no stop middleware on the ambient work; a claimed item's **lease** expires on its own |

The case no signal covers, in every class from II on: work that nobody will *ever* collect,
because the flow was deleted, re-authored or simply never run again. Nothing is published
for that, and the honest answer is a **TTL on the service** or a sweeper that drops work
nothing has asked about since `reqAt + N`.

The plugin layer's stop capability
([`jobstop`](https://github.com/Inflowenger/go-plugin-sdk/blob/main/docs/jobs-and-commands.md#stopping-a-job-with-its-flow--package-jobstop))
exists for the first row and is a mistake in the other three. An observer job lasts
seconds, and the process ending is its normal case on every single run.

---

## Choosing a class

```
Does the work fit inside one run, and does anyone want to watch it?
│
├── yes, and it must not outlive the flow ──────────────────▶ CLASS I
│
└── no (hours, days, or it must survive a restart)
    │
    Who else cares about this work?
    │
    ├── only this node, on this subject ─────────────────────▶ CLASS II
    │
    ├── several flows / nodes / processes ───────────────────▶ CLASS III
    │
    └── nobody started it from a flow at all ────────────────▶ CLASS IV
```

A fifth answer is always available and frequently correct: **the work is not long-running,
it is just slow.** Four seconds is Class 0 — do it, return, and spend the design effort
elsewhere.

---

## Why none of this is a node type

The flow author sees a node. Depending on the action it may have a progress ring, or a
*Still running* port, or a *Not there* port. Behind that interface the plugin might be:

- doing the work itself and narrating it — Class I;
- registering and observing an external job — Class II;
- reporting on a named work item eleven flows share — Class III;
- fronting a queue, where *pending* means "not yet consumed" — Class IV;
- fronting a **human**, where *pending* means "nobody has answered yet" — also Class IV.

Same node type, same protocol, same two accept-stage inputs, same ports mechanism. The
runtime needed **no concept of asynchrony** to cover all five: it needed a progress
channel, a node memory, a way to name work that outlives a process, and routing from inside
a job — four mechanisms that exist for other reasons and compose.

Adding an *async node* instead would mean one more primitive to specify, version and
document — and it would still not cover the human row, or the cross-flow row, without
another two. In a finished app that is often the right trade: the vendor ships the two
stances its users actually need, names them clearly, and nobody writes a plugin. It is the
wrong trade for a runtime other products are built on, where every primitive is one more
thing each host's compiler must map and each host's users must learn
([the closed primitive set](../01-platform/the-six-primitives.md)). So the asynchrony goes
where the knowledge already is: **in the plugin.** Its author is the only party who knows
whether their service answers in three milliseconds or three days, and that knowledge stays
with the code that depends on it.

---

## How long-running work is provided elsewhere

This section exists to answer one question — *in similar models and apps, how is long
process provided?* — and then to say how it is provided here. It is **not** a scoreboard,
and it is important to say why, because a table of four systems invites being read as one.

> **None of these sits where another sits.** It is the same situation as comparing
> programming languages. Rust, Java, C++ and Go are all multi-paradigm and all do
> concurrency — but nothing in the first three is close to *what concurrency is* in Go,
> because Go's goroutines and channels are not a library in a general-purpose language,
> they are the language's own model. Each has its own scope, and the comparison worth
> making is "here is how the thing is expressed there, and here is how it is expressed
> here", never "here is who has more".

So before the mechanisms, the segments. Nothing below is an alternative to anything else
in the list:

| | What kind of thing it is | Whose hands it is in | What it is built to be good at |
| --- | --- | --- | --- |
| **n8n** | a finished automation **app** | an operator in n8n's own UI | a huge integration catalogue, reachable without writing code |
| **Temporal** | a durable-execution **SDK + service** | an engineer, in a programming language | not losing state, ever, across arbitrary failure |
| **Camunda 8 / Zeebe** | a **BPMN** engine | a process modeller, with developers behind them | standards-conformant, auditable business processes |
| **Airflow** | a **data-pipeline scheduler** | a data engineer, in Python | scheduled DAGs over datasets, with backfill |
| **Inflowenger** | a **computational model** other products are built on | a *product team*, whose own users then author flows | being embedded: the graph is someone else's product's domain logic |

Two structural facts sit underneath that table and are easy to lose in a list of product
names, so they are worth saying before the mechanisms:

**This is not a DAG system.** Airflow's unit is an acyclic graph per scheduled run; BPMN
tokens move through a modelled diagram. Here the graph is **cyclic and durable**: a loop is
a backward edge plus a condition, drawn by the author, iterating over one context document
([coverage § control flow](../02-fusion/coverage.md)), with `Settings.ProcessNodeLimit` as
the runaway bound rather than an acyclicity rule. That matters directly to this chapter —
*observe, route `pending`, come back* is a **cycle**, and a loop edge is one of the four
ways a Class II or III node is re-entered. In a DAG that shape has to become a new
scheduled run; here it is an edge.

**Nodes and edges are real, not a model of something real.** An Extrinsic node *is* a
subject your own service answers on; a Plugin node *is* a live process you deployed. The
graph is not a diagram sitting above your backend describing it — it is a **dynamic control
layer over backends that already exist**, which is why attaching a system you already run
is a compile-time mapping rather than a migration
([attaching legacy](../07-architecture/attaching-legacy.md)). BPMN's diagram is an artifact
*about* the implementation; this graph is the implementation's control flow.

The last row of the table is the one that makes the rest of this section a description
rather than a contest. Inflowenger is not an app an operator logs into, and FloMorphic — which *is* an
app — is one product built on it rather than the thing being compared
([Part V](../05-flomorphic/index.md)). n8n does not sit in that segment, and nor does
anything else in the table. What they do share is that each of them met long-running work
and had to answer it somehow, and **how each one answers is genuinely informative** — it
shows what the answer costs in that segment.

One narrow claim is defended here, and only this one:

> In each of these systems, a class of time is a **named platform feature** — a node type,
> a step type, a task type, an execution mode — specified, versioned and shipped by the
> platform, in the segment the platform serves. Here it is a way of writing an ordinary
> plugin action. That is not better; it is the consequence of being a model rather than an
> app, and it is why a fifth class is available to a plugin author who thinks of one
> without anybody shipping a primitive.

Four systems, each asked how it provides the thing.

### n8n

The most recognisable shape, because it is the product most people picture when they hear
"workflow" — and the comparison closest to FloMorphic rather than to the runtime.

| Question | n8n's answer |
| --- | --- |
| Progress from a running node? | No documented node API for it. A long node is *running* until it returns; the community's standing request is for an SSE stream of `node:start` / `node:progress` / `node:end` events, and the workarounds are polling the executions API or writing `$execution.customData` |
| A step that hands work back and reattaches later? | The **Wait node**: "pause a workflow mid-execution, then resume where the workflow left off, with the same data" — for a duration, or until a webhook fires ([docs](https://docs.n8n.io/build/flow-logic/wait/)) |
| Per-step memory across runs? | **`$getWorkflowStaticData('node' \| 'global')`** — genuinely the nearest thing to `_registry`, and the comparison worth drawing carefully (below) |
| One long work item observed from many workflows? | Nothing platform-level. You build it: your own table, a sub-workflow, and an id you pass around |

n8n's static data deserves the credit and the distinction, because a reader who knows n8n
will recognise `_registry` in it. Per
[the docs](https://docs.n8n.io/code/cookbook/builtin/get-workflow-static-data/): global
static data "is the same in the whole workflow"; node static data "is unique to the node.
Only the node that set it can retrieve it again"; n8n saves it automatically "when the
workflow execution succeeds"; it "isn't available when testing workflows" and needs a
published workflow called by a trigger or webhook; "this data should be small"; it is "an
experimental feature" that "may behave unreliably under high-frequency workflow
executions" — and the docs now point readers at data tables instead.

Four differences follow, and the third is the one that decides real deployments:

1. **It is fetched, not handed over.** `_registry` arrives *in the execution request* — it
   is the accept stage's only input, which is exactly what lets a plugin decide whether to
   start new work before the runtime knows a job exists. n8n's static data is pulled with a
   helper while a node executes; the documented user-facing surface is the JavaScript Code
   node ("You can only use static data in the JavaScript Code node"), and n8n's own
   node-development material uses it inside `poll()` / `trigger()` — a trigger's cursor
   rather than a step's handle on work in flight.
2. **It is saved on success.** A run that was stopped, timed out or failed saves nothing —
   exactly the runs after which a handle to live external work matters most. The engine
   here writes `jobId` **at accept**, before the work can fail, and records the
   `conclusion` either way.
3. **It is keyed by workflow; `_registry` is keyed by call site inside a document the host
   names.** One slot per node, per workflow, in n8n. Here the slot is in whatever context
   document the launcher passed — so a host that gives each subject its own document gets
   ten thousand independent memories from one flow, and a host that wants one shared slot
   can have that instead by launching differently. The difference is not a tuning
   parameter; it is who gets to decide, and it is the difference between "this workflow's
   last cursor" and "this customer's running migration".
4. **Waiting keeps the execution as the container.** n8n's Wait node parks the *execution*
   and resumes it. That is convenient — the platform owns the timer — and it means the
   execution is a long-lived object with the usual consequences (a synchronous webhook
   response is reported by the community to time out around a minute, so long waits force
   an asynchronous design anyway). In Inflowenger the process **ends**, and what survives
   is a record in a document; the timer belongs to your backend's scheduler
   ([Continue After](../02-fusion/waiting.md#part-2--continue-after-a-delay-is-a-pattern-not-a-primitive)).

Where n8n *does* have the Class IV shape, credit where due: a trigger node holds a
long-lived connection or polls on a schedule, and `getWorkflowStaticData('node')` inside
`poll()` is the cursor. What it does not offer — and does not need to, for an app whose
unit is a workflow that fires — is for an *ordinary* node anywhere in any workflow to
observe that ambient work and route a *not yet* branch on it.

### Temporal

A different segment entirely — an SDK and a service for engineers, not an app — and the
most instructive entry in the list, because long-running work is not a feature it added:
it is the whole thing it is for.

Temporal is durable execution: a workflow's history is the platform's, replayed
deterministically, with durable timers, retries and `ContinueAsNew`. For long-running
work it offers, precisely and by name:

- **Activity heartbeats** — an API for long-running activities "to report both liveness
  and progress back to the Temporal managed service", with a heartbeat timeout that detects
  a dead worker. That is Class I with the liveness guarantee Inflowenger's idle window only
  approximates.
- **Asynchronous activity completion** — the activity "returns without finishing" and an
  external system completes it later using a **task token**
  ([docs](https://docs.temporal.io/develop/python/asynchronous-activity-completion)). The
  docs make the same argument this chapter does: activities "could be implemented with some
  sort of polling mechanism. However, they can be implemented much simpler and much less
  resource intensive" this way. That is Class II, with the task token where `_registry`'s
  `jobId` is.
- **Long-lived workflows addressed by id**, signalled and *queried* from anywhere — the
  Class III shape, with the platform itself holding the entity.

So, stated without a verdict attached: **Temporal expresses all four of these shapes, with
durability guarantees nothing in this chapter claims.** That is what it is built to do.
What differs is not quality but what each system is organised around:

| | Temporal | Inflowenger |
| --- | --- | --- |
| The long-running thing is authored by | an engineer, in code, under determinism constraints | a product team's **own user**, on that product's canvas |
| Durable state lives in | the platform's event history | **your** context document and **your** scheduled rows |
| During a six-hour wait there is | a workflow execution with its history, and a worker fleet to serve it | nothing open |
| The platform guarantees | durable timers, retries, replay, dedup tooling | that the record survives; the re-entry is the host's to arrange |
| A new stance costs | SDK work inside a programming model | a different plugin action |
| It is reached through | a language SDK you build a program with | a node in a graph your product already ships |

Temporal is the answer when the long-running thing is a **program** and the priority is
never losing it. This chapter is about the case where the long-running thing has to arrive
as a **node in a product someone else is selling**, and where the runtime is deliberately
not allowed to hold state on that product's behalf. Neither displaces the other, and a team
that needs Temporal's guarantees should use Temporal — including, if it suits them, behind
a plugin.

### Camunda 8 / Zeebe

BPMN's external-task pattern is the oldest and most formalised version of the Class II
shape, and in its own segment it is not a workaround for anything — a specified element set
*is* the product, because conformance and auditability are what a BPMN engine is bought
for. Zeebe "decouples
creation of jobs from performing the work on them … because Zeebe queues jobs until
workers request them", with long polling on the activation request and
complete/fail outcomes, retries and incidents
([docs](https://docs.camunda.io/docs/components/concepts/job-workers/)). The **job key** is
a shared name in exactly the sense this chapter means, and delivery is at-least-once with
lock timeouts — so workers must be idempotent, the same conclusion reached here from
different premises.

Two things follow from that segment:

- **The instance is the container.** A token sits in the service task while the work runs.
  That is durable, and it means the long-running work's lifetime is *bounded by the process
  instance's* — work meant to outlive the instance is not a shape the notation describes.
- **Each stance is its own BPMN element.** Receive task, message correlation, timer event,
  external task: a specified vocabulary of waiting. In a modelling tool that is exactly
  right — a reader of the diagram can see which kind of waiting it is. It only becomes a
  cost when the engine has to be embedded in somebody else's product, where every element
  is one more thing that product's compiler must map and its users must learn.

### Airflow

Airflow has the clearest *platform-side* version of "report state, free the slot, come back
later" — three of them, in fact. For a scheduler whose job is thousands of DAG runs over
datasets, putting the mechanism in the platform is the right call; it is listed here
because it shows precisely what that choice buys and costs.

| Mode | What it does | Cost |
| --- | --- | --- |
| **poke** (default) | the sensor holds a worker slot for the whole wait | a slot idle for hours |
| **reschedule** | the sensor gives up its slot between checks | a new task instance per check — scheduler and database load, the same "linear in re-entries" cost Class II has |
| **deferrable** | the wait moves to the **triggerer**, where an async trigger runs; "the task no longer occupies a worker slot" ([docs](https://airflow.apache.org/docs/apache-airflow/stable/authoring-and-scheduling/deferring.html)) | something *is* pinned open — an async task in a platform component — and deferral only works for operators that implement it |

The last column is the whole comparison, and it cuts both ways. To make a *new* kind of
long wait deferrable in Airflow you write a Trigger class inside the platform's async
framework — and then the platform runs it for you, efficiently, at a scale a per-run
re-entry would struggle with. To make a new kind of long wait work here you write a plugin
action that reports and ends — nothing runs on your behalf, and nothing is open between
runs, which is the trade in the other direction. Cross-run memory follows the same
heritage: XCom is scoped to a DAG run, so step memory across runs means Variables or an
external store — a scheduler's answer, because its unit of work is a scheduled run rather
than a subject with a document.

### The same four shapes, named in five places

What each system *calls* the shape, where it exists. Read the cells as vocabulary, not as
scores:

| Shape | n8n | Temporal | Camunda 8 | Airflow | Inflowenger |
| --- | --- | --- | --- | --- | --- |
| **I** live long work | *(no node progress API)* | activity heartbeats | *(a job is locked, not narrated)* | task logs | `progress` frames, author-defined |
| **II** cross-run | Wait node + static data (workflow-scoped, save-on-success) | async activity completion (task token) | external task + job key, instance-bound | reschedule mode / deferrable + Trigger class | `_registry`, per call site per document |
| **III** cross-flow | your own table + an id passed around | long-lived workflow + signal/query | *(outside the notation)* | your own Variables or store | the work's name as data; any number of observers |
| **IV** ambient | trigger / poll nodes | worker and entity workflows | *(outside its scope)* | *(outside its scope)* | the plugin process; any node observes |
| **A new shape costs** | a feature request to the product | SDK work in a programming model | a new BPMN element | a new Trigger class | **a different plugin action** |

> **An italicised cell is not a missing feature.** It means the question is not one that
> system is built to answer in its segment, and reading those cells as deficiencies is
> exactly the mistake this section opened by warning about. Airflow is not worse at ambient
> work than a plugin runtime; ambient work is not what a DAG scheduler is for.

### What this shape costs

The decision that produces everything above — the runtime holds nothing during the wait —
is also what it costs, and a comparison that omits that half is marketing:

- **No durable timer.** Nothing here resumes a flow by itself. Class II and III need
  *something* to re-enter the node, and that something is your backend's scheduled row
  ([the backend contract](../02-fusion/the-backend-contract.md)). n8n and Temporal give you
  the timer; here it is
  [five moving parts you own](../02-fusion/waiting.md#part-2--continue-after-a-delay-is-a-pattern-not-a-primitive).
- **No exactly-once, and no retry policy in the engine.** A re-entry may re-execute the
  action; the handle is what stops it starting a second piece of work, and backoff is the
  graph author's to draw.
- **No replay, no history.** The engine's memory of long-running work is the last committed
  snapshot and the registry entry — not an event history you can wind back.
- **The engine never knows the work's real state.** Only the service does.
  `doneAt`/`conclusion` describe the *run*, as [§ The limits](#the-limits) says.
- **The cadence is the author's problem**, with a real ceiling behind it (1500 commands in
  Class I, and one run per observation in Classes II–IV).

None of that is a gap to be closed later; it is the price of the segment. A runtime meant
to be embedded cannot also be the system of record — the host already has one, and the
whole proposition is that the flow's state lives in *that* database rather than in a
vendor's. So: if what you need is a platform that holds your long-running state and
guarantees it, use one built for that, and reach it from a plugin if a graph should drive
it. If what you need is for long-running work to be something a plugin author can add to
your product without anyone shipping a new primitive, this is the shape of it.

---

## The limits

**Exactly-once is not promised, and these patterns make it visible.** A re-entry may
re-execute the action; the registry handle is what stops it starting a second query, and the
handle is only as good as the service's memory of that id. If the service has forgotten it —
a restart, a retention window, a cleaner — the plugin correctly starts new work, and the old
work may still be running somewhere. Where that is expensive, give the service a
client-supplied idempotency key derived from the input rather than relying on the handle.

**The registry is engine-written; treat it as read-only from a job.** The protocol does
carry `registry/update` and `registry/get`, and fractal-core serves both
(`RegistryCommandsHandler`). But the engine re-stores the entry it captured at accept when
the job ends — with `jobId`, `reqAt`, `doneAt` and `conclusion` written over it — so a
job's own registry write does not reliably survive its job. No SDK surfaces the commands
today, which is the right default. **Durable per-node state belongs in the node's scope**:
commit it (`Done(data, key)` / `CmdSetOnPath`) and read it back with `CmdGetScope` in the
handler, where context reads are possible.

**`doneAt` and `conclusion` describe the run, not the work.** An observer run that reported
*pending* finishes cleanly: `conclusion` is `done` and `doneAt` is set, while the real work
is unfinished. Only the external service knows the work's state. `reqAt` is the useful field
— it dates the handle, which is how a plugin gives up on work that has outlived its patience.

**Observation has a cost, linear in re-entries.** One call per run is cheap; a one-minute
loop over a six-hour build is 360 runs and 360 jobs, each with its own log trail. Match the
cadence to the work — minutes, not seconds. Sub-minute observation belongs inside a single
Class I job, exactly as
[coverage](../02-fusion/coverage.md#the-awkward-cases-stated-plainly) says of sub-second
scheduling.

**One registry slot per call site per document, and the launcher owns the claim.** Two
runs of the same flow *overlapping* over one document share that slot, and the last writer
wins. That is not a prohibition on parallel runs — the `contextId` and the `PID` are both
the caller's to choose, and parallel runs over one document are a legitimate thing to ask
for. It is a statement about where a handle may live: Class II's memory assumes **serial**
re-entry (a resume, a tick, a loop edge), and a design that deliberately fans out
concurrent runs over one document keeps the work's name in the document's **data**
(Class III) where any number of readers is safe. Whoever launches the runs is asserting
that what they commit does not collide; the plugin's job is to make that assertion
possible, not to make it for them.

**A stale handle is the failure mode to test first.** Reporting *pending* forever against
work that no longer exists is the one way these patterns hang a flow silently. In Class III
that is what the `absent` port is for; in Class II it is why `attachOrStart` logs and falls
through rather than trusting the memory.

**A job that talks too much cannot finish.** The command ceiling is not a soft limit:
past it, the terminal command is refused with everything else, and the node ends as
`long_time_without_command` with nothing committed. See
[§ The command ceiling](#the-command-ceiling-1500).

---

## For your own plugin

Per class, the checklists are in
[§ Class I](#class-i-checklist), [§ Class II](#class-ii-checklist),
[§ Class III](#class-iii-checklist) and [§ Class IV](#class-iv-checklist). Four questions
cut across all of them:

- [ ] **Which class is this action?** Written down, in the action's description — so the
      next maintainer does not promote a Class I upload into a detached job because it felt
      more serious.
- [ ] **Is the stance fixed, or a parameter?** If a flow author can choose it, the form
      says what each mode means, the loosest mode's ports all exist, and the **safe mode is
      the default**.
- [ ] **Who launches the re-entry, and with which `contextId`?** Classes II and III are a
      contract with that launcher. Write it down on both sides.
- [ ] **What is the work's name, and who mints it?** One name, settled before anything is
      reported.
- [ ] **What survives the run?** Name the path in the node's scope. If the answer is
      "a progress frame", the flow has learned nothing.
- [ ] **Who ends the work when no flow ever comes back?** A TTL, a sweeper, or a
      refcount. "Nobody" is an answer that costs money.

## Next

- **[Jobs and commands](jobs-and-commands.md)** — the command register every class here
  uses: `progress`, `commit`, `context/path`, `next_tags`.
- **[Tag routing](../02-fusion/tag-routing.md)** — the three deciders, the `_exception` port,
  and author-time port declaration.
- **[Waiting — joins and delays](../02-fusion/waiting.md)** — park and resume, the mechanism
  that re-enters an observed node.
- **[The coverage argument](../02-fusion/coverage.md)** — where long-running external work
  sits in the reduction table.
- **[The log taxonomy](../04-frontend/log-categories.md)** — what a `progress` frame carries
  and how a UI draws it.

**Source material:** `inflow-plugin-sdk/docs/detached-work.md` (normative) and
`docs/external-job-identity.md`; `inflow-plugin-sdk/docs/jobs-and-commands.md`;
fractal-core `engine/task_accessors.go` (`GetRegistry`, `registryKey`), `engine/task.go`
(`pluginTypeProcess`, the `idle_min` fallback), `engine/prim_nodes/plugin.go` (the accept
handshake, the command loop, the idle window, the command ceiling,
`RegistryCommandsHandler`), `engine/registry_test.go`; `inflow-fusion/nodes/plugin.go`
(the 15-minute `idle_min` default).
