# Changelog

## Unreleased

### Beta QA
- Device test (`#test`, Yardım → Cihaz testi): 14 capability checks with plain-language results and a shareable report. Real-device checklist in `docs/QA-BETA.md`.
- iOS/Android fixes: landscape gyroscope on iOS < 16.4, `100dvh` fallback, recording format the browser can play (MP4 on Safari), clear messages when recording is unsupported, audio resumed on iOS.

### Beta feedback
- In-app feedback (Yardım → Geri bildirim, ☰, `#feedback`): type, message, optional device report, camera snapshot and e-mail with consent; insert-only Supabase table with RLS and a spam brake; offline fallback when not configured. Setup: `docs/FEEDBACK.md`.

## 1.0.0-beta.1 — Erken erişim (Beta)

First public early-access release of **UGC Blocking Studio** by **Teknodoz**.

### Planning
- UGC House preset generated from the Set Bible (`data/ugc-house.json`): rooms and wall openings, 49 props, practicals, A/B/C camera marks; all 9 sets / 27 cameras on demand.
- 2D plan + low-poly 3D greybox in sync; cameras follow the timeline in both.
- Timeline with split / trim / merge, keyframes (position, target, lens, roll), shot list, storyboard, PNG / MP4 export.

### Cinematography
- 48 techniques from Vineyard, *Sinemada Çekim Teknikleri* (cited by page), 27 one-click shot recipes; 5 UGC sequence templates.
- Camera roll (Dutch angles).

### Media and live
- Media layers: video, image, webcam, phone camera via QR; video over video, masks, green screen, AI background removal (MediaPipe), composite WebM recording.
- Phone motion drives a scene camera: gyroscope (rotation) or WebXR AR (6DoF); motion logs saved with the scene and baked into shots.
- `.cmrtdz` package (scene + motion logs).

### Editor
- Blender-style menus, panels and shortcuts, F3 search, Shift+A, F1 sheet, tutorial.
- Mobile layout with bottom navigation.

### Known limits (beta)
- Media files are session-only; motion logs and scenes persist.
- Phone link uses the public PeerJS signaling server and no TURN relay: same network recommended.
- AR 6DoF needs Android + Chrome with ARCore.
