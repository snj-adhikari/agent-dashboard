# Agent Reviewer 007

Collapses test files on GitHub PRs and hands a review-only prompt to Claude.

## What it does

- Collapses test files on Files changed (`__tests__`, `*.test.*`, `*.spec.*`, `test_*.py`, `*_test.go`, `*.snap` and more). Patterns live in Settings.
- Files you expand stay expanded for that PR until **Hide tests** or **Forget this PR**.
- Ticks Viewed only if **Also tick Viewed** is on.
- Bottom toolbar: collapsed count, Show/Hide tests, **Review with Claude**, **Copy context**. Follows GitHub light and dark.
- Popup: summary by kind, collapsed file names, connection status, **Review this PR**, **Update**.

## Install

- Run agent-monitor; it writes its token to `token.json` (gitignored) in the install folder.
- Install folder: `<main checkout>/extensions/agent-reviewer`, or `$AGENT_REVIEWER_INSTALL_DIR`.
- `chrome://extensions` -> Developer mode -> **Load unpacked** -> that folder. Keep the checkout on `main`.
- Popup reads "Connected to agent-monitor" when it works; with no `token.json` it offers a manual token box.

## Review with Claude

- **Main agent** sends to the open PR review session; **New session** opens a fresh one.
- Review only: findings with file and line, no edits, commits, pushes or GitHub posts.
- Prompt carries repo, PR title, URL, branches, changed files, your selection and the focused comment.
- **Copy context** copies the same prompt for Claude in Chrome or Gemini.

## Update

- **Update** runs `git pull --ff-only` in the checkout (refuses off `main`), or copies from `origin/main` outside one. Keeps `token.json` and reloads.

## Permissions

- `storage`, `clipboardWrite`, `https://github.com/*`, and `http://localhost:5818/*` (its only network call).

## Limits

- Classic Files changed view is verified; the newer React view is best effort.

## Check

- `node extensions/agent-reviewer/lib.test.js`
