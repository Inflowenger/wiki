# Long-running work — the plugin decides its own time

> **A plugin is not a function call. It is a process with an opinion about time.**
>
> Three stances fit behind one node type: do the work now, stream it, or **start it,
> let it outlive the flow, and report on it**. The graph never learns which one it got —
> it only sees ports, one of which may mean *not yet*.

Every workflow platform eventually meets the same wall. A user drops a node that calls
something slow — a code-property-graph build, a render, a migration, a nightly scan — and
the platform's answer is a new node type: an *async task* node, a *poll* node, a *wait for
job* node, each with bespoke engine support and its own semantics to learn.

Inflowenger adds nothing. The plugin node already has everything the case needs:

- a **two-phase handshake**, so the plugin decides what the job *is* before the runtime is
  told about it;
- a **node memory** (`_registry`) that lives in the context document, not in the process;
- **routing from inside a job** (`next_tags`), so a job can say *not yet* and hand the
  branch to a different part of the graph.

What follows is how those three compose into long-running work, and why the decision
belongs in the plugin rather than in the engine.

---

## The three budgets

Start with the constraints, because they are what rule out waiting. A plugin node is bounded
three times over, and each bound is the runtime protecting a run from a plugin that hangs.

| Budget | Value | What trips it | Then |
| --- | --- | --- | --- |
| **Accept** | 15s (`initRequestTimeout`) | no `jobId` replied | the node fails: the plugin is unreachable |
| **Idle between commands** | the node's `idle_min` (`CancelAfterIdle`), default `ExecuteTimeOut` in minutes | the job went quiet | conclusion `long_time_without_command`; the node gives up |
| **The whole run** | `Settings.ExecuteTimeOut` | the clock | the process ends, whatever it was doing |

A plugin that blocks for six hours therefore has two bad options and one good one:

- **Block silently** → the node is concluded `long_time_without_command` and the flow moves
  on while the job runs unwatched. The work is not lost — but nobody is holding its handle.
- **Block with keepalive progress** → a live engine process is pinned open for an afternoon,
  every heartbeat is a round trip, and the run still dies at `ExecuteTimeOut`.
- **Do not block.** Report where the work has got to, route a *not yet* port, and finish the
  job in seconds.

The third option is not a workaround. It is what the protocol was designed for, and
fractal-core says so at the accessor that serves `_registry`:

> *"A plugin's job can outlive the process that started it, so on the next run the plugin is
> handed back its own last jobId and can ask its own side how that job is getting on.
> Nothing here is per-execution — it is a node's memory."*
> — `engine/task_accessors.go`, `GetRegistry`

---

## Three stances, one node type

| Stance | Work takes | What the job does | What the flow sees |
| --- | --- | --- | --- |
| **Synchronous** | ms–seconds | does the work, `Done` | a node that ran |
| **Streaming** | seconds–minutes | works, reports `Progress`, honours cancellation | a node that ran, with a progress trail |
| **Detached + observed** | hours–days | reports *state*, `Done` in seconds | a node with a *not yet* port |

One plugin can hold all three. A settings test is synchronous; an upload streams; a CPG
build is detached. The stance is an implementation detail of the action — **encapsulated**,
in the ordinary sense of the word: the plugin author is the only party who knows whether
their service answers in three milliseconds or three days, and that knowledge stays with
the code that depends on it.

> The flow author's whole interface to the choice is a port labelled *Still running*.

---

## The mechanism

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

- **It is keyed by call site.** A `GoTo` that mounts the same sub-flow twice puts the same
  plugin node on the graph twice; each copy keeps its own entry, so one call's handle cannot
  overwrite the other's. fractal-core keys the registry by the node's *flow instance* for
  exactly this reason, and tests it (`engine/registry_test.go`).
- **It lives in the context document, not in a process.** Anything running over the same
  context sees it: a resumed run, a scheduled continuation, a loop edge. A run over a *new*
  context starts with an empty memory — correctly, because that is different work.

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

This is where the chapter leans on a second pattern: the job runs under **the external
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

---

## Who comes back and looks again

The plugin reports state. Something has to re-enter the node, and that is a **graph**
decision the pattern is deliberately indifferent to:

| Shape | How it re-enters | Suits |
| --- | --- | --- |
| **Continue After** | the `pending` branch ends in a delay node; the backend records a row and resumes later over the same context | hours–days; the canonical answer |
| **A scheduled trigger** | a backend calls `NewProcess` on a tick, over the same context | a fixed cadence, many observations at once |
| **A loop edge + contract** | `pending` leads back to the node; a contract counts attempts in context | short waits, bounded retries |
| **An event** | a webhook from the service resumes the parked flow | when the service can call back |

All four are the same on the plugin's side: read the memory, adopt the handle, report, route.
The one requirement the pattern adds is the one that makes a memory a memory:

> **Re-enter over the same context document.** `_registry` is a node's entry in that
> document's header. A resume, a scheduled continuation and a loop edge all satisfy this;
> a brand-new run over a new context does not — and the plugin will correctly start new
> upstream work.

This is also where [the coverage argument](../02-fusion/coverage.md) gains a row. *Wait for
an external event* was listed as an **Extrinsic** that stops the branch plus a resume from a
webhook — a backend-side reduction. The plugin-side reduction is this chapter: the same
outcome with no park handler and no scheduler of its own, as long as something re-enters the
flow. Two reductions, no new primitive.

---

## Cancellation: detached work usually must *not* be stopped

The plugin layer's stop capability
([`jobstop`](https://github.com/Inflowenger/go-plugin-sdk/blob/main/docs/jobs-and-commands.md#stopping-a-job-with-its-flow--package-jobstop))
exists so that work which must not outlive its flow dies with it: a stream, a paid call, a
held lock. Detached work is the mirror image — **outliving the flow is the feature** — and
that changes what a stop should mean.

An observer job lasts seconds, and the process ending is its normal case, on every run. A
user stopping the flow does not mean *throw away four hours of CPG construction*, because
the next run reattaches to exactly that query. So an observer action takes no stop
middleware at all, and three different wishes get three different mechanisms:

| What is actually wanted | Mechanism |
| --- | --- |
| The one poll should abort with the flow | stop middleware on that action — harmless, nearly pointless |
| The *upstream work* should die when a user abandons the flow | an explicit choice: on a cancelling signal, call the service's abort with the signal's `jobId` — which is the upstream id. Worth it when an abandoned job costs money or capacity |
| The upstream work should die when **nobody will ever collect it** | not a signal at all: a TTL on the service, or a sweeper that drops work nothing has polled since `reqAt + N` |

The third is the honest answer for most deployments. A flow can be deleted, re-authored or
simply never run again, and no signal is published for *that*.

---

## Why this is not a node type

The flow author sees a node with a *Still running* port and a *Result ready* port. Behind
that interface the plugin might be:

- registering and observing an external job — this chapter;
- doing the work itself in a background goroutine and reporting its own state;
- fronting a queue, where *pending* means "not yet consumed";
- fronting a **human** process, where *pending* means "nobody has answered yet".

Same node type, same protocol, same two accept-stage inputs, same three ports. The runtime
needed no concept of asynchrony to cover all four: it needed a node memory, a way to name
work that outlives a process, and routing from inside a job — three mechanisms that exist
for other reasons and compose.

A platform that added an *async node* instead would have one more primitive to specify,
version and document, and would still not cover the human-process row without another one.
This is the closed-primitive-set argument at the scale of a single feature: **the asynchrony
lives in the plugin, where the knowledge about it already lives.**

---

## The limits

**Exactly-once is not promised, and this pattern makes it visible.** A re-entry may
re-execute the action; the registry handle is what stops it starting a second query, and the
handle is only as good as the service's memory of that id. If the service has forgotten it —
a restart, a retention window, a cleaner — the plugin correctly starts new work, and the old
work may still be running somewhere. Where that is expensive, give the service a
client-supplied idempotency key derived from the input rather than relying on the handle.

**The registry's writable half is not exposed by the Go SDK yet.** The protocol carries two
further job commands, `registry/update` and `registry/get`, with which a job could write its
own entry in the node's memory — a cursor, a phase, a second handle. `sdkv1.Job` does not
surface them today, so a plugin's durable per-node state is the `jobId` the engine records
plus whatever the job commits into the node's **scope**. That is sufficient for this pattern,
because the handle *is* the jobId; richer memory should be committed to scope deliberately
and read back in the handler, where context reads are possible.

**`doneAt` and `conclusion` describe the run, not the work.** An observer run that reported
*pending* finishes cleanly: `conclusion` is `done` and `doneAt` is set, while the real work
is unfinished. Only the external service knows the work's state. `reqAt` is the useful field
— it dates the handle, which is how a plugin gives up on work that has outlived its patience.

**Observation has a cost, linear in re-entries.** One call per run is cheap; a one-minute
loop over a six-hour build is 360 runs and 360 jobs, each with its own log trail. Match the
cadence to the work — minutes, not seconds. Sub-minute observation belongs inside a single
streaming job, exactly as
[coverage](../02-fusion/coverage.md#the-awkward-cases-stated-plainly) says of sub-second
scheduling.

**A stale handle is the failure mode to test first.** Reporting *pending* forever against a
query that no longer exists is the one way this pattern hangs a flow silently.

---

## For your own plugin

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

## Next

- **[Jobs and commands](jobs-and-commands.md)** — the command register this chapter uses:
  `progress`, `commit`, `next_tags`.
- **[Tag routing](../02-fusion/tag-routing.md)** — the three deciders, the `_exception` port,
  and author-time port declaration.
- **[Waiting — joins and delays](../02-fusion/waiting.md)** — park and resume, the mechanism
  that re-enters an observed node.
- **[The coverage argument](../02-fusion/coverage.md)** — where long-running external work
  sits in the reduction table.

**Source material:** `inflow-plugin-sdk/docs/detached-work.md` (normative) and
`docs/external-job-identity.md`; `inflow-plugin-sdk/docs/jobs-and-commands.md`;
fractal-core `engine/task_accessors.go` (`GetRegistry`), `engine/task.go`
(`pluginTypeProcess`), `engine/prim_nodes/plugin.go` (the accept handshake and the idle
window), `engine/registry_test.go`.
