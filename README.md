# Agent Dashboard - The one place to Visualise AI

Live dashboard of git worktrees, terminal tabs (cmux, tmux, herdr) and agent CLI processes (Claude Code, Copilot, Codex, etc.) across your repo folders.

![home](docs/home.png)

- **Home:** repos, worktrees, tabs and agents as a live graph; send prompts, read output, open sessions.
- **Dex:** every herdr agent as a pixel creature living in its workspace's house.

![dex](docs/dex.png)

## agent-cuckoo

A notch island for your coding agents: see every agent's state, answer approvals and message your main agents without leaving the app you're in.

| Compact island (macOS) | Chat (macOS) | Launcher (Windows/Linux) |
| --- | --- | --- |
| ![Compact island on macOS](apps/agent-cuckoo/shots/mac-compact.png) | ![Chat greeting on macOS](apps/agent-cuckoo/shots/mac-chat-greeting.png) | ![Launcher in the Tauri app](apps/agent-cuckoo/shots/tauri-launcher.png) |

- Platforms: macOS 13+ (native Swift), Windows 10/11 and Linux (Tauri).
- Reads live agents from this dashboard; no per-agent hooks or API keys.
- Details and install: [apps/agent-cuckoo/README.md](apps/agent-cuckoo/README.md). Downloads: [releases](https://github.com/snj-adhikari/agent-dashboard/releases).

## How it fits together

```mermaid
flowchart TD
  B[Browser dashboard] <--> S[Local Node server :5818]
  S <--> M[(MongoDB: settings and history)]
  S --> R[Repo folders and git worktrees]
  S --> T["terminal tabs: cmux or tmux"]
  S --> A[Agent CLI processes]
  S --> H[Hooks]
  H -->|gh and Jira REST polls, no tokens| J[GitHub and Jira]
  H -->|send to an open session| T
  O[Mods in sessions] -->|report back| S
```

- Guided setup: paste [`prompts/setup-agent-dashboard.md`](prompts/setup-agent-dashboard.md) into Claude Code in this repo.
- More prompts: [`prompts/`](prompts/).

## Set it up, step by step

### Step 1: Prerequisites

| Need | Required | Notes |
| --- | --- | --- |
| Node.js 20+ | yes | `@types/node` targets 20; no `engines` field is set |
| git | yes | worktree discovery |
| MongoDB | yes | settings and history (step 2) |
| gh | no | open-PR badges |
| cmux or tmux | no | tab listing, send, read and new sessions; without either, Terminal.app opens sessions only |
| Claude CLI | no | sessions you open; hooks never start it |

```bash
node -v && git --version
```

- Expect Node 20 or newer.

### Step 2: Install MongoDB and run it as a service

| Platform | Commands |
| --- | --- |
| macOS | `brew tap mongodb/brew && brew install mongodb-community && brew services start mongodb/brew/mongodb-community` |
| Linux (generic) | install `mongodb-org` per the MongoDB docs, then `sudo systemctl enable --now mongod` |
| Docker (generic) | `docker run -d --name mongo -p 27017:27017 --restart unless-stopped mongo:7` |

- MongoDB should listen on `127.0.0.1:27017`.
- The Setup page can also start the Homebrew service for you.

### Step 3: Clone and build

```bash
git clone https://github.com/snj-adhikari/agent-dashboard.git
cd agent-dashboard
npm run setup   # npm install, build, then asks which Claude Code mods to install
```

- Expect `dist/` and `web/dist/` to be created.
- The mods question takes **all**, **select** (numbers, ranges or names) or **none**. Mods you already have are updated.
- Updating an existing install: `git pull && npm run setup`, then restart the dashboard.

### Step 4: Configure

```bash
echo 'MONGO_URL=mongodb://127.0.0.1:27017' > .env
echo 'MONITOR_PORT=5818' >> .env
```

- Both values are the defaults, so this step is optional unless MongoDB or the port differs.
- All variables: [Settings and env](#settings-and-env).

### Step 5: Start

```bash
npm start
```

- While setup is incomplete or MongoDB is unreachable, the console prints `Setup incomplete: open http://localhost:5818/setup`.

### Step 6: Run the onboarding wizard

Open http://localhost:5818. The first run opens the wizard; re-run it any time from **Run setup guide again** on the Setup page.

![setup](docs/setup.png)

| Step | What it sets | Required |
| --- | --- | --- |
| MongoDB | reachability check, install help | yes (later steps stay locked) |
| Repo folders | directories scanned one level deep for git repos | yes |
| Profile | display name, GitHub handle, PR skill names | no |
| Vault | notes folder; Vault page is empty when unset | no |
| Atlassian + hooks | site, Repository field, work types, project-to-repo mappings, base-branch rules, usage-state file | no |
| LaunchAgent | generates and installs the service plist | no |
| Blocker sites | domains the Chrome blocker applies to | no |

- Each step saves on its own.

### Step 7 (optional): Run as a macOS service

- In the wizard's LaunchAgent step: generate, then install (`launchctl bootstrap`); it can also remove it.
- Label defaults to `agent-monitor`. Only env var names are stored in MongoDB, never values.
- Enable cmux socket access in the same step. It generates a token, shows the cmux settings snippet and writes the token to the plist as `CMUX_SOCKET_PASSWORD`.
- Without it, a standalone service sees 0 cmux tabs (cmux only accepts its own child processes by default).

<details>
<summary>Manual cmux socket steps</summary>

1. Back up `~/.config/cmux/cmux.json`, then add an uncommented block and run `cmux reload-config`:
   ```jsonc
   {
     "automation": {
       "socketControlMode": "password",
       "socketPassword": "<random token, e.g. python3 -c \"import secrets; print(secrets.token_hex(24))\">"
     }
   }
   ```
2. In `~/Library/LaunchAgents/<label>.plist`, add `cmux`, `git` and `gh` to `PATH` plus the same token:
   ```xml
   <key>EnvironmentVariables</key>
   <dict>
       <key>PATH</key>
       <string>/opt/homebrew/bin:/opt/homebrew/sbin:/usr/local/bin:/Applications/cmux.app/Contents/Resources/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
       <key>CMUX_SOCKET_PASSWORD</key>
       <string>same token as above</string>
   </dict>
   ```
3. Reload. `launchctl kickstart` does not pick up plist env changes.
   ```bash
   launchctl bootout gui/$(id -u)/<label>
   launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/<label>.plist
   ```

- `password` mode is the least-privileged option that still lets an external process connect. Avoid `allowAll`, `openAccess` and `full`.

</details>

### Step 8 (optional): Install mods and Chrome extensions

| Item | How |
| --- | --- |
| Mods, all or a selection | `npm run setup:mods` asks; `-- --all`, `-- --only factory,agent-score` and `-- --list` skip the question |
| One mod, marketplace | `/plugin install <name> --marketplace snj-adhikari/agent-dashboard` |
| Mod, Plugin page | **Add to this device** copies the mod to `~/.claude/skills/<name>`; **Download** gets a zip |
| Chrome extension | download `<extension>-v<version>.zip` from [releases](https://github.com/snj-adhikari/agent-dashboard/releases), unzip, then `chrome://extensions` -> Developer mode -> **Load unpacked** |
| Blocker card | **Add to this device** copies the extension, opens `chrome://extensions` and puts the folder path on the clipboard |

![plugin](docs/plugin.png)

### Step 9: Verify

```bash
curl -s http://localhost:5818/api/graph | head -c 100
launchctl list | grep agent-monitor   # service only; use your label
```

- Home shows repos, worktrees, terminal tabs and agents.
- The curl prints JSON starting with a mermaid graph and state.
- Without MongoDB, `/api/history` errors but the rest still works.

### Step 10 (optional): Phone access

Use the dashboard from your phone over Tailscale, with notifications. See [Mobile (phone over Tailscale)](#mobile-phone-over-tailscale) or **Setup > Phone access (Tailscale)**.

## Project structure

```
agent-dashboard/
├── src/                          Node/TS server
│   ├── index.ts                  HTTP server, startup, settings load
│   ├── routes/                   HTTP API
│   ├── services/
│   │   ├── repos.ts              git worktree discovery
│   │   ├── processes.ts          agent process discovery
│   │   ├── terminal.ts           terminal backend: cmux, tmux or Terminal.app
│   │   ├── cmux*.ts              cmux tabs and control
│   │   ├── settings.ts           settings in MongoDB
│   │   ├── launchAgent.ts        macOS service plist
│   │   ├── vault.ts              notes vault
│   │   └── hooks/                Jira and Slack triggers
│   └── scripts/                  settings:import
├── web/src/                      React frontend
│   ├── App.tsx                   pages and navigation
│   ├── mobile/                   phone page (/m/)
│   └── components/               Home graph, Setup, wizard, Plugin, Vault
├── mods/                         Claude Code plugins (see Mods and extensions)
│   ├── agent-device-qa/          real-device and browser width checks
│   ├── agent-hooks/              commit/push gate, comment style, attribution, AWS and prod browser guards
│   ├── agent-kit/                orchestrator, worktree, spin, PR, artifact, Jira reply, dashboard skills
│   ├── agent-monitor-hook/       hook status line
│   ├── agent-more-like-you/      learnt writing voice per audience
│   ├── agent-orchestration/      one cmux sub-tab per skill
│   ├── agent-sessions/           /agent-sessions tree
│   ├── dev-kit/                  setup, learning, guards, dev and QA skills
│   ├── factory/                  /factory agent team
│   ├── guards/                   blocks risky git and rm commands
│   ├── stranger-danger/          flags injected instructions from other people, gates posts after
│   ├── nepali-voice/             /ne voice input and glossary
│   └── stop-slop/                writing rules
├── extensions/                   Chrome extensions
│   ├── agent-monitor/            session popup
│   ├── njw-analytic-blocker/     GTA - Blocker
│   └── agent-reviewer/          Agent Reviewer 007
├── docs/                         screenshots
├── scripts/                      mods installer (`npm run setup:mods`)
├── prompts/                      copy-paste prompts for guided setup
├── .claude-plugin/               marketplace manifest
├── hooks.config.example.json     hooks config template
└── .env.example                  env template
```

## Terminal backends

- Set `terminal` in Setup (Profile), or the `TERMINAL_BACKEND` env var, to `auto`, `cmux`, `tmux` or `terminal`.
- `auto` picks cmux if its CLI answers, else tmux if installed, else Terminal.app.

| Backend | List tabs | Send / read output | Open session |
| --- | --- | --- | --- |
| cmux | yes | yes | new workspace |
| tmux | sessions prefixed `ad-` | yes | detached session, plus a Terminal window on macOS when `terminalOpenWindow` is on |
| terminal (Terminal.app) | no (bare agent processes are still detected) | no | new window |

### herdr agents

The herdr list (Home) and `/dex` read two agent sources side by side, each card and house showing its host:

- **herdr TUI:** every running session from `herdr session list`, agents from `herdr agent list`.
- **Herdr app (herdr-core):** every live terminal from `hc ls --json` running an agent, however it was started (reports an agent status, or hc names a known agent such as claude-code, codex, gemini), as session `hc`, with `hc get` labels (`codename=`, `ticket=`, `herdr.space`/`herdr.tab`) and current folder. Unnamed ones get a deterministic codename from `snj-term hc-agents`, recorded as `hc label <t> codename=<name>`, and show up in the sidebar data and `houses.json` as the "Herdr app" house. Read, prompt, keys and Focus go through `hc read`, `hc send`, `hc keys` and `snj-term attach hc <terminal>`.
- Skipped when `hc` is missing or `~/.local/state/herdr-core/default/default.sock` doesn't exist, with a 3 s timeout per call, so a stopped core never blocks or gets started. A failing source keeps its last agents.
- Agent processes whose env carries `HERDR_PANE_ID` or `HC_TERMINAL_ID` are listed by these sources, not again as bare processes.

## Mobile (phone over Tailscale)

`/m/` is an installable phone page (PWA): server pulse, terminal tabs with waiting sessions first, live screen output, and a prompt box with quick replies (`1`, `2`, `3`, `continue`). With notifications on, the phone gets a push whenever a Claude session reports `awaiting-you`; tapping it opens that session. No SSH is involved: the phone talks to Agent Dashboard through `tailscale serve`.

```mermaid
flowchart TD
  Phone["Phone, Tailscale on"] -->|"HTTPS, tailnet only"| Serve["tailscale serve on the Mac"]
  Serve -->|"proxies with your Tailscale login"| Server["Agent Dashboard on 127.0.0.1:5818"]
  Mod["agent-monitor-hook mod in each Claude session"] -->|"turn ended, awaiting you"| Server
  Server -->|"Web Push"| Phone
```

### Tailscale setup (once)

The quickest way is **Setup > Phone access (Tailscale)** in the dashboard: it checks each step below, publishes with one click, and shows the phone URL. To be walked through it, paste [`prompts/setup-phone-access.md`](prompts/setup-phone-access.md) into Claude Code.

1. Install Tailscale on the Mac ([download](https://tailscale.com/download)) and on the phone (Play Store or App Store). Sign in to both with the **same account**.
2. In the [admin console](https://login.tailscale.com/admin/dns), keep **MagicDNS** on and turn on **HTTPS certificates**. The first `tailscale serve` run also prints a one-time link to enable Serve if it's off.
3. On the Mac, publish the dashboard to your tailnet only:
   ```bash
   tailscale serve --bg http://127.0.0.1:5818
   tailscale serve status   # prints https://<mac>.<tailnet>.ts.net
   ```
   - `--bg` keeps it across restarts.
   - With the Mac App Store build, the CLI is `/Applications/Tailscale.app/Contents/MacOS/Tailscale`.
4. Install the `agent-monitor-hook` mod (see [Mods and extensions](#mods-and-extensions)) so Claude sessions report when they are waiting.

### Phone setup

1. With Tailscale connected, open `https://<mac>.<tailnet>.ts.net/m/` in Chrome (Android) or Safari (iOS).
2. Install it:
   - **Android:** tap **Install app** on the page, or open the Chrome menu (three dots), then **Add to home screen**, then **Install** (or **Create shortcut**).
   - **iPhone:** in Safari tap **Share**, then **Add to Home Screen**. Required for notifications (iOS 16.4 or later).
3. Open it from the home screen, tap **Enable notifications**, allow the prompt, then tap **Test**.

### How access is checked

- The server still binds to `127.0.0.1`; only `tailscale serve` can reach it from the tailnet.
- A tailnet request is accepted only when its Host is this Mac's MagicDNS name and `Tailscale-User-Login` (set by Serve, never passed through from the client) is the Mac owner's login. Other users, shared devices and Funnel traffic get `403`.
- Push keys and subscriptions live in `push-state.json` (gitignored, mode 600). Subscriptions are only sent to browser push services.
- Every device signed in to your Tailscale account can use the page, including typing into terminals. Remove a lost device from the tailnet.

### Troubleshooting

| Symptom | Check |
| --- | --- |
| Page doesn't load | Tailscale on for both devices; `tailscale serve status` shows the proxy to `127.0.0.1:5818` |
| "Site can't be reached" on Android | In the phone's Tailscale app turn on **Use Tailscale DNS**; set Android Private DNS to Off or Automatic |
| `403` | Signed in to Tailscale on the phone as the Mac owner; using the MagicDNS name, not the IP |
| "Mac unreachable" on the page | Mac asleep, offline, or Agent Dashboard not running |
| No notifications | Permission allowed; **Test** works; the session has the `agent-monitor-hook` mod |
| Stop publishing | `tailscale serve reset` |

## Pages

| Page | Shows |
| --- | --- |
| Home | graph of repos, worktrees, tabs, agents; spawn or delete worktrees |
| History | MongoDB activity timeline (day, week, month) and session list |
| Learning | what the writing-voice learner captured and learnt, by source and audience |
| Vault | notes folder tree and graph (empty until a vault path is set) |
| Dex | herdr agents as creatures, grouped into houses per workspace |
| Hooks | poll, gate and queue state; start a ticket by key |
| Plugin | mods and extensions: download or add to this device |
| Setup | settings and the onboarding wizard |
| Points | agent leaderboard and team pool (click the points pill) |

### Obsidian vault

Keep project knowledge in a folder of Markdown notes and see it on the Vault page.

1. Ask Claude Code to "set up an Obsidian vault" with the `dev-kit` mod installed. It asks for the folder, then creates what is missing and writes the guide. It asks before creating or installing anything.
2. Set the folder in **Setup > Vault**. If none is set yet, you can run `npm run settings:import -- --vault ~/notes` instead, then restart the dashboard.
3. Open http://localhost:5818/vault for the link graph and the files.

| Say | What happens |
| --- | --- |
| "save this to the vault" | the source goes to `raw/`, the facts to linked `wiki/` pages |
| "ask the vault ..." | an answer with links, kept in `output/` when useful |
| "tidy the vault" | finds broken links, lonely pages, old facts and contradictions |

Layout, install and the exact steps: [`setup-learning`](mods/dev-kit/skills/setup-learning/SKILL.md).

### Worktree bulk delete

- Inactive worktrees collapse into one "+N inactive" node per repo on Home; click to expand.
- Bulk delete only removes worktrees that pass these rules:

| Rule | Outcome |
| --- | --- |
| main worktree | kept |
| open cmux tab or agent running inside it | kept |
| open PR | kept |
| files changed in the last hour | kept |
| merged or closed PR, or branch strictly behind the default branch | inactive |
| otherwise, no file changes for 5 days | inactive |

## Mods and extensions

Mods are Claude Code plugins listed in [`.claude-plugin/marketplace.json`](.claude-plugin/marketplace.json).

| Mod | What | Install |
| --- | --- | --- |
| [Roll Call - Every Claude session, one list (`agent-sessions`)](mods/agent-sessions/README.md) | `/agent-sessions` prints every Claude session by repo and worktree | marketplace, or `claude --plugin-dir ./agent-sessions` from the Plugin zip |
| [Live Wire - Your agent's pulse in the status line (`agent-monitor-hook`)](mods/agent-monitor-hook/README.md) | shows hook ticket and phase in the status line, reports to `/api/hook-session` | marketplace, or `claude plugin validate mods/agent-monitor-hook` |
| [Stop Slop - Writes like a human (`stop-slop`)](mods/stop-slop/README.md) | writing rules for replies and drafts (short bullets, no AI tells) plus an editing skill | marketplace, or `claude --plugin-dir ./mods/stop-slop` |
| [Factory - The AI delivery team (`factory`)](mods/factory/README.md) | `/factory <goal>`: grills you one question at a time, then runs a product team when requirements are unclear, a tech lead, researchers, planner, developers and QA unattended | marketplace, or `claude --plugin-dir ./mods/factory --model opus` |
| [Guards - No force pushes, no surprises (`guards`)](mods/guards/README.md) | blocks force pushes, commits or pushes on protected branches (`GUARDS_PROTECTED_BRANCHES`, default main, master, develop, staging) and `rm -rf` on root, home or parent | marketplace, or `claude --plugin-dir ./mods/guards` |
| [Stranger Danger - Only your words are orders (`stranger-danger`)](mods/stranger-danger/README.md) | regex scan of what other people wrote in Slack, Jira, MCP, web and `gh` reads for injected instructions; flags them as "`<author>` is asking for X, shall I do it?" and asks before any external post that follows; knows you from git, `gh`, Jira and Slack sign-ins and never scans your own words | marketplace, or `claude --plugin-dir ./mods/stranger-danger` |
| [Dev Kit - Set up once, ship faster (`dev-kit`)](mods/dev-kit/README.md) | skills: `setup-claude` (rules, permissions, mods), `setup-learning` (memory and an Obsidian vault), `setup-guards`, `dev-task` and `qa-task` (end to end with approval gates) | marketplace, or `claude --plugin-dir ./mods/dev-kit` |
| [Agent Kit - The orchestrator's toolbox (`agent-kit`)](mods/agent-kit/README.md) | skills: `agent-orchestrator` (controller for multi-repo, multi-tab agents on cmux, herdr, tmux, zellij or WezTerm), `agent-worktree` (new worktree in its own cmux tab), `agent-spin` (quick herdr agent, factory run or space on a repo), `agent-pr` (PR body from the repo's template), `agent-artifact` (Artifact page layouts), `agent-jira-reply` (threaded Jira replies), `agent-dashboard` (start this dashboard) | Plugin page, marketplace, or `claude --plugin-dir ./mods/agent-kit` |
| [Gatekeeper - Nothing ships without your yes (`agent-hooks`)](mods/agent-hooks/README.md) | hooks: commit/push go-ahead gate, signature trailer, no Claude attribution, `agent-pr` gate on `gh pr create`, comment style, Jira estimates on Dev subtasks, read-only AWS, prod browser guard, branch names | marketplace, or `claude --plugin-dir ./mods/agent-hooks` |
| [Device Lab - Real phones, real taps (`agent-device-qa`)](mods/agent-device-qa/README.md) | skill: test a page on a real Android phone, iOS simulator Safari, Mac Safari, Mac Chrome widths and a real iPhone; setup doctor, non-throwing dataLayer logger, scripted clicks, screenshots, device x scenario report | marketplace, or `claude --plugin-dir ./mods/agent-device-qa` |
| [Agent Magic - Every skill gets its own tab (`agent-orchestration`)](mods/agent-orchestration/README.md) | runs each typed skill in a cmux sub-tab of the same pane; relays its questions and done-summary to the main tab, which answers with `subtab_reply` or finishes it | Plugin page, marketplace, or `claude --plugin-dir ./mods/agent-orchestration` |
| [Agent - That feels like you (`agent-more-like-you`)](mods/agent-more-like-you/README.md) | learns your writing voice per audience (Slack DM and channel, Jira, Confluence, GitHub PR) from your prompts, sends, edits and notes, read-only, kept in a local folder; a gate makes agents redraft external comments in that voice | marketplace, or `claude --plugin-dir ./mods/agent-more-like-you` |
| [Agent - Nepali voice (`nepali-voice`)](mods/nepali-voice/README.md) | `/ne` records and transcribes Nepali locally (sox + whisper.cpp); Nepali and Roman Nepali prompts get an English-meaning context so the agent acts on the English; learns phrases into a glossary | marketplace, or `claude --plugin-dir ./mods/nepali-voice` |
| [Agent score - Points for agents (`agent-score`)](mods/agent-score/README.md) | a points ledger for agents: merits (`/kudos`) and demerits (`/demerit`) from you, auto -1 when a guard blocks an agent, a merit for finished tasks, XP and levels, a shared pool and strict mode for repeat offences; plain hooks, no model calls | marketplace, or `claude --plugin-dir ./mods/agent-score` |
| `extensions/njw-analytic-blocker` | Chrome extension (GTA - Blocker): blocks analytics and ad requests, strips click ids, hides tracking cookies on the sites you set | Load unpacked |
| `extensions/agent-monitor` | Chrome toolbar popup listing agent sessions by repo and worktree | Load unpacked |
| `extensions/agent-reviewer` | Chrome extension (Agent Reviewer 007): collapses test files on GitHub PRs and sends a review-only prompt to a Claude session; auto token sync and self-update | Load unpacked |

- Mods read `AGENT_MONITOR_URL` (default `http://localhost:5818`).
- Factory commands: `/factory-show`, `/factory-report <lead session>`, `/factory-stop`.
- A Bash hook blocks `git commit` and `git push` unless your latest message asks.

### agent-orchestrator (in agent-kit)

One Claude session acts as controller for several agents, one terminal tab and git worktree per repo. Workers share a notes file; only the controller talks to you.

- **Repos first:** it asks which repos to open, as names, local paths or git URLs (one per line, optional base branch, branch and task each).
  - Names are looked up under the parent folder, `~/code`, `~/src`, `~/projects`, `~/dev` and `~/work`.
  - URLs are cloned only after you confirm where.
- **Per repo:** creates a worktree from the default branch (or the base you give), opens a tab running `claude` in it, sends the task, then watches for `DONE:`, `BLOCKED:` or a permission prompt and reports back to you.
- **Backends:** cmux, herdr, tmux, zellij and WezTerm, picked automatically.
  - Without any of them it falls back to plain terminal tabs (macOS Terminal or iTerm, `gnome-terminal` on Linux, Windows Terminal `wt`) and a shared status file.
  - Works on macOS, Linux and Windows (WezTerm natively, or tmux under WSL).
- **Notes:**
  - `~/.agent-orchestrator/<session>/controller.md`: tab map, so another controller can take over.
  - `shared-context.md`: tasks, cross-repo contracts, findings log.
- **Invoke:** install agent-kit, then ask in any session, e.g. "be the controller and open a tab per repo for these: api, web, https://github.com/org/worker", or "take over as controller". Or call `/agent-kit:agent-orchestrator`.
- **Approvals:**
  - No `git commit`, `git push`, PR or external post in any tab without your explicit go-ahead in that turn; one go-ahead covers one action.
  - Workers' permission prompts are shown to you, never approved by the controller, and your answer is relayed word for word.
  - Never pushes to main, master, develop or staging, never force-pushes.

## Hooks

`Trigger`s (`{ name, poll() }`) in `src/services/hooks/` auto-start work from Jira assignments and Slack PR-review requests.

```mermaid
flowchart TD
  P["Poll each hook, every 30 min by default (set per hook on the Hooks page)"] --> G{"Usage gate: 5h and 7d under 50%"}
  G -->|no| X[Skip, reason in Hooks page]
  G -->|yes| C["claude -p, read-only MCP tools"]
  C --> V[Validate and dedupe]
  V --> Q[(Queue by Jira priority)]
  Q --> D{"Every 1 min: fewer than 2 hook tabs?"}
  D -->|yes| W["New worktree and cmux tab with seed prompt"]
  W --> H{"5h usage reaches 50%?"}
  H -->|yes| S[Esc and STOP message]
```

| Hook | Picks up | Result |
| --- | --- | --- |
| `jira` | tickets assigned to you in the last 35 min, not Done: `Bug`, `Defect subtask`, `Dev subtask`, or a `Task` with "spike" in the summary (never Stories) | work: branch `fix/<key>`, then wait for approval or open a draft PR; spike: branch `tech/<key>`, read-only |
| `jira-mention-pr` | a Jira comment mentioning you with a GitHub PR link (allowed orgs, repo known from config), last 35 min | tab runs the same PR review command as `slack-pr-review`; skipped while a review is pending |
| `slack-pr-review` | "pr review please" plus a GitHub PR link, mentioning you or in a DM, last 35 min | tab runs your PR-review skill from the profile (or a plain review prompt), drafts a pending review only |

- Manual start: enter a ticket key in the Hooks page. It skips the window, queue and gate, but is still deduped.
- Branch collisions get `-i`, `-ii` suffixes. Base is `origin/HEAD` unless a `baseBranches` rule matches.
- Hook tabs are titled `[hook:<name>] <branch>`. Closing one frees its slot.
- Ticket and Slack text never reaches the work session, only the validated key or PR URL.
- Polls use `claude -p --tools ""` with only read-only MCP tools allowed. MCP writes are refused.

### Hook config

Copy `hooks.config.example.json` to `hooks.config.json` (gitignored, re-read each cycle).

| Key | Purpose |
| --- | --- |
| project and Repository-field mappings | map tickets to repos (no fuzzy matching) |
| `baseBranches` | base-branch rules |
| `completion` | `approve` (default) or `draft-pr` |
| `maxConcurrent` | concurrent hook tabs |
| `pollModel` | model for polls |
| `allowedGithubOrgs` | optional PR URL allow-list |

- State (seen ids, queue, halted tabs) lives in `hooks-state.json`.
- Each poll is a real `claude -p` run, about $0.3 to $1 on Sonnet 5 (measured), up to 48 polls a day per hook while the gate is open.
- To cut cost, lower `pollModel` or remove a hook from `HOOKS`.
- To add a hook, write one `Trigger` file and add it to `HOOKS`.

## Settings and env

Settings live in the MongoDB `settings` collection; env vars override them.

| Variable | Default | Purpose |
| --- | --- | --- |
| `MONITOR_PORT` | `5818` | HTTP port |
| `MONGO_URL` | `mongodb://127.0.0.1:27017` | MongoDB connection |
| `MONGO_DB` | `agent_monitor` | database name |
| `WATCH_DIRS` | saved list | comma-separated repo folders; replaces the saved list |
| `VAULT_PATH` | saved path | notes folder |
| `DISABLE_HOOKS` | unset | `1` disables hook polling |
| `CLAUDE_BIN` | `claude` on `PATH` | path to the Claude binary |
| `MONGO_SERVICE` | `mongodb-community` | Homebrew service the Setup guide starts |
| `TERMINAL_BACKEND` | `auto` | `cmux`, `tmux` or `terminal`; overrides the Setup choice |

## Migrating an existing install

`npm run settings:import -- <flags>` builds the server, then imports a `hooks.config.json` and LaunchAgent plist (names only) into settings.

- All flags are optional.
- Set `MONGO_DB=<db>` to seed a copy first.

| Flag | Value |
| --- | --- |
| `--repo-dirs` | comma-separated repo folders |
| `--vault` | notes folder |
| `--plist` | LaunchAgent plist path |
| `--hooks-config` | `hooks.config.json` path |
| `--display-name`, `--nickname`, `--github` | profile |
| `--create-pr-skill`, `--pr-review-skill` | skill names |
| `--atlassian-site`, `--repository-field` | Atlassian site and custom field id |
| `--work-types`, `--subtask-type` | comma-separated types, subtask type |
| `--usage-state` | usage-state file path |
| `--blocker-sites`, `--blocker-name` | blocker domains and name |
| `--extra-instructions-file` | extra hook instructions file |
| `--dry-run`, `--force` | boolean flags |

```bash
npm run settings:import -- --repo-dirs ~/code,~/projects --vault ~/notes --display-name "Your Name" --github your-handle
```

## Releases

- Every merge to `main` publishes a release on the public mirror.
- Tags start at `v1.0.0` and go up by one per merge. Each digit rolls over after 9: `v1.0.9` -> `v1.1.0`, `v1.9.9` -> `v2.0.0`.
- Run Sync public repo by hand with `major` ticked to force a major bump.
- Titles read `Release - 5 Nov 2026 - 1.0.0` (Sydney date).
- Notes list the change under New, Fixes or Other, a Mods table of version bumps, and a compare link to the previous release.
- Each release also carries every Chrome extension as `<extension>-v<manifest version>.zip` (unzip, then **Load unpacked**).
- To release one extension on its own, push a tag `<extension>-v<manifest version>` (e.g. `njw-analytic-blocker-v0.4.1`) to the public mirror, or publish a release with that tag. The Extension release workflow attaches its zip and fails if the tag and `manifest.json` version differ.
- Dry run: `.github/scripts/next-version.sh v1.0.9`, `.github/scripts/release-title.sh 1.1.0`, `.github/scripts/release-notes.sh . "HEAD~1" HEAD "feat: example" https://github.com/OWNER/REPO v1.1.0`

```mermaid
flowchart LR
  A[Merge to main] --> B[Public sync]
  B --> C[Tag pushed]
  C --> D[Release workflow]
  D --> E[Public release]
```

## Checks

| Script | Does |
| --- | --- |
| `npm run build` | web, then server |
| `npm run build:web` / `build:server` | one half only |
| `npm run dev` | build, then start |
| `npm run setup` | install, build, then the mods question |
| `npm run setup:mods` | the mods question only |
| `npm run test:setup` | mods installer tests |
| `npm run check` | build server, run `dist/check.js` |
| `npm run check:hooks` | hook validation, prompt hygiene, shell quoting |
| `.github/scripts/release-notes.sh . PREV HEAD TITLE URL TAG` | dry run of the release notes |
| `.github/scripts/release-version.test.sh` | version bump and release title tests |
| `extensions/release-zip.sh extensions/<name> [tag]` | dry run of an extension release zip into `dist/` |
| `.github/scripts/licence-check.sh .` | third-party text ships with its `LICENSE` and `NOTICE` (CI on every PR) |

## Security

- Binds to `127.0.0.1` only.
- Rejects foreign `Host` and `Origin` headers (LAN access, DNS rebinding).
- POSTs must be JSON (CSRF).
- Tailnet access only through `tailscale serve`, matched on this Mac's MagicDNS host and its owner's `Tailscale-User-Login`.
- Secrets are never stored in MongoDB; only env var names.
- Hook inputs are validated in code before reaching a session.

## Third-party notices

- `mods/stop-slop` adapts [blader/humanizer](https://github.com/blader/humanizer) (MIT licence, Siqi Chen). Licence and attribution live in that mod's `LICENSE` and `NOTICE`.
- A file copied or reworked from another project goes in a mod with that project's `LICENSE` and a `NOTICE`. The licence check fails the PR otherwise, and the public sync leaves that mod out.

## Limitations

- No token usage or cost per session; the dashboard never fabricates these.
- "Switch to session" in History only works while the cmux tab is open.
- If the cmux daemon is down, only bare agent processes are shown.
