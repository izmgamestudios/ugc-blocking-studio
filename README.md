# UGC Blocking Studio

**v1.0 Beta · Erken erişim** — by Teknodoz. See [`CHANGELOG.md`](CHANGELOG.md).

Low-poly **greybox previz** for UGC / short-form shoots. Place props, cameras and lights the way you would with grey boxes in Blender — without textures — then plan cinematic shots and export a **sketch storyboard**.

> Prototype (MVP). Ships with the **UGC House** preset: 9 sets (Salon, Mutfak, Yemek, Balkon, Giriş, Flex Studio, Çalışma, Yatak, Vanity), each with its A/B/C camera system.

## Features

| Area | What you get |
|---|---|
| **2D plan editor** | Top-down SVG plan. Drag props, cameras, lights **and their aim targets**. Wheel zoom, drag to pan, grid snap (Shift = free). Alt-drag a camera to move it with its target. |
| **3D viewport** | react-three-fiber greybox, edge lines, orbit + transform gizmo (move / rotate-Y), cutaway walls, sketch mode. Same state as 2D — edit in either. |
| **Camera view** | Through-the-lens preview with full-frame-equivalent focal length (16–135 mm), aspect (9:16, 16:9, 1:1, 4:5), rule-of-thirds + 9:16 UI safe zones, grey / sketch look, move playback + scrub. |
| **Semi-auto tools** | *Oto A/B/C* per room (A wide 24 mm corner, B medium 35 mm dolly-in, C overhead 50 mm on the detail prop) · *3-point light* around any camera (key/fill/back, house Kelvin) · *Aim at hero* · *Frame for shot size* (WS/MS/CU/… moves the camera to the right distance) · *House light standard* (key 4300 K, practical 2700 K). |
| **Prop library** | 45 low-poly presets in 10 categories (sofas, island, beds, vanity, desk, lamps, door/window, paper backdrop, softbox…). Click → selected room, or drag onto the 2D plan. |
| **Rooms** | `O` / “Oda çiz”: drag to draw with snap + live size. Drag a selected room to move it **with its contents**, corner handles to resize. |
| **Layers** | Rooms, mimari, mobilya, dekor, aydınlatma, stüdyo, kameralar, ışıklar + custom layers. Visibility, lock, reorder. Hidden layers are excluded from previews and exports. |
| **Transform** | `G` move · `R` rotate · `S` scale (writes real size in meters, keeps floor contact). |
| **Timeline** | Clips = shots. Scrub playhead, play the whole sequence (`Space`), trim/extend from either edge, **split** at playhead (`B`), **merge** adjacent clips of the same camera, ripple delete. |
| **Keyframes** | `K` writes the camera's current pose at the playhead (Catmull-Rom interpolation of position, target and focal length). ◆ click = jump camera to key, Shift+click = delete. |
| **Export** | Camera preview → **PNG** (short side 1080 px) and **MP4** (720p / 1080p, 24/30 fps, grey or sketch) rendered frame-accurately in the browser via WebCodecs. |
| **Shot list** | Camera, shot size, move (dolly / truck / pan / orbit / crane), amount, duration, notes. Reorder, preview, total runtime. |
| **Storyboard** | One click → sheet with top-down plan + numbered cameras, shot table and rendered frames (sketch or grey, start or end frame) with move arrows. Export **PNG** + **scene JSON**. |
| **Persistence** | Autosave to localStorage, `Kaydet` → Node API (`data/scenes/<id>.json`), JSON import/export. Undo/redo (80 steps). |

## Editor (Blender-style)

| Area | What you get |
|---|---|
| **Menu bar** | Dosya · Düzenle · Ekle · Nesne · Görünüm · Oynatma · Çekim · Render · Yardım, with shortcut hints and check marks; workspace tabs Layout / Plan / 3D. |
| **Panels** | Tool shelf `T`, sidebar (camera view + properties) `N`, library / layers `Shift+T`; `Ctrl+Space` maximizes the pane under the pointer. Panel state is remembered per browser. |
| **Search & add** | `F3` command search (Turkish-diacritic tolerant: `isik` finds `ışık`), `Shift+A` add menu at the pointer, `F1` shortcut sheet. |
| **Status bar** | Context key hints, selection, scene stats. |
| **Technique library** | `L`: 48 camera techniques from Vineyard's *Sinemada Çekim Teknikleri* with page references; 27 of them build a keyframed shot on the selected camera in one click. |
| **Templates** | Çekim → Şablon: Hook → Demo → CTA, Ürün reveal, Zoom In'e Kesme, Set turu, Rutin montajı — a new camera plus a shot sequence in any set. |
| **Media layers** | Sidebar → Medya (`M`): video/image files, webcam and phones (QR) as layers over the camera view. Stack video over video, opacity / position / scale / mirror, bind a layer to a scene camera, rectangle or ellipse masks (feather, invert), green screen (chroma key with spill suppression) and AI background removal. Clips follow the timeline (seek while scrubbing, drift-corrected playback); media tracks show under the shots. Composite recording (3D + layers + audio) to WebM; any live layer can be recorded into a clip at the playhead. Media is session-only, never written to the scene JSON. |
| **Phone camera (QR)** | Ekle → Telefon kamerası: scan the QR, pick front/back and the scene camera (e.g. `MT-B`) on the phone, press Yayınla; the phone's ● records into the studio timeline. |
| **Phone motion → scene camera** | On the phone page pick the scene camera and press **Jiroskop** (rotation, every phone) or **AR 6DoF** (position + rotation, Android ARCore via WebXR): the bound camera pans / tilts / rolls (and moves, in AR) with the phone in 2D, 3D and the camera view. ⟲ Sıfırla recalibrates; ● Kaydet records a **motion log** into the scene; Medya → Hareket logları turns a log into a keyframed shot. |
| **`.cmrtdz`** | Dosya → Dışa aktar / İçe aktar (`Ctrl+Shift+E` / `Ctrl+Shift+O`): gzip JSON package with the scene and its motion logs. Spec: [`docs/CMRTDZ.md`](docs/CMRTDZ.md). |
| **Mobile** | Under 760 px: compact header (logo, beta badge, undo, search, ☰ menu sheet with every desktop menu), one pane at a time with a bottom navigation (Plan · 3D · Kamera · Timeline · Kütüphane), a + button for the Ekle sheet, 44 px touch targets, safe-area aware. |
| **Beta tools** | `#test` device test and `docs/QA-BETA.md` checklist; in-app feedback (Yardım → Geri bildirim, `#feedback`) to a Supabase insert-only table — setup in [`docs/FEEDBACK.md`](docs/FEEDBACK.md). |
| **Tutorial** | 11-step guided tour, opens on first visit; Yardım → Adım adım eğitim. |

Key shortcuts: `G`/`R`/`S` move/rotate/scale · `X` delete · `Shift+D` duplicate · `Alt+A` deselect · `O` draw room · `Q`/`E` ±15° · `Space` play · `←`/`→` frame · `↑`/`↓` shot · `B` split · `K`/`I` keyframe · `Ctrl+J` merge · `Numpad7`/`Numpad3` plan/3D · `Home` fit · `Alt+Z` cutaway · `F12` PNG · `Ctrl+F12` MP4 · `Shift+F12` storyboard · `Ctrl+Z` / `Ctrl+Shift+Z`. Full list: `F1` (generated from `src/lib/commands.ts`).


## Stack

- Vite + React 19 + TypeScript (strict)
- three.js via `@react-three/fiber` + `@react-three/drei`
- mediabunny (WebCodecs → MP4 muxing)
- zustand (scene store + undo history)
- `server/index.mjs` — zero-dependency Node HTTP server: scene CRUD + static hosting of `dist/`

## Demo (no server)

The app is fully static: without the Node API it switches to **demo mode** (badge in the toolbar) — scenes autosave in the browser, `JSON indir` / `İçe aktar` move them around, PNG / MP4 / storyboard export all run client-side.

- **GitHub Pages:** `.github/workflows/pages.yml` builds and deploys on every push to `main`. One-time: *Settings → Pages → Source: GitHub Actions*. Note: Pages on a **private** repo needs a paid GitHub plan (Pro/Team); otherwise make the repo public or use any static host.
- **Any static host / local file server:** `npm run build` → upload `dist/` (relative asset paths, works in a sub-folder).

## Set Bible data (UGC House)

The physical house the studio plans is described in `data/ugc-house.json` (source: the **UGC House — Set Bible** canvas, originals in `design/set-bible/`).

| Path | Contents |
|---|---|
| `data/ugc-house.json` | 9 sets + 3 utility zones with wall openings, 27 camera marks, 49 prop placements, 4 practicals (meters), light standard, palette, continuity matrix, safety lists, sprints |
| `data/types.ts` | TypeScript contract (`UgcHouse`, `Room`, `CameraAngle`, …) |
| `src/lib/house.ts` | Typed access + lens/FOV helpers, covered by `npm test` (Vitest) |
| `src/presets/ugcHouse.ts` | Builds the studio scene entirely from `ugc-house.json`: rooms + wall openings, 49 props, practical lamps, S1 camera marks and shots |

- **Angle system:** `A` wide / 150 cm / 24 mm · `B` medium / 120 cm / 35 mm · `C` detail or overhead / 50 mm
- **Light:** key/fill 4300K, practicals 2700K, camera WB manual 4300K, 9:16, 4K/30 fps
- `floorMark` positions are approximate (±0.3 m) until confirmed against real measurements (sprint S0).

## Media libraries (all free, open source)

| Library | License | Used for |
|---|---|---|
| [`@mediapipe/tasks-vision`](https://www.npmjs.com/package/@mediapipe/tasks-vision) 1.2.3 + Selfie Segmenter model | Apache-2.0 | In-browser background removal (`src/media/segmenter.ts`). WASM is self-hosted by a Vite plugin (`dist/mediapipe/`, loaded only when used); model in `public/models/`. |
| [`peerjs`](https://www.npmjs.com/package/peerjs) 1.5.5 | MIT | Phone ↔ studio WebRTC (`src/media/phone.ts`). Video goes peer-to-peer, encrypted; the PeerJS server only does signaling. |
| [`qrcode`](https://www.npmjs.com/package/qrcode) 1.5.4 | MIT | QR for the phone link. |

Green screen and masks are our own canvas code (`src/media/sync.ts`, `src/media/compositor.ts`).

**Camera tracking — why no OpenCV.js / tracking.js / AR.js / MindAR.** Optical flow (OpenCV.js, ~8–10 MB) only yields 2D pixel shift, not metric xyz, and confuses pan with sideways moves; tracking.js is unmaintained since 2016; AR.js and MindAR track only while a printed marker / target image is in view. The phone's own sensors are more accurate and free: the gyroscope (`DeviceOrientation`, every phone) for pan/tilt/roll, and WebXR `immersive-ar` (ARCore) for 6DoF position in metres. Double-integrating the accelerometer for position drifts by metres within seconds, so it is not used. Math: `src/motion/orientation.ts`.

**Signaling server.** By default the free public PeerJS server is used. To self-host (recommended for production), run [`peer`](https://www.npmjs.com/package/peer) and build with:

```bash
VITE_PEER_HOST=peer.example.org VITE_PEER_PORT=443 VITE_PEER_PATH=/ VITE_PEER_SECURE=true npm run build
```

Phones need HTTPS for camera access (GitHub Pages is HTTPS). Without a TURN server, phone and studio should be on the same network.

## Sources

Camera technique names and page numbers follow Vineyard, J. (2010). *Sinemada Çekim Teknikleri* (G. Rızaoğlu, Trans.). İstanbul Organizasyon. Descriptions are paraphrased. Full bibliography: [`docs/KAYNAKCA.md`](docs/KAYNAKCA.md).

## Design system

UI tokens and component guidelines live in the **UGC Blocking Studio** design system: https://claude.ai/artifact/9vydd7VMzov1sqTvW7X3qM

- `src/styles.css` `:root` uses the same token names (`--surface-000/100/200`, `--ink`, `--ink-muted`, `--accent`, `--accent-soft`, …).
- `src/lib/theme.ts` holds the colors SVG attributes and three.js materials need as literals (selection accent, clip lanes, greybox palette).

## Run

```bash
npm install
npm run dev          # API :8787 + Vite :5173 (proxy /api)
npm test             # Vitest: Set Bible data integrity + lens math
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
src/lib/shots.ts            shot evaluation, keyframes, split / trim / merge
src/lib/library.ts          low-poly prop presets
src/lib/layers.ts           layer model (visibility / lock)
src/presets/ugcHouse.ts     UGC House layout
src/components/*            Plan2D, Viewport3D, CameraView, Timeline, ExportModal, LeftPanel (library + layers), Inspector, ShotList, StoryboardModal, Toolbar
```

## Roadmap (sprints)

1. ~~**S1 – Blocking depth:** room drawing, prop library, layers, scale~~ ✅ · next: wall openings (door/window cut), multi-select, prop rotation on X/Z.
2. ~~**S2 – Cinematics:** keyframes, timeline split/trim/merge, PNG/MP4 export~~ ✅ · next: transitions (cut/dissolve), audio track, per-key easing curves.
3. **S3 – AI bridge:** per-shot prompt builder (set prompt + shot size + lens + move) → image/video models (e.g. Wan 2.2 on RunPod); depth/edge pass export as ControlNet guides.
4. **S4 – Team:** Supabase auth + RLS per workspace, shared scenes, comments on shots, creator booking per set.
5. **S5 – Gamification:** "Same Set Challenge" templates, creator badges, public set gallery.
