# `.cmrtdz` — camera motion package

UGC Blocking Studio's exchange format for a scene and the real camera moves recorded for it with a phone.

| | |
|---|---|
| Extension | `.cmrtdz` |
| MIME | `application/x-cmrtdz` |
| Encoding | gzip (RFC 1952) of UTF-8 JSON. Readers also accept plain JSON (hand-edited files). |
| Limits | ≤ 50 MB compressed, ≤ 200 MB inflated (readers stop at that point), ≤ 18 000 samples per log |
| Code | `src/lib/cmrtdz.ts` (read/write), `src/motion/log.ts` (validation, baking) |

## Document

```json
{
  "format": "cmrtdz",
  "version": 1,
  "app": "UGC Blocking Studio",
  "exportedAt": "2026-12-02T10:00:00.000Z",
  "scene": { "...": "SceneDoc (optional): rooms, props, cameras, lights, shots, motionLogs" },
  "motionLogs": [
    {
      "id": "mlog-…",
      "name": "MT-B · iPhone #1",
      "cameraId": "cam-…",
      "source": "earth",
      "device": "iPhone",
      "recordedAt": "2026-12-02T09:58:12.000Z",
      "focalMm": 35,
      "samples": [
        { "t": 0, "q": [0.70, 0, 0, 0.71], "position": [9.53, 1.2, 4.45], "target": [9.53, 1.2, 2.1], "rollDeg": 0 },
        { "t": 0.033, "q": [0.70, 0.01, 0.01, 0.71], "p": [0.00, 0.00, -0.01], "position": [9.53, 1.2, 4.44], "target": [9.6, 1.2, 2.1], "rollDeg": 0.4 }
      ]
    }
  ]
}
```

- `source`: `earth` = phone gyroscope (DeviceOrientation; `q` in the earth frame X east, Y north, Z up; rotation only). `xr` = WebXR `local` space (ARCore; `q` and `p` in metres, y up, −z ahead).
- Each sample keeps the **raw device pose** (`q`, `p`) and the **camera pose it produced** (`position`, `target`, `rollDeg`, scene metres), so a log can be replayed as-is or re-mapped later.
- `t` is seconds from the first sample.
- With `scene`, importing replaces the open scene (after a prompt) and merges `motionLogs`. Without it, logs are merged into the open scene; a log whose camera is missing binds to the selected (or first) camera.
- Unknown higher `version`s are rejected; unknown extra keys are ignored.
