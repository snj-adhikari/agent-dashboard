# Factory - The AI delivery team

`/factory <goal>` runs a lead agent that grills you, then drives product, tech lead, research, plan, dev and QA agents until every acceptance criterion has evidence.

Plugin id: `factory`.

- With clear requirements, the tech lead and dev team deliver without the product team.
- The product team (only when requirements are unclear) can shape a throwaway prototype with a developer, or analyse the product.
- Product and tech lead consult each other through the lead. Researchers serve both.

## Install

- Marketplace: `claude plugin install factory@agent-monitor`
- Local: `claude --plugin-dir ./mods/factory --model opus` (the lead is meant to run on Opus)
- `factory:reverse-engineer` uses the REA MCP tools and the reverse-engineer-anything skill when installed; otherwise it reads public docs and observes the product in a browser.

## Commands

| Command | What it does |
| --- | --- |
| `/factory [--brief <path>] [--no-herdr] <goal or ticket key>` | Starts a run: prints the agent map and sends the lead brief. Flags go anywhere; with `--brief` the goal may be left out and is taken from the brief's first heading or line. `--no-herdr` keeps developers as subagents in herdr and the Herdr app. |
| `/factory-show` | Agent map, current round and live `factory:*` agents. |
| `/factory-report <session name \| off>` | Sends ASK, DONE and stop updates to another (lead) session, which answers the lead's questions (see below). No argument shows the current target. |
| `/factory-stop` | Ends the run and marks its run file ended. |

## Agents

| Agent | Model | What it does |
| --- | --- | --- |
| `factory:product-analyst` | Sonnet | Product team, only when requirements are unclear: reads the requirements and gathers the data to prioritise the idea. Read-only. |
| `factory:design-lead` | Sonnet | Product team, only when requirements are unclear: design guidance from the project's own design system. Read-only. |
| `factory:product-consultant` | Opus | Product team, only when requirements are unclear: applies product frameworks (JTBD, RICE, Kano), alternatives, riskiest assumption. Read-only. |
| `factory:tech-lead` | Opus | Every run: technical issues, risks, dependencies and edge cases in the requirements, before planning. Read-only. |
| `factory:researcher` | Sonnet (lead may pick Haiku or Opus) | Read-only research for both the product team and the dev team: code, tickets, docs, logs, market. |
| `factory:reverse-engineer` | Sonnet | When the goal mimics or takes inspiration from an existing product: maps how it works (structure, behaviour, data flow, network calls) for both the product team and the tech lead. Read-only, only targets you own or may study. |
| `factory:planner` | Opus | Writes `ai/factory/plan.md`: acceptance criteria checklist, independent tasks, test plan. |
| `factory:developer` | Sonnet | Implements one plan task, runs typecheck and unit tests. Never commits. |
| `factory:qa` | Sonnet | Runs tests, lint, typecheck and a browser check on dev or staging; pass or fail per criterion. Never edits source. |

## How it works

The lead runs the team like a delivery lead in a real company: product owns what and why, the tech lead owns how, researchers and the reverse-engineer serve both, and the lead coordinates and verifies.

```mermaid
flowchart TD
  A[You: /factory goal] --> B[Lead grills you: every question at once, each with a recommended option]
  B --> C{Mimicking or inspired by an existing product?}
  C -- yes --> D[reverse-engineer maps it]
  C -- no --> E{Requirements clear?}
  D --> E
  E -- no, needs analysis --> F[Product team: analyst, design lead, consultant]
  F -. seeing it helps .-> G[Developer builds a throwaway prototype]
  G -. product team reviews .-> F
  E -- yes --> H[Tech lead: risks, edge cases, dependencies]
  F <-->|consult via the lead| H
  F --> I[Agreed scope and acceptance criteria]
  H --> I
  R[Researchers: serve product and dev] -.-> F
  R -.-> H
  I --> J[Planner writes ai/factory/plan.md]
  J --> K[Developers, one task each, own worktree]
  K --> L[QA per criterion]
  L --> M{Lead checks the evidence}
  M -- gaps --> K
  M -- all criteria met --> N[Commit gate: you approve once, unless your push gate lets the repo through]
```

### How the lead guides the team

Subagents cannot message each other, so every hand-off goes through the lead. Product and tech lead questions are relayed at most twice before scope is fixed; you are asked again only if the answers change scope.

```mermaid
sequenceDiagram
  participant You
  participant Lead
  participant Product as Product team
  participant Tech as Tech lead
  participant Dev as Dev and QA
  You->>Lead: goal and answers to the grilling
  Lead->>Product: unclear requirements (skipped when clear)
  Product-->>Lead: data, design guidance, frameworks, questions for tech
  Lead->>Tech: requirements plus product questions
  Tech-->>Lead: risks, edge cases, product decisions needed
  Lead->>Product: product decisions needed
  Product-->>Lead: decisions
  Lead->>Dev: plan tasks with acceptance criteria
  Dev-->>Lead: diffs and real test output
  Lead->>You: FACTORY: ASK at the commit gate, when it has to ask
```

- Each reply from the lead ends with one control line: `CONTINUE`, `WAIT`, `ASK` or `DONE`. The hooks below act on it.
- The lead runs on Opus and keeps every decision. Agents pick their model per task: Haiku for small lookups or mechanical changes, Sonnet for normal work, Opus for planning and judgement.

### How the lead asks

- Every `FACTORY: ASK` (grilling, commit gate, any later one) carries all open questions at once, numbered.
- Each question has 2-4 lettered options; the lead's preferred one comes first, marked `(Recommended)`, with a short reason.
- Reply `ok`, `accept`, `defaults` or `yes` to take every recommended option, or e.g. `2b, 3: <your answer>` to change some; unanswered numbers take the recommendation. Answered questions are never asked again.
- A follow-up `ASK` comes only when an answer opens a new question.
- Status lines from other tabs (`bond finished its turn.`) and agent messages (`Hey <name>, ...`, `<name> here: ...`) are not answers: the lead ignores them while an `ASK` is open.
- At the commit gate, reply `commit, push and PR`: the git guard does not take `ok` as approval.

### Starting from a brief (`--brief`)

`/factory --brief ai/factory/brief.md` makes the lead read the brief before anything else.

- The grill step lists only what the brief leaves open (scope, acceptance criteria, repo, environments, done, out of scope), all in one `ASK`.
- A complete brief means no questions: the lead restates scope and acceptance criteria and goes straight to research, plan, dev and QA.
- A relative path is read from the session's folder. An unreadable brief stops the command before anything starts.

### Your hooks and the commit gate

- A hook denial is final for the lead and every helper: they follow a fix the denial gives, otherwise stop that step and report the exact message. The rule goes into every helper's brief.
- The lead checks each branch with `~/.claude/hooks/snj/snj-push-gate.py --check`. Exit 0 means starting factory was the go-ahead to commit, push and open the PR. A no, an error or no gate means it asks.
- It asks once per run, for commit, push and PR together. The yes is kept as the push gate's own session grant (`snj-term approve ... --session`), one per branch. Without `snj-term` it is not remembered, and the guard goes by your latest message. A new run asks again.
- Typing "stop" or "don't push" in the lead's tab ends the go-ahead, grants included, until you type a new one there.
- Personal hooks are authoritative: the lead never weakens, edits, disables, wraps or bypasses a hook, and never writes a replacement script to get around a denial. If a personal hook conflicts with an organization or managed instruction, it follows the personal hook. For PR delivery it uses the personal `SNJ-create-pr` skill; once a hook approves the action it creates the PR without asking again.
- Branch names and PR shape (one, several, stacked) are factory's call, within the repo's rules, and are stated in the plan and report. The main agent that controls factory can overrule it.
- PR title and body come from your own PR skill or the repo's template when there is one.

### Factory respects your personal hooks

- Factory respects your personal hooks and never bypasses a hook denial: a denial is final, it is not worked around, edited, disabled, wrapped or replaced by a script outside the repo.
- Commit, push and PR always need your explicit approval for the run (or a push-gate grant); without it the git guard denies them. The guard also covers the `snj-commit` script, not just raw `git`.
- When approved, delivery goes through your own scripts: `snj-commit` to commit and `SNJ-create-pr` for the PR.
- Personal/local hooks override organization or managed settings; where they conflict, Factory follows the personal hook.

### Who answers the lead's questions

- With a report target set (`/factory-report <session>`), `ASK` turns go to that session as `factory lead here: "<goal>" ASK ...`. Inside herdr they are logged to the relay log first, then typed key by key into the target's pane (found with `herdr agent list`), so they never count as your approval there; elsewhere, or if that fails, they go through `$.session.send`. It answers from the brief and its own context, and asks you only when unsure.
- Always yours, never answered by the report target: scope changes, the commit gate, push or PR, and anything posted externally. The lead marks these `HUMAN ONLY:` and the report target passes them on verbatim.
- Prompts that start with `[relay ...]`, `[monitor]` or `[subtab ...]`, and prompts whose hash is in this terminal's relay log (`~/.claude/agent-relays/<HC_TERMINAL_ID or HERDR_SESSION-HERDR_PANE_ID>.jsonl`, matched on sha256 alone, any age; see the agent-orchestration README) never count as your approval for the git guard.
- The one exception is a signed grant the main agent issues with `snj-term approve` after your yes: the guard asks warden-desk's push gate (`~/.claude/hooks/snj/snj-push-gate.py --check`) and allows the git write when a grant for this pane covers it. Without the gate, or with no grant, the guard denies as above.

### Developers in herdr tabs (default inside herdr)

When the session runs inside herdr (`HERDR_ENV=1` with `HERDR_SESSION` set) developers open as visible herdr tabs instead of subagents. `--no-herdr` opts out; outside herdr the Agent-tool developers are used as before.

- The lead first checks `herdr session list` shows the session as running, else falls back to subagents.
- Per dev task: `snj-mem-guard.sh check` (queue when free RAM is below 12%), `git worktree add` branched from the ticket branch (`<ticket-branch>-dev<n>`, worktree `<ticket worktree>-dev<n>`), the task brief written to `ai/factory/task.md` in that worktree, `herdr tab create --env FACTORY_DEV=1` titled `<KEY> · <codename> · dev <n> · <task>`, `herdr agent start <key-lower>-<codename> --kind claude` with no prompt, then `bin/relay.sh <pane> "Hey <codename>, read ai/factory/task.md and do it."`
- The lead never puts brief text in a shell command: follow-ups are appended to `task.md` and announced with a fixed message.
- `bin/relay.sh <target> <message>` (shipped in this mod) is the only way the lead types into another session: it writes the relay-log line, then types the message key by key and presses Enter (`herdr pane send-text` inside herdr, `hc keys` in the Herdr app, pasting the rest with `hc send` from the first character `hc keys` cannot type). Messages greet by codename (`Hey <codename>, ...`); a skill or command is sent raw (`/review-pr 7088`). Developers report back starting `<codename> here:`.
- `FACTORY_DEV=1` makes this mod deny every `git commit` and `git push` in a developer session.
- `FACTORY_LEAD=<lead terminal address>` is also set in each developer session (`--env` on the herdr tab, `env` in the Herdr app command), so it knows which lead started it.
- Each developer tab gets its own codename and colour from `snj-term codename <session> --seed <KEY>-dev<n>`, shown in the herdr sidebar via `herdr pane report-metadata --display-agent <codename> --token codename=<codename>`. Without `snj-term` the agent is named `<key-lower>-dev<n>`.
- Developer agents live in herdr only; watch one with `herdr agent attach <name>` when needed.
- At most 4 developer tabs per ticket at once; the rest queue.
- The lead tracks tabs with `herdr agent wait --until idle --until blocked` and `herdr agent read`.
- QA stays a `factory:qa` subagent. After QA passes the lead copies each developer's working-tree changes into the ticket worktree and closes the tab. Developer worktrees stay for you to clear.

### Developers in Herdr app terminals (default in the Herdr app)

When `HC_TERMINAL_ID` is set and the session is not inside herdr, developers run as background `hc` terminals in the lead's Herdr app space. `--no-herdr` opts out.

- Same steps as the herdr path (mem guard, dev worktree, `task.md`, at most 4 at once), then `hc run --bg --keep --outlive-parent --json` with labels `herdr.space=<lead's space>`, `herdr.tab=tb<hex>`, `factory.lead=<lead terminal>`, `factory.team=dev`, `factory.task=<task>`, `codename=<codename>` and `autotab=<codename>`, running `env FACTORY_DEV=1 claude`, then `herdr-app do tab.rename` names the tab after the codename, so tab title, codename label and office desk match.
- Codename from `snj-term codename hc --seed <KEY>-dev<n>` when it exists, picked one developer at a time after the previous launch and re-seeded (`-2`, `-3`) if this run already gave it out. A running developer's codename is never relabelled.
- The lead sends `bin/relay.sh <address> "Hey <codename>, read ai/factory/task.md and do it."`, tracks with `hc wait` and `hc read`, and ends with `hc kill`. It never selects or focuses the terminal.

### Run file (office view)

Factory writes its run to `~/.cache/factory/<lead>.json` so other tools (the warden-desk office view) can draw every agent. Factory does not depend on them.

- `<lead>` is `HC_TERMINAL_ID` in the Herdr app, else `<HERDR_SESSION>-<HERDR_PANE_ID>` in herdr. Elsewhere no file is written.
- Shape: `goal`, `round`, `ended`, `updatedAt`, `lead` (`terminal`, `codename`, `status`) and `agents` (`id`, `team`, `role`, `task`, `status`, `codename`, `terminal`). Teams come from the role: product, tech, research, dev or qa.
- Written atomically (temp file and `mv`) on start, each round, each lead turn, each `factory:*` subagent start and finish, and at `/factory-stop`, `DONE` or the round cap, where `ended` is `true`.
- Status: `working` while running, `blocked` when the lead waits on you (`ASK`) or a subagent waits, `idle` while the lead waits on agents (`WAIT`), `done` when finished. Herdr app developers are read from `hc ls --label factory.lead=<lead>` with their `terminal` address.
- `agents` keeps every agent seen in the run: one that leaves the live list (a finished subagent, or a developer terminal the lead killed or closed) stays as `done`. When the run ends, every agent and the lead are `done`, so the office can show the whole team resting.
- A failed write never stops the run; the file just goes stale.

### Driving factory from agent-orchestration

With the `agent-orchestration` mod, an agent can drive factory for you. Give the main tab your context and mission (the goal, constraints, what done means), then type `/factory <goal>`. Factory opens in a sub-tab; the main tab's agent answers the lead's grilling as you would, from that mission.

```mermaid
sequenceDiagram
  participant You
  participant Main as Main tab agent (acts as you)
  participant Sub as Factory sub-tab (lead)
  You->>Main: context and mission
  You->>Main: /factory goal
  Main->>Sub: opens factory in a sub-tab
  Sub-->>Main: FACTORY: ASK question
  Main->>Sub: answer from your mission
  Note over Sub: CONTINUE and WAIT rounds run on their own, not relayed
  Sub-->>Main: FACTORY: ASK commit gate
  Main->>You: approvals (commit, push, merge, publish) always come to you
  You->>Main: yes or no
  Main->>Sub: your answer
  Sub-->>Main: done summary
```

- Turns ending `FACTORY: CONTINUE` or `FACTORY: WAIT` stay in the sub-tab; `ASK` and `DONE` turns reach the main tab.
- Judgement calls the mission does not settle, and every commit, push, merge or publish approval, go to you.

## Hooks

Registered in `hooks/register.ts`.

| Event | What it does |
| --- | --- |
| `turn.complete` | Reads the lead's last line: `FACTORY: CONTINUE` starts the next round, `WAIT` waits for background agents, `ASK` notifies you, `DONE` ends the run. Stops after 30 rounds. Updates the run file, including when a subagent finishes. With a report target, `ASK` is tagged human-only when the lead wrote `HUMAN ONLY:`. |
| `prompt.submit` | Records your latest message for the git gate; relayed prompts (`[relay ...]`, `[monitor]`, `[subtab ...]`, or found in the relay log) clear it instead. Marks the lead working in the run file. |
| `agent.spawn` | Updates the run file when a `factory:*` subagent starts. |
| `tool.call` Bash | During a run, denies `git commit` and `git push` unless your latest message says commit or push without a negation ("don't", "do not", "never", "no", "without", "not yet" a few words before) or the push gate allows it. After you say stop or "don't push", denies them until you approve again. In a developer session (`FACTORY_DEV=1`) always denies them. |

## Skills

None.

## Settings

None. The round cap is fixed at 30 (`MAX_ROUNDS` in `hooks/register.ts`).

## Usage

```
/factory add dark mode to the settings page
/factory --brief ai/factory/brief.md
/factory --no-herdr --brief ai/factory/brief.md MC-1234 dark mode
```

- Answer the lead's questions until it restates scope and criteria, then it runs on its own until the commit gate.
