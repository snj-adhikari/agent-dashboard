# Agent Reviewer 007

Chrome extension for GitHub pull requests: a secret-agent PR reviewer that collapses test files on the Files changed page and hands a review-only prompt to Claude.

## What it does

- Collapses test files on load (default patterns: `__tests__`, `__snapshots__`, `__mocks__`, `tests/`, `test/`, `e2e/`, `cypress/`, `*.test.*`, `*.spec.*`, `*Test.php`, `*_test.go`, `test_*.py`, `*.snap`). Edit them on the Settings page.
- Does not tick Viewed unless "Also tick Viewed" is on.
- A file you expand by hand stays expanded for that PR (kept across lazy loading and reloads) until "Hide tests" or "Forget this PR".
- A floating toolbar at the bottom shows "N test files collapsed of M files" (click to list them), Show/Hide tests, Review with Claude and Copy context. It follows GitHub light and dark.

## Popup and Settings

- On a PR Files changed page the popup shows a summary: how many test files were collapsed and how many ticked Viewed, out of the total, with a breakdown by kind (e.g. "unit tests 8, snapshots 3, e2e 2, mocks 1") and the collapsed file names under "Show files". It also keeps the Connected status, Review this PR, Forget this PR and Update.
- Settings — "Collapse test files", "Also tick Viewed" and the test-file patterns (with "Reset to defaults") — live on the extension's options page, opened from the popup's "Settings" link or from Chrome's "Extension options" (Manage extension). Patterns default to the list above.

## Install

1. Run agent-monitor. On startup it writes its bearer token to `token.json` in the install folder, so no token needs pasting. The install folder defaults to this extension inside the server's main checkout (`<main checkout>/extensions/agent-reviewer`, e.g. `~/Drive/agent-monitor/extensions/agent-reviewer`), overridable with `$AGENT_REVIEWER_INSTALL_DIR`. `token.json` is gitignored.
2. `chrome://extensions` -> Developer mode -> Load unpacked -> select that folder. Keep the checkout on `main`.
3. The popup status line reads "Connected to agent-monitor" once it is running. If `token.json` is missing (e.g. an override folder with no server running), the popup shows a manual token box as a fallback.

## Review with Claude

- From the popup "Review this PR", or the toolbar "Review with Claude": choose "Main agent" to send to the already open PR review session, or "New session" to open a fresh one.
- The prompt is review-only: findings with file and line, no code changes, no commits or pushes, nothing posted to GitHub. It includes the repo, PR title, URL, branches, changed files (tests marked), your text selection and the focused review comment.
- If no main agent is open the toolbar says so and offers "New session". The server never starts headless Claude.
- Copy context copies the same prompt, for pasting into Claude in Chrome or Gemini in Chrome.

## Update

- The popup shows the installed version and an "Update" button. When the install folder is inside a git checkout it runs `git pull --ff-only` there (refusing with a clear message if the checkout is off `main` or cannot fast-forward); only when the folder is not inside a checkout does it fall back to copying `extensions/agent-reviewer` from `origin/main`. `token.json` is kept and the extension reloads. Plain git scripts only; Claude is never started.

## Permissions

- `storage`: settings (sync), fallback token and per-PR expanded files (local).
- `clipboardWrite`: Copy context.
- `https://github.com/*`: run the content script on pull request pages.
- `http://localhost:5818/*`: the background worker talks to agent-monitor. This is the only network call; no remote code is loaded.

## Icons

- `icon.svg` is the single source; `icons/icon-{16,32,48,128}.png` are rendered from it. The spy silhouette with magnifying glass over a diff reads down to 16px; the "007" badge appears only on the 128px icon.

## Limits

- The classic Files changed view is verified. The newer React view is best effort and the toolbar shows "not supported on this view" when no file containers are recognised.

## Check

- `node extensions/agent-reviewer/lib.test.js`
