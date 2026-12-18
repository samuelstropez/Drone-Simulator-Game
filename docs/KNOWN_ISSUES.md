# Scope and known issues

## World and motion

- The 4.6 × 4.6 km district uses a metre grid with a simplified straight river and reduced distances between sites. It is unsuitable for real flight planning. Landmark exteriors are original procedural interpretations.
- Buildings outside the retail terraces are mostly closed shells. The Eye wheel is stationary. The city lacks a connected rail system, fully navigable junctions and many sites in the long-term brief.
- High Street has car following, crossing phases and bus stops. Outer avenues use repeatable loops. Vehicles and people are not drone collision surfaces. They can intersect one another or the player.
- People use procedural body parts, schedule weights, local separation and short activity routines. They can disappear at simulation boundaries or overlap when paths are crowded. They have no persistent household simulation or independent citywide journey planning.
- Flight uses assisted velocity control, even in Simulation. A padded body and axis-aligned volumes approximate impact geometry. Some trim, foliage and open spaces in ornate structures do not match the collision volumes. The flight floor is 0.38 m above street datum, including over the lower river surface. The ceiling is 700 m.

## Rendering and performance

- This is stylised real-time geometry. Wet roads use shader highlights, while the river uses an approximate sky or a periodically refreshed mirror. Fine details can appear late, and off-camera buildings may be absent in reflections.
- The sun and shadow map update in steps. Quick movements can expose changes in texture detail, shadows or population. First use of a material or preset may pause for compilation.
- The frame cap is an upper bound. Monitor refresh, browser scheduling, GPU drivers, thermals and scene complexity affect results. No physical RTX 4050, sustained 4K test, extended memory soak or multi-browser certification was available.
- With very slow frames the game limits simulated time per update to 250 ms to protect flight controls. Course times are simulation seconds. The graphics benchmark measures actual frame intervals separately.

## Controls and persistence

- Desktop keyboard and mouse are required. Pointer lock, downloads, Web Audio and local storage depend on browser permissions. Drag to aim if capture is unavailable. Try localhost if direct file opening is restricted.
- Progress is scoped to each browser origin. Moving between file, localhost, a preview URL or a different port can show a different save. Private sessions may discard progress. A blocked save does not stop gameplay.
- Photo credit uses framing, distance and a sampled collision ray. It does not evaluate image quality. Photos download locally. Changing location from the map starts a new free flight and abandons any active course.
- Placements and crowd counts can change with weather, lighting, simulation time and culling. Rain, fog and lightning switch profiles immediately when selected.
