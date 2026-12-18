# GTA - Blocker

Stops Claude in Chrome from polluting analytics, tag manager and ad data on the sites you choose.

![GTA - Blocker popup](../../docs/blocker-popup.png)

## Install

- Download `njw-analytic-blocker-v<version>.zip` from the [latest release](https://github.com/snj-adhikari/agent-dashboard/releases/latest) and unzip it.
- `chrome://extensions` -> Developer mode -> **Load unpacked** -> the unzipped folder.
- Or use **Add to this device** on the Agent Dashboard plugin page.

## Sites

- Set them in the popup: **+ Add <current site>**, or type a domain and **Add**. Subdomains are included.
- Adding a site asks for host access; grant it so cookie purging works. **Grant access** asks again, **Remove** drops it.
- Stored in `chrome.storage.sync`; the first run seeds them from `config.json`.

## Scope

- Only tabs in a tab group whose title contains "Claude". Your own tabs on the same sites are untouched.
- Group named differently? Change `CLAUDE_GROUP` in `scope.js`.

## What it blocks

- GA, GTM, Google ad and Insider requests started by your sites.
- Third-party XHR, ping, websocket and beacon requests. Scripts, images, CSS, fonts and Cloudflare challenges still load.
- Ad click ids on navigation (`gclid`, `fbclid`, `msclkid`, `_gl` and similar).
- Tracking cookies (`_ga*`, `_gcl_*`, `_fbp`, Insider) as they're set. Page scripts see an empty `document.cookie`; login cookies are kept.

## Popup log

- Every blocked request, newest first, for this tab or all tabs, with counts per kind.
- Kinds: Analytics event, Tag manager, Ad request, Insider, Third-party request, Click ids stripped.
- Badge shows the tab's count. **Clear** empties the log; it also resets on Chrome restart (last 300 kept).

## Check

- `node rules.test.js`
