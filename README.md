# SKYLARK · London Drone Simulator

Fly above Westminster at sunset, weave through a bookshop and skim the Thames under the lights of Tower Bridge. Free flight has no timer. Four optional courses, a photography challenge and five hidden tokens offer reasons to explore.

[![SKYLARK main menu overlooking the South Bank](docs/gallery/menu.jpg)](docs/gallery/README.md)

**[Gameplay gallery](docs/gallery/README.md) · [Test results](docs/TEST_RESULTS.md) · [Performance](docs/PERFORMANCE.md) · [Known issues](docs/KNOWN_ISSUES.md) · [Roadmap](docs/ROADMAP.md)**

This is a playable development build. One unit represents one metre within a 4.6 km square. The city is a compressed, hand-placed interpretation of London. It uses no surveyed map, live traffic feed or real-world navigation data.

## Start flying

Download the [development ZIP](https://github.com/samuelstropez/Drone-Simulator-Game/archive/refs/heads/feature/skylark-flight-deck.zip), extract it completely and open `index.html` in a WebGL-enabled desktop browser. The game bundles Three.js and the fonts. For consistent browser storage and mouse capture, serve it locally.

### VS Code

```sh
git clone --branch feature/skylark-flight-deck https://github.com/samuelstropez/Drone-Simulator-Game.git
cd Drone-Simulator-Game
code .
```

In VS Code, choose **Terminal → New Terminal** and run `npm start` with Python and npm installed. Alternatively, run `py -m http.server 3000 --bind 127.0.0.1` on Windows or `python3 -m http.server 3000 --bind 127.0.0.1` on macOS or Linux. Visit [localhost:3000](http://localhost:3000). There is no compilation step.

For an existing clone with a clean working tree, run the following.

```sh
git fetch origin
git switch feature/skylark-flight-deck
git pull --ff-only origin feature/skylark-flight-deck
```

### First flight

1. Choose **Free flight**. Hold **W** and drag the mouse upwards to climb. Release W to brake and hover. A click without dragging captures the cursor where supported.
2. Press **M** to open the map. Drag to pan, scroll to zoom and click the map to place a waypoint. Press M again to return. Selecting a named location starts a new free flight, including if you were racing.
3. Press **4** for a night view of the Eye. Press **V** for the gimbal view and **P** to save a HUD-free PNG of the scene. Press **N** to switch to midday.
4. From the pause menu select **Settings → World** for manual time, the 24-minute day cycle and nine conditions, from clear sky to thunderstorms.

## Controls

| Input | Action |
| --- | --- |
| W / S | Fly along the viewing direction, including pitch, or reverse |
| A / D | Strafe left or right |
| Mouse drag / click | Aim / capture cursor if enabled |
| ↑ / ↓ | Climb / descend independently of aim |
| ← / → | Rotate |
| Shift / Space | Boost / level aim |
| Mouse wheel | Change chase distance or map zoom |
| V / H | Toggle first-person view / hide or restore the HUD |
| R | Respawn at the start or the previous gate |
| F | Aerial viewpoint in free flight |
| M / Esc | Open or close the map / back, pause or resume |
| N | Switch between night and daylight |
| P | Download a photo in free flight |
| 0 / 1 / 2 / 3 / 4 | High Street, Westminster, Tower Bridge, Westminster Abbey, London Eye at night |
| 5 / 6 / 7 / 8 / 9 | Canary Wharf, St Paul’s, Tower of London, Trafalgar Square, Tate Modern |

The map also offers Millennium Bridge, Battersea Power Station, Buckingham Palace, the Shard and the Gherkin. **Arcade** stabilises quickly and cancels gusts. **Simulation** adds drag, gravity, wind correction, bank and thrust limits with velocity assistance. Mouse sensitivity, vertical inversion, capture, paint and sound levels are adjustable.

## What to try

- **Street life.** Follow pedestrians through crossings and shopping arcades, watch buses queue and stop on High Street, or visit the Eye plaza in rain. Walkers, vehicles and ferries have distinct sound cues.
- **Interiors.** Fly through 50 two-sided shops with ten themes, including records, books, electronics, coffee and fresh food. Stay near the middle of a doorway at about 2 m to avoid furniture.
- **Courses.** Thames Run, Market Express, Tower Sprint and Low Tide contain 31 gates altogether. Difficulty changes the gate radius for new runs. Low Tide resets you to the previous gate above 12 m. The clock keeps running after a reset.
- **Logbook.** Finish a course to unlock Arctic blue. Discover five locations to unlock Orchid. Frame Elizabeth Tower, Tower Bridge and the London Eye from 50–420 m and press P. Look under **Challenges** for the next hidden token hint.
- **Local saves.** Best simulation times by route and difficulty, discoveries, photo credits, collected tokens and preferences persist in this browser and origin when local storage is allowed. Photos go to the browser's download destination. An active flight is not restored after a reload.

## Graphics and hardware

Use a desktop keyboard, mouse and a recent browser with hardware-accelerated WebGL 2 and Web Audio. Chromium was exercised in automated tests. Driver and browser support determine available features.

Start on **High** at 1080p. **Low** reduces resolution, density and draw distance and disables shadow maps and mirrored water. **Medium** enables shadows. **Ultra** increases resolution, texture filtering and reflections. **Cinematic** fits the viewport within 3840 × 2160. Individual changes yield **Custom**. **Settings → Graphics → Run benchmark** samples a 15-second river flyover after warm-up. See [performance](docs/PERFORMANCE.md) before interpreting the results. No RTX frame rate is guaranteed.

## Architecture and development

| Location | Responsibility |
| --- | --- |
| `index.html`, `style.css`, `js/ui/` | Menus, map projection, radar, compass and instruments |
| `game.js`, `js/config.js` | Scene assembly, input, fixed physics substeps, settings and benchmark |
| `js/drone/`, `js/engine/collision.js` | Quadcopter, controller, camera probes and 32 m collision index |
| `js/world/` | Procedural blocks, landmarks, shops, street furniture, Thames and viewpoints |
| `js/ai/` | Pedestrian schedules, crossing controller, traffic and instance pools |
| `js/engine/`, `visibility.js` | Lighting, weather, audio, display and spatial instance compaction |
| `js/challenges.js`, `js/exploration.js` | Gate rules, logbook, photo capture and tokens |
| `tests/` | [Node and Playwright instructions](tests/README.md) |

Classic scripts load in the order declared by the HTML to keep an extracted offline build playable without a bundler. See [development history](docs/DEVELOPMENT_LOG.md) and the [original design brief](GAME_SPECIFICATION.md) for context. The brief contains long-term goals beyond the current implementation.

## Asset credits

The models, textures, shaders, interface artwork and synthesised sounds are generated by repository code. The captures show the running simulation. There are no downloaded game assets, proprietary map tiles or imported recordings.

- Three.js 0.160.0 is bundled under [MIT](vendor/three.LICENSE.txt).
- The bundled Latin fonts are Manrope, Barlow Condensed and IBM Plex Mono from Fontsource, under the SIL Open Font License. Copyright and licence notices accompany each file in [assets/fonts](assets/fonts).
- Those third-party licences apply to their respective assets. This update does not assign a licence to the repository owner's original work.
