# UGC Blocking Studio

**Demo:** https://izmgamestudios.github.io/ugc-blocking-studio/

Previz tool for **UGC House**: low-poly 2D/3D scenes, camera and light placement, automatic A/B/C angles, shot lists and sketch storyboards. The goal is that a creator knows the framing before arriving on set.

The data source is the **UGC House — Set Bible** design canvas: https://claude.ai/artifact/SJFqvRJnHog5eztcgWZ4Xx

## Quick start

```bash
npm install
```

```bash
npm run dev
```

```bash
npm test
```

## Demo deploy

`.github/workflows/pages.yml` runs tests + build on every PR and deploys `main` to GitHub Pages.

One-time setup: **Settings → Pages → Build and deployment → Source: GitHub Actions.**

## Current scope (Sprint 1)

- 2D floor plan in meters, rendered from `data/ugc-house.json`
- House sprint S1 hero sets active: **SL Salon, MT Mutfak, FS Flex Studio**; the other 6 sets are shown greyed out with their sprint tag
- A/B/C camera marks with 9:16 horizontal FOV wedges (heading assumed toward room center until real measurements land)
- Inspector panel: use cases, hero objects, light setup, lens/FOV/height per angle, copyable AI Set Prompt
- Vitest data integrity and lens math tests

## Repository layout

| Path | Contents |
|---|---|
| `data/ugc-house.json` | Set Bible as structured data: 9 sets, 27 camera marks (meters), light standard, palette, continuity matrix, safety lists, sprints |
| `data/types.ts` | TypeScript contract for `ugc-house.json` (`UgcHouse`, `Room`, `CameraAngle`, …) |
| `src/lib/house.ts` | Typed data access + geometry/lens helpers (shared by 2D now, 3D next) |
| `src/components/` | `FloorPlan` (SVG) and `Inspector` |
| `design/set-bible/` | Original Set Bible canvas sources (`*.dc.html` + `canvas.json`), 8 boards |

## Data model at a glance

- **Coordinates:** meters, origin at the floor plan's top-left corner (balcony/window side = `y: 0`). House bounds are 15.27 × 10.91 m (~165 m²).
- **Sets:** `SL` Salon · `MT` Mutfak · `YM` Yemek · `BL` Balkon · `GR` Giriş · `FS` Flex Studio · `CL` Çalışma · `YT` Yatak · `VN` Vanity
- **Angle system:** `A` wide / 150 cm / 24 mm · `B` medium / 120 cm / 35 mm · `C` detail or overhead / 50 mm
- **Light:** key/fill locked at 4300K, practicals at 2700K, camera WB manual at 4300K, 9:16, 4K/30 fps

```ts
// example usage
import house from './data/ugc-house.json';
import type { UgcHouse } from './data/types';

const data = house as UgcHouse;
const mvpRooms = data.rooms.filter((r) => r.mvpSprint === 'S1'); // SL, MT, FS
```

## Notes

- `floorMark` positions are read from the canvas floor plan and are approximate (±0.3 m). Confirm them against the real house measurements in sprint S0.
- Prices in the business model are still `[FİYAT]` placeholders in the Set Bible and are not included here.
