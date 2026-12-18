# Running the SKYLARK checks

Use a recent Node.js release, Python 3 and Playwright. From the repository root run the following commands.

```sh
python -m pip install playwright
python -m playwright install chromium
npm test
npm run test:runtime
npm run benchmark
npm run gallery
```

The game has no npm runtime dependencies. Tests use Node's built-in assertion library and Python Playwright. In an environment with a system Chromium and software WebGL, set `CHROME_BIN=/usr/bin/chromium` and `SOFTWARE_GL=1` for the commands above. On Windows use `$env:CHROME_BIN` only if you need to override Playwright's installation. Tests serve the current directory on an ephemeral loopback port.

## What each check covers

| Command | Coverage |
| --- | --- |
| `npm run test:logic` | Static instance compaction, texture coordinates, distance controls, landmark clearances, collision and flight maths, atmospheric cycle and road simulation |
| `npm run test:browser` | Audio signal, shops, pedestrian itineraries, keys, camera, pause, 225 crowd positions, 31 gates, presets, map, local saves, photo downloads and collectibles |
| `npm run test:runtime` | Live animation loop, takeoff and pause, rendering option changes, timed flyover and return to the paused flight |
| `npm run benchmark` | Main-pass calls and triangles in eight 960 × 540 views. No timing assertions |
| `python tests/frame_cost.py` | Six serialised frames after two warm-ups. Pixel readback forces completion and affects timing |
| `npm run gallery` | Thirteen actual game views, including map and menu, at 1280 × 720 |

All browser checks except the runtime check stop automatic animation and control time explicitly. The race tests use real simulation steps with automatic steering. For manual play, also check pointer lock, drag fallback, sound mix, camera shake and readability. A scripted run alone cannot validate those qualities.

Set `CAPTURE_DIR` to redirect images. For selected gallery views set `VIEWS=menu,street,bridge`. Older CDN-based revisions can use `THREE_JS` with an absolute path to `vendor/three.min.js`. See [performance results](../docs/PERFORMANCE.md) and [test results](../docs/TEST_RESULTS.md).
