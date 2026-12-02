# PR Review Helper

Chrome extension for GitHub pull requests: collapses test files on the Files changed page and hands a review-only prompt to Claude.

## What it does

- Collapses test files on load (default patterns: `__tests__`, `__snapshots__`, `__mocks__`, `tests/`, `test/`, `e2e/`, `cypress/`, `*.test.*`, `*.spec.*`, `*Test.php`, `*_test.go`, `test_*.py`, `*.snap`). Edit them in the popup.
- Does not tick Viewed unless "Also tick Viewed" is on.
- A file you expand by hand stays expanded for that PR (kept across lazy loading and reloads) until "Hide tests" or "Forget this PR".
- A floating toolbar at the bottom shows "N test files collapsed of M files" (click to list them), Show/Hide tests, Review with Claude and Copy context. It follows GitHub light and dark.

## Install

1. `chrome://extensions` -> Developer mode -> Load unpacked -> select `extensions/pr-review`.
2. Run `cat ~/.config/agent-monitor/token`, open the extension popup and paste the result into "agent-monitor token".
3. The popup status line reads "Connected" once agent-monitor is running and the token is right.

## Review with Claude

- Choose "PR review main agent" to send to the already open PR review session, or "New session" to open a fresh one.
- The prompt is review-only: findings with file and line, no code changes, no commits or pushes, nothing posted to GitHub. It includes the repo, PR title, URL, branches, changed files (tests marked), your text selection and the focused review comment.
- If no main agent is open the toolbar says so and offers "New session". The server never starts headless Claude.
- Copy context copies the same prompt, for pasting into Claude in Chrome or Gemini in Chrome.

## Permissions

- `storage`: settings (sync), token and per-PR expanded files (local).
- `clipboardWrite`: Copy context.
- `https://github.com/*`: run the content script on pull request pages.
- `http://localhost:5818/*`: the background worker talks to agent-monitor. This is the only network call; no remote code is loaded.

## Limits

- The classic Files changed view is verified. The newer React view is best effort and the toolbar shows "not supported on this view" when no file containers are recognised.

## Check

- `node extensions/pr-review/lib.test.js`
