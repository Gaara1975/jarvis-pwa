# Jarvis — Personal AI (iPhone-first PWA)

Frontend from the original local Jarvis project, evolved into an installable mobile web app for iPhone Safari / Home Screen.

## What’s here

- `index.html` — UI (orb HUD, chat, brief, approvals, memory, settings)
- `manifest.json` + `sw.js` — PWA installability and offline shell
- `icon-192.png` / `icon-512.png` — Home Screen icons
- Original Python sources (`jarvis.py`, `jarvis_ui.py`, `brief.py`, `memory/`, `notes/`) kept for reference / local dev only

## Constraints

- **iPhone-first**: no dependency on a laptop for runtime.
- Backend + persistent memory must be hosted remotely (Claude’s FastAPI + remote store).
- Token / API base are stored in `localStorage` only — never committed.
- Free-tier friendly: graceful empty states, manual refresh, cold-start tolerant.

## Local preview

Serve the folder with any static server, e.g.:

```bash
python3 -m http.server 8765
# open http://127.0.0.1:8765
```

Or run the original Flask UI (laptop-only):

```bash
pip install flask google-genai ddgs
export GEMINI_API_KEY=...
python jarvis_ui.py
```

## Settings

In the app: **Settings** tab → set API base URL and token → Save.  
The UI will call:

- `GET /jarvis` (Claude data contract)
- `POST /jarvis/approvals/{id}`
- `POST /api/chat` / `/api/state` / `/api/brief` when talking to the original local server

## Safety

- No secrets in this repo
- Approvals required for mutating actions
- Constitution memory is never auto-edited
