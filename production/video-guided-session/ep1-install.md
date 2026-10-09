# Episode 1 — Install

**Target** 8 min · **Narration** ~1,200 words @150 wpm · **Shots** 9 ·
**Chapter** [01-install.md](../../book/08-flomorphic-guide/01-install.md)

**Start state** A machine with Docker and nothing else. No `inflow_net`, no install directory.
This episode is the only one that starts from bare metal, so it is also the only one whose
start state cannot be a `.db` snapshot — use a fresh VM or a container, and snapshot the VM.

---

### 1.1 — What we're building · slide · 0:40
**Do** — Title card, then a 5-second clip of the finished ep6 flow running.
**Say**
> Over this series we're going to build the brain of an organisation. A system that knows what
> a company knows, keeps itself current, and can answer a real customer request against a real
> contract — with an answer you could defend in a dispute.
>
> This episode is the boring one. We install it. Ten minutes, one command, three questions.

### 1.2 — Prerequisites · terminal · 0:30
**Do** — `docker --version`, `docker compose version`.
**Say**
> Docker, and the Compose v2 plugin. That's the whole prerequisite list. No Go, no Node, no
> database, no Kubernetes. The image is fully baked — it compiles nothing when it starts.

### 1.3 — The one line · terminal · 0:40
**Do** — Paste the install command. Press Enter. Let it start pulling.
**Say**
> One line.
>
> `curl -fsSL` — the install script from the FloMorphic getting-started repo — `| bash`.
>
> It pulls a published image. It never builds one. Building is a maintainer's job, not an
> install-time job.

### 1.4 — The three questions · terminal · 1:20
**Do** — Answer each prompt. Pause after each before typing.
**Say**
> It asks three things.
>
> First, **where to install**. The compose files and the database land there. Anything is fine.
>
> Second — and this is the interesting one — **do you want to use a platform that's already
> running, or install a new one?** Because FloMorphic is a product *on* the Inflowenger runtime.
> It isn't the runtime. If you say "new one", it hands off to the Inflowenger installer rather
> than carrying its own copy. One source of truth.
>
> I'll say new one.
>
> Third, **advanced options** — port overrides, if 8088 or 8026 are taken. I'll skip it.
>
> And that's it. Every one of those can be an environment variable instead, and there's an
> `ASSUME_YES` for unattended installs.

### 1.5 — What landed on disk · terminal, `tree` · 0:50
**Do** — `tree -L 2` on the install directory. Hover on `data/`.
**Say**
> Here's what landed. A `platform` directory — that's Infra and Fractal, the runtime. And a
> `flomorphic` directory with its compose file, its environment, and `data`.
>
> Pay attention to `data`. Everything you build in this entire series — every flow, every
> context document, every vector — is one SQLite file in there. Back it up by copying it. Reset
> by deleting it. That turns out to be very convenient later.
**Watch out** — Do **not** `cat` `flomorphic/.env`. It holds the API Secret Key.

### 1.6 — Where everything listens · terminal + slide · 0:40
**Do** — `docker compose ps`, then a slide with the port table.
**Say**
> Three addresses. The canvas on **8088**. The API on **8026** — which is also an MCP server,
> and that matters from episode two onward. And the platform's control plane on **8022**.
>
> The installed ports are 8088 and 8026 rather than the from-source 5173 and 8025, so a
> FloMorphic install and an inspector install can sit side by side.

### 1.7 — Verify, in four checks · browser + Settings · 1:40
**Frames** `screenshots/ep2-01-workflows.png` (badge), `screenshots/ep2-10b-settings-scrolled.png`
**Do** — (1) open 8088, (2) point at the badge, (3) `curl` 8026, (4) Settings → Engine resources.
**Say**
> Four checks, cheapest first, and each rules out something different.
>
> One — **the canvas loads**. Empty workflow list. Good.
>
> Two — **the badge**. Top right. It says *Connected*, in green. If it said *Local*, the app
> would be saving into your browser and nothing would ever run.
>
> Three — **the API answers**. A bare curl to the MCP endpoint. I'm not expecting a useful
> response; I'm checking the port is live and the endpoint is mounted.
>
> Four — and this is the one almost nobody finds — **Settings, Engine resources**. At least one
> resource listed. This is the only place in the interface that tells you an execution engine
> actually registered itself.
>
> If that list is empty, everything from episode five onward will save fine, start fine, and
> then sit at *scheduled* forever with no error message anywhere.

### 1.8 — Why that failure is silent · slide · 1:30
**Do** — Slide: the two-axis table.
**Say**
> That silence is deliberate, and it's worth a minute.
>
> FloMorphic's API runs perfectly well with no runtime behind it. You can design workflows,
> save them, manage stores and prompts, use the AI builder — everything except actually
> executing anything.
>
> That isn't a broken mode. It's the reason you can author on a laptop on a plane.
>
> But it means "I saved a flow and nothing happened" has two completely different causes. Is
> there a backend — the header badge. Is there an engine — Engine resources. Two independent
> axes, and telling them apart first will save you more time than anything else in this series.
>
> Here's the table. Badge says Local: no backend. Run does nothing at all: no runtime. A row
> appears and sticks at scheduled: runtime's there, but no engine registered. A row runs and a
> node errors — congratulations, you have a real system and a real bug. That's episode five's
> problem.

### 1.9 — Checkpoint · slide · 0:30
**Say**
> Day to day it's `docker compose down` and `up -d`, in the flomorphic directory.
>
> Before the next episode you want four things: a canvas on 8088, a badge reading Connected, an
> API on 8026, and at least one entry under Engine resources.
>
> Fix that last one now if it's empty. Episodes five and six both end in a run.
>
> Next time: the menus, the canvas, and we give ourselves a second pair of hands.

---

## Pre-flight

- [ ] Fresh VM / container snapshot, Docker installed, nothing else.
- [ ] Network can reach ghcr/docker hub and raw.githubusercontent.com.
- [ ] Terminal 14pt, prompt shortened to `$`, `history -c`.
- [ ] Rehearse once — the pull takes minutes and must be cut, so know your in/out points.

## Known gotchas

| | |
| --- | --- |
| **The pull is slow and boring** | Cut it. Record the start, cut, record the finish. Do not make the viewer watch layers download |
| **`flomorphic/.env` holds the API Secret Key** | Never `cat` it. `tree` only |
| **Engine resources can be empty right after install** | The engine registers on its own schedule. Press **Reload**. If it stays empty, the platform stack did not come up — check `docker compose ps` in `platform/` |
| **Ports already taken** | 8088/8026 collide with common dev setups. Either free them before rolling, or use advanced options and change the narration |
