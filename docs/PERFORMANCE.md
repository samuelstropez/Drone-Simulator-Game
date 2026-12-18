# Performance measurements

## What was measured

Chromium 156 on Linux used ANGLE and SwiftShader software WebGL with a two-CPU quota. There was no physical NVIDIA GPU. The base is London Detail at `561308c` and the integrated game is `dd00f69`. Both used Three.js 0.160.0. Browser tests ran from loopback. The CDN reference for the older revision was fulfilled with the same pinned local distribution.

## Fixed-view submissions

Eight 960 × 540 night views at simulation time 15 seconds, sampled on the second draw. The older build used Native. The new build used High. Both used 2048-pixel shadows and standard river reflections. The native chase camera, detail settings and live population differ between the two revisions.

| View | Base triangles | Current triangles | Base calls | Current calls |
| --- | ---: | ---: | ---: | ---: |
| Street | 699,018 | 502,646 | 73 | 82 |
| Westminster | 547,256 | 429,308 | 74 | 75 |
| Tower Bridge | 157,578 | 148,494 | 39 | 40 |
| Abbey | 248,192 | 208,432 | 57 | 54 |
| London Eye | 153,258 | 187,882 | 36 | 41 |
| Aerial | 613,414 | 414,414 | 76 | 82 |
| Shop | 495,636 | 249,218 | 66 | 74 |
| Outskirts | 95,442 | 88,952 | 31 | 26 |
| **Total** | 3,009,794 | 2,229,346 | 452 | 474 |

The summed main-pass triangle count fell **25.9%**, while draw calls rose from 452 to 474. The Eye view submits more geometry with the new plaza and visitors. Small-object culling helps most at distance and inside shops. The counts exclude mirror and shadow work and cannot establish an FPS increase.

## Synchronised frame comparison

The test driver held the Tower Bridge night view at 640 × 360, discarded two warm-up draws and synchronised six more with a one-pixel WebGL readback. Revision runs were sequential. Times include submission, software rendering and readback. This short sample is sensitive to caching and CPU load.

| Build | Individual frame costs (ms) | Mean (ms) |
| --- | --- | ---: |
| Starting build | 749.2, 682.1, 552.6, 548.8, 516.5, 928.8 | 663.0 |
| Flight deck | 1191.8, 535.3, 560.1, 528.4, 808.8, 1082.5 | 784.5 |

Mean time increased by 18.3% in these six samples. This is a regression in the measured software-rendering workload. The small sample and high variability warrant a longer test on a physical GPU.

Run `python tests/frame_cost.py` in the checkout under test. For an older build, invoke the current script by absolute path from the old working directory and set `THREE_JS` to the current pinned distribution. Avoid simultaneous benchmarks.

## Live benchmark

The integration build's actual requestAnimationFrame test reported **416 × 234  ·  Low  ·  2.7 FPS average  ·  649.9 ms at the 95th percentile  ·  41 samples**. The test used a 640 × 360 CSS viewport, 65% internal resolution, a 60 FPS cap, Low graphics and the software renderer. The earlier development run produced 3.0 FPS on that route. These measurements describe the cloud test machine. **RTX 4050 performance is unmeasured.**

### Measure on an RTX 4050

1. Use a hardware-accelerated desktop browser with the discrete GPU active. Plug the laptop in, close other heavy tabs and note the display refresh rate.
2. Start at 1920 × 1080, High, with the frame limit set to Display. Check the actual dimensions reported, especially on a high-DPI display.
3. Under **Settings → Graphics**, select **Run benchmark**. Keep the tab focused and leave the window size unchanged. Allow two seconds of warm-up and 15 seconds of measurement. The previous flight is restored afterwards.
4. Repeat three times and record mean FPS and the 95th-percentile frame time. For a 60 FPS target look for frame times near 16.7 ms or less. At 120 FPS the corresponding budget is 8.3 ms. A browser can be limited by the monitor.
5. Change one setting per comparison. Start with resolution, then shadows and reflections. Check High Street traffic at street level as well as the river flyover. The Cinematic preset can use substantial video memory.

## Rendering decisions

WebGL remains the shipping path. The build depends on Three r160 material patches, custom GLSL, an oblique river mirror and static instance packing. A WebGPU port would require a new shader path and compatibility testing. No comparative WebGPU measurement has been made.

Static batches group objects by position and size. A 32 m grid narrows collision tests. Animated agents use nearby pools. The mirror refreshes selectively near water. The shadow map follows the aircraft and sun in steps. Optional bloom, angular blur and colour grading share one full-screen pass. The 4K option fits 3840 × 2160 while retaining aspect ratio. See the [roadmap](ROADMAP.md) for GPU profiling and future scaling work.
