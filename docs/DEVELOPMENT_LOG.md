# Development log

## Starting point

The original feature stack was linear. Living London (#1) added activity routes, Flight Performance (#2) added spatial compaction and browser checks, and London Detail (#3, `561308c`) added façades, river reflections and night lighting. The baseline smoke test passed the ten original checkpoints and sampled 225 crowd positions. The project was developed from that tip.

## Engine and simulation stages

- **[PR #4](https://github.com/samuelstropez/Drone-Simulator-Game/pull/4)** introduced the archived design brief, an offline Three.js distribution, modular world scripts, loopback testing and distance-aware static batching. Repacking instance transforms now also repacks per-instance atlas rectangles.
- **[PR #5](https://github.com/samuelstropez/Drone-Simulator-Game/pull/5)** added seven reserved building sites, eight new destinations, High Street signals and queues, animated pedestrians, ten interior themes, spatial sound, flight assistance, camera controls, lighting and weather. GitHub recorded its merge into the engine branch as `132ed0f`. The integration branch was advanced to include that merge.
- **`feature/skylark-flight-deck`** builds on the merged engine branch. It adds an animated menu, map, HUD, four courses, photo and collectible goals, paint unlocks, local progress, graphics options, a timed benchmark and reproducible captures.

## Defects found during playtesting

1. Signs and window bands could detach from their façades after visibility compaction. The instance channels now remain aligned. The Node test turns the camera and changes range.
2. Three r160 could reuse a stale instanced buffer upload after the shadow pass. The engine reserves a fresh renderer frame ID after that pass. Review this workaround when changing Three versions.
3. The café floor disappeared at some angles even after the instance fix. Temporarily hiding the ground isolated the surface conflict. Dividing the large terrain slabs and giving floors dedicated horizontal geometry fixed the reproduced views. The shop test reads back the rendered floor colour.
4. The HUD counter and a menu checkbox shared an element ID. They now have distinct IDs. The launch button also retains the selected opening camera and weather instead of redirecting to the Eye at night.

## Resume development

Fetch the latest GitHub branches and inspect the actual PR bases before continuing. Start from the most advanced compatible commit containing the flight deck. Keep local edits intact. Read [test results](TEST_RESULTS.md), [performance](PERFORMANCE.md), [known issues](KNOWN_ISSUES.md) and [next priorities](ROADMAP.md). Preserve the original shop route, the free-flight key bindings and offline play. Do not commit to or merge into main without the owner's instruction.
