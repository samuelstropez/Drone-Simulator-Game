# Browser checks

Run these commands from the project root with Python installed.

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/smoke.py
python tests/benchmark.py
```

The smoke test exercises mouse steering, levelling, pause and resume, landmark jumps, crowd capacity at 225 positions and all ten checkpoints. The course test drives the simulation with W and automatic aiming.

The benchmark samples eight fixed views at 960 × 540. It reports Three.js geometry submissions and calls on the main pass after warm-up. It does not measure frame rate, GPU time or the cost of refreshing reflection or shadow maps. Supply CAPTURE_DIR for screenshots, CHROME_BIN for an existing Chromium binary, or THREE_JS for a local copy of the pinned library.
