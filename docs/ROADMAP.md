# SKYLARK development roadmap

The development build runs offline on a metre grid. It covers a fictional 4.6 km square. The full target remains in [GAME_SPECIFICATION.md](../GAME_SPECIFICATION.md).

## Next development priorities

1. **Profile real hardware.** Run the in-game flyover at 1080p on the RTX 4050, then at the same settings with only render scale changed. Record power mode, driver, screen refresh, mean FPS and 95th-percentile frame time. Profile the Eye, interiors, rain and moving shadow costs before tuning automatic resolution.
2. **Establish verified geography.** Pilot one Westminster tile with traceable building and water outlines, elevation, pavement widths and road centre lines. Record licence, attribution, extraction date and coordinate transform. Retain this fictional course while real streets are developed. Test routes, bridge clearances and map registration before switching a district.
3. **Connect the transport network.** Extend the two High Street crossing controllers into a lane graph. Add turns, junction reservations, more bus routes, cycling conflict zones and moving-object proximity responses. Build Waterloo, King’s Cross and rail services once corridors are defined.
4. **Improve street life and interiors.** Add persistent destinations, route recovery and crowd avoidance around furniture. Investigate licensed articulated people and gait data. Stream larger interiors, starting with stations and hotels. Add automatic doors and consistent collision volumes.
5. **Extend London.** Prioritise Hyde Park and the western streets, including Oxford Street, Regent Street, Piccadilly Circus, Leicester Square and Royal Albert Hall. Add more accurate London Bridge and riverside connections. Enlarge the playable area via streamed tiles with local origin management.
6. **Improve rendering and simulation.** Test façade normals, ambient occlusion, bridge shadows, rain puddle reflections, animated wheel cabins, wildlife, weather transitions, reflection visibility and near-field audio. Compare a WebGPU prototype against the fixed WebGL views before changing the default renderer.
7. **Extend flight objectives.** Add rooftop touchdowns, a timed courier route with actual pickup and handoff, a photo album, accessibility remapping, and portable saved progress. Preserve unrestricted free flight.
8. **Expand release testing.** Add long-running memory and thermal measurements, a GPU-backed Chromium run, Firefox and Safari validation, and a manual Windows pointer-lock and audio check.

For each stage, branch from the latest compatible GitHub commit, preserve earlier work, run the checks in [tests](../tests/README.md), and update the development and measurement records. Leave merges to the repository owner.
