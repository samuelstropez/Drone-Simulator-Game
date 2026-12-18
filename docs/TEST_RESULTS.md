# SKYLARK validation

Tested the integration build at `dd00f69` with Chromium 156.0.8078.79, Playwright 1.62.0, Node 24.22.3 and SwiftShader on Linux. Browser runs used `CHROME_BIN=/usr/bin/chromium SOFTWARE_GL=1`. See [test commands](../tests/README.md) for reproduction.

## Results

`npm test` passed all five Node scripts and six browser scripts. The additional `npm run test:runtime` also passed.

| Area | Observed result |
| --- | --- |
| Visibility | Verified per-instance texture rectangles remain aligned after camera reversals and render distance changes. |
| City | 2,129 generated lots outside seven reserved sites, 15 unobstructed camera jumps and finite generated geometry. |
| Flight | Aiming, levelling, strafe, wall slide, wind recovery, first-person gimbal, chase contraction, pause and boundary checks passed. |
| Weather | Nine profiles, 1,440 clock updates, storm flash and rain capacity checks passed. |
| High Street vehicles | Four 240-second simulations sampled at 10 Hz. 89 bus stops at four poles and 398 crossing passages. Peak speed 8.8 m/s. No spacing, acceleration or red-light assertion failed. |
| Sound | Audio graph started on demand, produced non-zero samples, muted, suspended and resumed without creating a second graph. |
| Retail | 50 accessible centre aisles, 400 solid fixture and shell samples, two course crossings and two actual café floor pixel checks passed. |
| Pedestrians | Eight crossing itineraries sampled at 801 instants each. The test measured 134 people in dry conditions, 99 in heavy rain including 51 umbrellas, 29 at night and zero with crowds disabled. Counts describe the fixture only. |
| Capacity | 225 sampled locations without overflowing an instance pool. |
| Courses | Automated steering passed Thames Run 10/10, Market Express 8/8, Tower Sprint 7/7 and Low Tide 6/6. Standard gate size. Best times remained after page reload. |
| Interface | All five named presets and a custom resolution, current-view launch, the FPS readout, map projection round trip, waypoint placement and removal, camera and HUD toggles passed. |
| Exploration | Tested all five collectible positions, three photo subjects, a downloaded PNG signature and progress after reload. |
| Live loop | Real animation callbacks moved the aircraft, paused, changed display effects eight times, ran the flyover and restored the prior flight. See [performance](PERFORMANCE.md). |
| Distribution | The standalone game ZIP passed archive integrity checks. A server running the extracted game returned the expected HTML, scripts, fonts, icon and CSS. |

## Visual review

[Thirteen captures](gallery/README.md) show game views during integration, including the opening screen, map, Thames Run, daylight, rain, night, street, inside a shop, the river, high altitude and Canary Wharf. These are actual rendered browser frames at scripted poses. Some were captured before the final terrain and control fixes. The café regression was separately reproduced at 512 × 288, fixed and checked using WebGL pixel readback after the turn.

## Validation limits

The scripted runs do not determine whether a course is easy for a human pilot. There was no physical RTX 4050, long-duration memory test, Firefox or Safari run, real driver comparison or human evaluation of the speaker mix. The live benchmark exercises a short route and cannot establish sustained 60 or 120 FPS. The console emits the expected Three.js legacy-script deprecation warning.
