# Browser checks

The runner serves the game from an ephemeral loopback port. For managed Chromium on Linux use `CHROME_BIN=/usr/bin/chromium SOFTWARE_GL=1 python tests/smoke.py`. Run `node tests/visibility.cjs` for the distance and shop atlas regression.

Run these commands from the project root with Python installed.

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/smoke.py
python tests/benchmark.py
```

The smoke test exercises mouse steering, levelling, pause and resume, landmark jumps, crowd capacity at 225 positions and all ten checkpoints. The course test drives the simulation with W and automatic aiming.

The benchmark samples eight fixed views at 960 × 540. It reports Three.js geometry submissions and calls on the main pass after warm-up. It does not measure frame rate, GPU time or the cost of refreshing reflection or shadow maps. Supply CAPTURE_DIR for screenshots, CHROME_BIN for an existing Chromium binary, or THREE_JS for a local copy of the pinned library.

## Eight-view comparison

Chromium with software WebGL at 960 × 540. The results count triangles submitted in the sampled main pass and exclude extra reflection capture work.

| View | Living London | London in motion |
| --- | ---: | ---: |
| Street | 1,009,058 | 699,018 |
| Palace | 715,188 | 547,256 |
| Bridge | 498,958 | 157,578 |
| Abbey | 687,616 | 248,192 |
| Eye | 519,670 | 153,258 |
| Aerial | 790,408 | 613,414 |
| Shop | 920,224 | 495,636 |
| Outskirts | 479,282 | 95,442 |
