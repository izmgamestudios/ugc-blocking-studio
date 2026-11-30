# UGC Blocking Studio

Low-poly **greybox previz** for UGC / short-form shoots. Place props, cameras and lights the way you would with grey boxes in Blender — without textures — then plan cinematic shots and export a **sketch storyboard**.

> Prototype (MVP). Ships with the **UGC House** preset: 9 sets (Salon, Mutfak, Yemek, Balkon, Giriş, Flex Studio, Çalışma, Yatak, Vanity), each with its A/B/C camera system.

## Features

| Area | What you get |
|---|---|
| **2D plan editor** | Top-down SVG plan. Drag props, cameras, lights **and their aim targets**. Wheel zoom, drag to pan, grid snap (Shift = free). Alt-drag a camera to move it with its target. |
| **3D viewport** | react-three-fiber greybox, edge lines, orbit + transform gizmo (move / rotate-Y), cutaway walls, sketch mode. Same state as 2D — edit in either. |
| **Camera view** | Through-the-lens preview with full-frame-equivalent focal length (16–135 mm), aspect (9:16, 16:9, 1:1, 4:5), rule-of-thirds + 9:16 UI safe zones, grey / sketch look, move playback + scrub. |
| **Semi-auto tools** | *Oto A/B/C* per room (A wide 24 mm corner, B medium 35 mm dolly-in, C overhead 50 mm on the detail prop) · *3-point light* around any camera (key/fill/back, house Kelvin) · *Aim at hero* · *Frame for shot size* (WS/MS/CU/… moves the camera to the right distance) · *House light standard* (key 4300 K, practical 2700 K). |
| **Shot list** | Camera, shot size, move (dolly / truck / pan / orbit / crane), amount, duration, notes. Reorder, preview, total runtime. |
| **Storyboard** | One click → sheet with top-down plan + numbered cameras, shot table and rendered frames (sketch or grey, start or end frame) with move arrows. Export **PNG** + **scene JSON**. |
| **Persistence** | Autosave to localStorage, `Kaydet` → Node API (`data/scenes/<id>.json`), JSON import/export. Undo/redo (80 steps). |

Shortcuts: `G` move · `R` rotate · `Q`/`E` ±15° · `Ctrl+D` duplicate · `Del` delete · `Ctrl+Z` / `Ctrl+Y` · `Esc` deselect.

## Stack

- Vite + React 19 + TypeScript (strict)
- three.js via `@react-three/fiber` + `@react-three/drei`
- zustand (scene store + undo history)
- `server/index.mjs` — zero-dependency Node HTTP server: scene CRUD + static hosting of `dist/`

## Run

```bash
npm install
npm run dev          # API :8787 + Vite :5173 (proxy /api)
```

Production:

```bash
npm run build
npm start            # serves dist/ + API on http://127.0.0.1:8787
```

Env: `PORT` / `API_PORT` (8787), `HOST` (127.0.0.1), `DATA_DIR` (./data/scenes).

## Security notes

- API binds to `127.0.0.1` by default; scene ids are whitelisted (`^[A-Za-z0-9_-]{1,64}$`) → no path traversal.
- 5 MB body limit, JSON-only `PUT`, structural validation, atomic writes (tmp + rename).
- Static server resolves paths inside `dist/` only; CSP, `nosniff`, `X-Frame-Options: DENY`, `no-referrer`.
- No auth yet — **do not expose publicly** without a reverse proxy + auth (see roadmap).

## Project layout

```
server/index.mjs            Node API + static server
src/types.ts                Scene model (meters, three.js axes)
src/store.ts                zustand store, actions, undo, autosave
src/lib/auto.ts             semi-auto camera / light / framing tools
src/lib/lens.ts             focal length ↔ FOV, shot-size framing
src/lib/moves.ts            camera move evaluation (dolly, pan, orbit…)
src/lib/capture.ts          off-screen frame capture
src/lib/storyboard.ts       storyboard sheet composer (canvas 2D)
src/presets/ugcHouse.ts     UGC House layout
src/components/*            Plan2D, Viewport3D, CameraView, Inspector, ShotList, StoryboardModal, Toolbar
```

## Roadmap (sprints)

1. **S1 – Blocking depth:** room drawing by drag, door/window openings, prop library (sofa, island, bed… low-poly presets), multi-select.
2. **S2 – Cinematics:** keyframed camera paths (bezier), lens change over time, animatic export (WebM via MediaRecorder).
3. **S3 – AI bridge:** per-shot prompt builder (set prompt + shot size + lens + move) → image/video models (e.g. Wan 2.2 on RunPod); depth/edge pass export as ControlNet guides.
4. **S4 – Team:** Supabase auth + RLS per workspace, shared scenes, comments on shots, creator booking per set.
5. **S5 – Gamification:** "Same Set Challenge" templates, creator badges, public set gallery.
