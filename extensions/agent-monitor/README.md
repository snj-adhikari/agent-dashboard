# Agent Dashboard extension

Toolbar popup listing every agent session by repo and worktree.

- Badge shows the session count, refreshed every 3 minutes.
- Reads the local monitor at `http://localhost:5818`.
- Install: `chrome://extensions` -> Developer mode -> **Load unpacked** -> this folder, or the release zip.
- Another monitor: change `MONITOR_URL` in `sessions.js` and `host_permissions` in `manifest.json`.
