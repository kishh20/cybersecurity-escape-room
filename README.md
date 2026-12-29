# Cybersecurity Escape Room — 3-Room Static Web App

An integrated 3-room browser-based 3D cybersecurity escape room designed for static hosting (GitHub Pages):

1. **Room 1 — Midnight Lockdown** (`./index.html`): Corporate reception investigation with integrated Helix Secure webshell.
2. **Room 2 — The Hacker's Secret Office** (`./room2/`): 3D office investigation (59 interactive objects, documents, bookshelf, safe, concealed door) with a Room 1-style client-side webshell.
3. **Room 3 — Operation Dark Server** (`./room3/`): Server facility finale (24 racks, workstations, vault) with a Room 1-style client-side webshell and in-browser binary/forensic tools (plus optional file downloads).

## Features
- **Start Passcode Gate**: Game entry is protected by a passcode gate (verified via SHA-256). Ask your organiser for the event passcode.
- **Sequential Room Progression**: Room 1 unlocks Room 2; Room 2 unlocks Room 3. Both Room 1 and Room 2 master keys are required to escape Room 3.
- **Unified Client-Side Webshell**: All three rooms use the same lightweight Room 1-style docked webshell — no Docker, backend server, or external terminal container required.

## Controls
- Click the 3D room to look around (or drag on trackpad/touch).
- `WASD` move, `Shift` sprint, `Space` jump (Room 1), `E` interact, `Esc` release pointer / close overlays.
- Use the docked **Webshell** on the right (expand `↗`, collapse `✕`, reopen via `Open webshell`).

## Local Development
Serve the repo root with any static HTTP server (e.g. `python -m http.server 8000`) and open `http://localhost:8000/`.

To rebuild Room 2 from source:
```bash
cd room2-src
npm install
npm run build
```
Output is written directly to `room2/`.

## Deployment
Hosted via **GitHub Pages** directly from the repository root (`main` branch, `/` folder). No backend services or secrets are committed to this repository.
