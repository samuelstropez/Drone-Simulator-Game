# Skylark — Drone Simulator Game

Fly a drone with a third-person chase camera through a stylised London riverside district. Slip through shop doorways, skim past red double-deckers and climb above the Thames for a view of the clock tower and observation wheel.

## London in motion

New shopfronts, brick and glass detailing, street lighting, riverside reflections, traffic and crowd routes build on Living London. Look for the bus stops along the high street and fly across Westminster Bridge. Smooth uses a lower-cost river shader. Higher presets refresh a mirrored view near the Thames.

The city is fictional. Vehicles and crowds follow scripted paths, so they may overlap. Moving vehicles are decorative. The performance tests in [tests](tests/README.md) measure submitted geometry in fixed views. Actual frame rates depend on hardware and settings.

## Living London

Hold **W** and drag with the left mouse button to steer. Aim above the horizon to climb or below it to descend. **Space** levels the camera. Release W to hover. You can still use the arrow keys for a vertical lift or descent.

Press **N** to switch between daylight and night. The night view features a violet London Eye, floodlit Westminster, riverside lamps and animated reflections.

### Life around the city

Choose Free flight and explore. Visit the counters along the high street, follow joggers on the embankment or look for striped canopies selling produce, flowers and books on the wider streets. Football games take place in neighbourhood parks as well as Parliament Square. People walk dogs, take pictures by the water and wait near buses. No activity selection is required.

The city generator places pedestrian routes using block and pavement boundaries. Nearby routes are animated according to elapsed game time. Distant pedestrians use simpler models, and the game limits the number drawn at once. Routes are scripted, so people may occasionally overlap. Cars and taxis on the bridges and outer roads are scenery without collision physics.

## Exploring Westminster

Select a landmark on the menu or use the number keys during free flight. Fly alongside the Palace of Westminster and Big Ben, cross Parliament Square to the abbey, or fly between the twin towers of Tower Bridge. Ferries travel the Thames. Landmark exteriors and the street layout are artistic approximations.

The chase camera moves closer when a wall is behind the drone. Scroll to change its distance. The drone briefly disappears from view in very tight spaces.

### Graphics

Start with Native. Ultra uses 1.5× viewport resolution up to 4K, sharper oblique textures and a 4096-pixel shadow map where supported. The 4K target fits the window aspect ratio within 3840 × 2160. The browser requests a high-performance graphics adapter. Check the FPS readout while flying to choose a setting for your hardware.

### Project files

- `index.html` contains the game menu and heads-up display.
- `style.css` styles the interface.
- `game.js` runs controls, physics, camera, map, course and graphics settings.
- `visibility.js` groups static objects by location for rendering.
- `js/` groups the renderer effects, city, drone and animated characters by subsystem.

## Flight area

The 4.6 km × 4.6 km flight area uses one world unit per metre. Its London-inspired layout is fictional. Explore 50 shops along the starting street, watch 56 animated pedestrians and follow the river to the observation wheel. The wider skyline uses buildings with solid exteriors.

For a skyline view, start **Free flight** and press **F**. Drag to turn, hold **Shift + W** to cover longer distances and press **R** to return to street level. Select **Smooth** if rendering slows down. The 4K option sets a resolution target and does not guarantee a frame rate.

## How to play

Open `index.html` in a desktop browser, or right-click it in VS Code and select **Open with Live Server** if you have the extension installed. The local Three.js r160 distribution includes its MIT licence in `vendor/`. No downloads are needed to fly.

Choose a mode from the start screen.

- **Start run** launches the timed Thames Run. Fly through 10 gold rings in order and try to beat your best time. The gold marker on the minimap shows the next target. Check the top-left panel to see how far to climb or descend.
- **Free flight** lets you explore at your own pace without a timer or checkpoints.

## Controls

| Input | Action |
| --- | --- |
| W / S | Fly along the viewing direction / reverse |
| Space | Level the view |
| N | Toggle night lighting |
| A / D | Slide left / right without turning |
| ↑ / ↓ | Climb / descend |
| ← / → | Turn left / right |
| Hold the left mouse button and drag | Turn and look up or down |
| Hold Shift while moving | Boost speed |
| Release movement keys | Slow to a hover |
| Mouse wheel | Zoom the chase camera |
| 1 / 2 / 3 | Visit Westminster, Tower Bridge or the abbey during free flight |
| 4 | London Eye at night |
| F | Jump to the aerial viewpoint in free flight |
| R | Return to the last checkpoint, or the starting position in free flight |
| Esc | Pause or resume |

**First flight tip** — Fly straight through the first ring, then turn right towards the shop entrance. Stay at about 2 metres and use A or D to line up with the doorway before flying through.

