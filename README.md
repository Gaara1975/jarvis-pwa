# Jarvis PWA

iPhone-first installable web client for the remote Jarvis API. Dark orb HUD, cyan accents, Orbitron/Outfit typography.

## API v1
- GET `/jarvis` — briefing, memory and pending approvals
- POST `/jarvis/log` — `{ "text": "..." }`
- POST `/jarvis/approvals/{uuid}` — `{ "approve": true|false }`

Every protected request includes `X-Jarvis-Token`. The API base URL and token are stored in this browser's localStorage only. Never commit credentials.

## Setup
1. Host this folder as a static site over HTTPS.
2. Open Settings and enter the API base URL and the same token configured as `JARVIS_TOKEN` on the API.
3. Save connection. The app will request `GET /jarvis`.
4. On iPhone, open in Safari → Share → Add to Home Screen.

## v1 behavior
- Home displays only fields returned by `GET /jarvis`.
- Memory displays only the API's `memory[]` entries. A note can be added only by a deliberate user action via `POST /jarvis/log` (no automatic writes).
- Approvals come only from `approvals[]`; approve/reject submits the exact boolean to the UUID route. The API records the decision only; it does not execute an external action.
- Chat, Gmail OAuth, weather, editing and unsupported routes are not implemented.
- The service worker caches only the static shell, never API requests or credentials.

## Local preview
```sh
python3 -m http.server 8765
```
Open `http://127.0.0.1:8765`. For real API use, configure HTTPS and correct API CORS origin.

## Troubleshooting
A free API host may sleep. If the first request times out, wait about a minute and tap Refresh. A 401 means the token is wrong; network/CORS errors require checking the API URL and server CORS allow-list.


## Morning briefing

When the API URL and Jarvis token are configured, the PWA requests `GET /jarvis` on launch, displays the returned `spoken` briefing, and reads it aloud when browser speech is available. The briefing is built from saved tasks and events, recent completions, and pending approvals. Email and calendar details only appear after those sources are integrated; the PWA never fabricates them.


## Push notifications
Open Settings after Jarvis is installed on the iPhone Home Screen. Tap **Enable notifications** and allow the iOS permission prompt. Use **Send test** to verify delivery. iOS web push requires iOS/iPadOS 16.4 or later and the installed Home Screen app; a normal Safari tab cannot subscribe on iPhone.
