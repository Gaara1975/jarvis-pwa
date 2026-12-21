# Jarvis PWA (iPhone-first)

Installable mobile web UI for Jarvis. Visual language from the original orb HUD (cyan, Orbitron/Outfit).

## v1 API contract only

The UI talks to Claude’s hosted API. Supported routes:

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/jarvis` | Morning briefing JSON |
| `POST` | `/jarvis/log` | `{ "text": "..." }` → `{ "ok": true }` |
| `POST` | `/jarvis/approvals/{uuid}` | `{ "approve": true\|false }` |

Auth header on every protected request: **`X-Jarvis-Token`**.

There is **no** `/api/chat`, `/api/state`, or `/api/brief` in v1. Chat is disabled in the UI.

## Configure

1. Open **Settings** in the app.
2. Set **API base URL** (e.g. `https://jarvis-api.onrender.com` — no trailing slash required).
3. Set **X-Jarvis-Token** (same value as Render `JARVIS_TOKEN`).
4. Save. Token and base stay in `localStorage` only — never in the repo.

## Local preview

```bash
python3 -m http.server 8765
# open http://127.0.0.1:8765
```

Add to Home Screen from iPhone Safari for standalone mode.

## Files

- `index.html` — full PWA UI (Home briefing, Memory, Approvals, Settings)
- `manifest.json` — install metadata
- `sw.js` — offline shell only (does not cache API responses or tokens)
- `icon-192.png` / `icon-512.png` — Home Screen icons

## Cold starts

Render free tier sleeps after ~15 minutes idle. The UI shows a loading/retry state; wait ~60s and refresh if the first request times out.

## Safety

- No secrets in this repository
- Approvals are record-only in v1 (no external side effects)
- Reject sends `{ "approve": false }`
