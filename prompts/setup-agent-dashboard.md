Set up Agent Dashboard on this Mac from this repo, following the README "Set it up, step by step" section.

1. Check prerequisites: Node 20+, git, and a terminal backend (cmux preferred, else tmux). Report anything missing with the install command; don't install without asking.
2. MongoDB: check `mongodb://127.0.0.1:27017` answers. If not, suggest `brew services start mongodb-community` (or the Docker command in the README) and wait for me.
3. Run `npm install && npm run build`, then start it with `npm start` in the background and confirm `http://localhost:5818` responds.
4. Open `http://localhost:5818/setup` for me and walk me through the onboarding wizard: repo folders, profile, terminal backend. Ask me for each value; don't guess personal details.
5. Optional, ask first: install the background service from the Setup page so it starts at login.
6. Mods: run `npm run setup:mods -- --list`, show me the list and ask whether I want all, a selection or none. Then run `npm run setup:mods -- --all` or `npm run setup:mods -- --only <names>`. Point out `agent-monitor-hook` (sessions report their status), `factory` and `agent-score`.
7. Finish with `npm run check` and a short list of what is set up and what I skipped.

Never commit `hooks.config.json`, `hooks-state.json`, `push-state.json` or any secret.
