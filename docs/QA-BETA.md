# v1.0 Beta — real-device QA

Run on **one iPhone (Safari)** and **one Android phone (Chrome, ARCore-capable if possible)**, plus a laptop/desktop for the studio. Same Wi-Fi for phone and computer.

Live demo: `https://izmgamestudios.github.io/ugc-blocking-studio/` (hard-refresh first).

## 0 · Device test (2 min per phone)

1. On the phone open **`…/ugc-blocking-studio/#test`**.
2. Wait ~10 s for the quick checks, then tap **📷 Kamera ve sensör testi** and allow camera + motion.
3. Tap **Geri bildirimle gönder** (or **Raporu kopyala** and paste it to the team).

Expected: no ✕ on HTTPS, 3D görünüm, Telefon eşleştirme, Kamera, Jiroskop. Warnings are fine for AR (iPhone), MP4 export, NAT (only means "same Wi-Fi needed").

## Manual flows

| # | Flow | Steps | Expected | iPhone | Android |
|---|---|---|---|---|---|
| 1 | Mobile layout | Open the demo on the phone; switch every bottom tab; open ☰ and the **+** sheet | One pane at a time, nothing cut off or overlapping the home bar / notch, no sideways scroll | ☐ | ☐ |
| 2 | Phone camera via QR | Studio (laptop): Ekle → Telefon kamerası; scan the QR; pick **MT-B**; **Görüntüyü yayınla** | Phone video appears in the studio's camera view when MT-B is on screen, < 1 s delay | ☐ | ☐ |
| 3 | Gyroscope tracking | On the phone: **🧭 Jiroskop**; slowly pan left/right, tilt, roll | MT-B pans/tilts/rolls the same way in the studio's 2D plan, 3D view and camera view; ⟲ Sıfırla re-centres | ☐ | ☐ |
| 4 | Motion log → shot | Phone: **● Kaydet**, move for ~5 s, **■ Kaydı bitir**; studio: Medya → Hareket logları → **Shot’a dönüştür**; play the timeline | New log with ~150 samples; the new shot replays the move | ☐ | ☐ |
| 5 | AR 6DoF (Android/ARCore only) | Phone: **📍 AR 6DoF**; walk 1 m forward, 1 m sideways | Studio camera moves ~1 m the same way (video pauses during AR, by design) | — | ☐ |
| 6 | Live clip recording | With the phone streaming: phone **● Kaydet** for ~5 s | A "… kaydı" clip appears on the studio timeline at the playhead and plays back | ☐ | ☐ |
| 7 | Green screen / AI background | Studio: Medya → add a phone or webcam layer → Green screen, then **Arka planı sil (AI)** | Background disappears; person stays; studio stays smooth (≥ 24 fps) | ☐ | ☐ |
| 8 | Composite recording | Studio: Medya → **● Kompozit kayıt** for ~10 s → stop | File downloads and plays back smoothly with sound; on iPhone Safari it is an MP4 | ☐ | ☐ |
| 9 | .cmrtdz | Studio: Ctrl+Shift+E, then Dosya → Yeni, then Ctrl+Shift+O the file | Scene and motion logs come back | ☐ | ☐ |

## Reporting

For any ☐ that fails: device + OS + browser version, the step, what happened, a screen recording if possible, and the device-test report. Send it from **Yardım → Geri bildirim** in the app.

## Known beta limits (not bugs)

- Media files (videos, webcam clips) are session-only; scenes and motion logs persist.
- Different networks (e.g. phone on 4G, laptop on Wi-Fi) may not connect: no TURN relay yet.
- iPhone has no WebXR AR: only gyroscope (rotation) tracking.
