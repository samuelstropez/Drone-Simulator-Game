# MASTER PROMPT — SKYLARK: London Drone Simulator

## 1. Project overview

Develop a fully functional, highly immersive, photorealistic, open-world, third-person 3D drone simulation game called **SKYLARK**.

The player controls a realistic drone capable of freely exploring London, flying between skyscrapers, navigating narrow streets, entering buildings, exploring shops and experiencing a living, breathing city.

The ultimate objective is to create a game with the visual sophistication, environmental detail, responsiveness and production quality of a modern AAA game.

The game should appeal to all ages while being sophisticated enough for a 20-year-old gamer to take seriously.

### Existing repository

https://github.com/samuelstropez/Drone-Simulator-Game

Inspect the existing repository, branches, pull requests and codebase before making changes. Identify the most advanced working version and build upon it.

Preserve existing working functionality and progressively improve the game.

### Artistic and technical references

Use the following games as quality and design references.

- **Marvel's Spider-Man 2 PS5** — seamless city traversal, city density, camera movement and minimap.
- **Cyberpunk 2077** — environmental realism, lighting, materials and urban atmosphere.
- **GTA VI** — believable NPC behaviour, traffic, environmental interactions and world simulation.
- **Fortnite Chapter 4** — advanced lighting, reflections, environmental rendering and optimisation.
- **Microsoft Flight Simulator** — geographical accuracy, atmospheric simulation and world scale.

Create an original game with original assets, interfaces and visual identity.

---

## 2. Autonomous development instructions

Act as an experienced AAA game development studio.

Use all available agents and parallel development capabilities productively. Allocate sufficient reasoning, computation and development time to maximise quality.

Organise development responsibilities across the following specialisms.

| Agent | Responsibility |
|---|---|
| Lead developer | Architecture, integration and project management |
| Environment developer | London geography, architecture and buildings |
| Graphics developer | Lighting, materials, shaders and reflections |
| Physics developer | Drone flight, movement and collisions |
| NPC developer | Human behaviour, animation and interactions |
| Traffic developer | Vehicles, road networks and transport |
| Performance developer | GPU and CPU optimisation |
| QA developer | Automated testing, debugging and validation |
| UI developer | Menus, minimap and interface design |

Combine responsibilities where necessary to accommodate available agents.

Work autonomously for at least 20 minutes where the execution environment permits, and continue longer when meaningful improvements remain achievable.

- Do not stop after producing a basic prototype.
- Do not stop at pseudocode or implementation plans.
- Implement functioning features.
- Review your own work critically.
- Test, identify weaknesses, refine and retest.
- Use available resources efficiently.
- Avoid unnecessary requests for confirmation.
- Save development progress regularly through Git commits.
- Continue independent development when another component is blocked.

Prioritise meaningful improvements over artificial token consumption or unnecessary code.

---

## 3. Graphics and performance requirements

### Target hardware

Optimise specifically for my computer's **NVIDIA GeForce RTX 4050 GPU**.

### Performance targets

| Setting | Target |
|---|---|
| Maximum resolution | 3840 × 2160 |
| Maximum frame rate | 120 FPS or higher |
| Minimum desirable performance | Stable 60 FPS |
| Camera movement | Smooth and responsive |
| Rendering | Hardware accelerated |
| Loading | Minimal interruptions |
| World traversal | Seamless |

Treat 4K at 120 FPS as an aspirational performance target. Provide scalable graphics settings and benchmark actual performance honestly.

### Graphics features

Implement as many of the following as technically practical.

- Physically based rendering (PBR)
- High-resolution textures
- Normal mapping
- Roughness and metallic maps
- Dynamic lighting
- Global illumination or efficient approximations
- Ambient occlusion
- Realistic reflections
- Soft dynamic shadows
- Volumetric lighting
- Atmospheric scattering
- HDR lighting
- Bloom
- Anti-aliasing
- Anisotropic filtering
- Screen-space reflections
- Subtle motion blur
- Cinematic colour grading
- Realistic glass transparency
- Wet surface reflections
- Physically believable water rendering
- Contact shadows
- Realistic material weathering
- High-quality sky rendering

Avoid excessive bloom, oversaturation, plastic-looking surfaces and repetitive textures.

Every material should respond believably to light.

---

## 4. London world generation

Create a geographically accurate, realistically scaled representation of London.

The long-term objective is a **1:1 recreation of London**, using real-world measurements and locations.

Use one game-world unit per metre.

Where possible, integrate appropriately licensed geographical data from sources such as OpenStreetMap and publicly available building datasets.

Accurately represent:

- Building footprints
- Building heights
- Street widths
- Road layouts
- Pavements
- River geometry
- Bridges
- Parks
- Terrain elevation
- Railway infrastructure
- District boundaries
- Building orientation
- Distances between landmarks

Use procedural generation to supplement missing geographical information. Clearly distinguish verified geography from approximated content.

### Required landmarks

Include detailed, recognisable representations of:

- Elizabeth Tower and Big Ben
- Palace of Westminster
- Westminster Abbey
- Westminster Bridge
- Parliament Square
- London Eye
- Tower Bridge
- Tower of London
- The Shard
- The Gherkin
- St Paul's Cathedral
- Buckingham Palace
- Trafalgar Square
- Nelson's Column
- Piccadilly Circus
- Leicester Square
- Oxford Street
- Regent Street
- Canary Wharf
- London Bridge
- Millennium Bridge
- Tate Modern
- Royal Albert Hall
- Hyde Park
- The River Thames
- Waterloo Station
- King's Cross Station
- Battersea Power Station

Prioritise central London and progressively expand the playable world.

Pay particular attention to the Westminster area. Ensure that surrounding buildings, government offices, historical architecture, gardens and roads are populated appropriately.

Avoid large empty areas between landmarks.

---

## 5. Architectural realism

Create a diverse mixture of architectural styles.

- Victorian terraces
- Georgian townhouses
- Gothic architecture
- Edwardian commercial buildings
- Modern glass skyscrapers
- Brutalist buildings
- Luxury apartments
- Traditional British shops
- Historical churches
- Residential neighbourhoods
- Modern office developments

Buildings should contain detailed features such as:

- Individual windows
- Window frames
- Curtains and blinds
- Reflections
- Brickwork
- Mortar
- Stonework
- Decorative façades
- Balconies
- Chimneys
- Rooftop equipment
- Air-conditioning systems
- Drainpipes
- Gutters
- Fire escapes
- Entrance doors
- Weathering
- Dirt and ageing
- Rooftop gardens
- Satellite dishes
- Ventilation systems

Avoid generic rectangular buildings with identical coloured windows.

Implement procedural variation so that different streets and neighbourhoods have distinct visual identities.

---

## 6. Enterable buildings and interiors

The player should be able to fly into shops, stores and public interiors throughout the city.

The eventual objective is for every accessible building to have an explorable interior.

Start with detailed interiors for:

- Supermarkets
- Coffee shops
- Restaurants
- Bookshops
- Clothing stores
- Electronics stores
- Shopping centres
- Libraries
- Hotels
- Office buildings
- Museums
- Train stations
- Residential buildings with fictional interiors

Include appropriate objects and furniture.

- Shelves
- Products
- Shopping baskets
- Trolleys
- Cash registers
- Tables and chairs
- Displays
- Lighting fixtures
- Computers
- Decorations
- Escalators
- Staircases
- Automatic doors
- Lifts

Implement seamless transitions between indoor and outdoor environments without loading screens wherever possible.

Use interior streaming and procedural generation to maintain performance.

Ensure that walls, furniture, doors and windows have appropriate collision detection.

---

## 7. Drone design

Create a highly detailed, realistic modern quadcopter with an original industrial design.

Include:

- Four independently rotating propellers
- Realistic propeller blur
- Carbon-fibre materials
- Detailed motors
- Battery compartment
- Camera gimbal
- Landing gear
- Navigation lights
- LED indicators
- Screws and mechanical components
- Realistic reflections
- Subtle vibration
- Dynamic banking
- Tilting during acceleration
- Stabilisation during hovering

The drone should have realistic physical dimensions relative to humans, vehicles and buildings.

---

## 8. Flight mechanics and controls

The game should use a **third-person chase camera** by default.

The camera should follow the drone smoothly while maintaining a clear view of its surroundings.

### Required controls

| Input | Action |
|---|---|
| W | Fly towards the direction the player is looking |
| S | Reverse |
| A | Strafe left |
| D | Strafe right |
| Mouse movement | Control flight direction and camera orientation |
| Shift | Boost |
| Space | Level the drone |
| Up arrow | Ascend vertically |
| Down arrow | Descend vertically |
| Left/right arrows | Rotate |
| Mouse wheel | Adjust camera distance |
| R | Respawn |
| F | Aerial viewpoint |
| N | Toggle day/night |
| V | Toggle first-person and third-person views |
| M | Open full map |
| Escape | Pause |

### Important flight requirement

The drone must move in the direction the player is looking.

For example:

- Looking upwards and pressing W causes the drone to climb.
- Looking downwards and pressing W causes the drone to descend.
- Looking diagonally causes diagonal movement.
- Releasing movement controls causes the drone to stabilise and hover.

Vertical arrow keys should be optional.

Implement mouse capture for smooth continuous camera control, adjustable sensitivity and an option to invert vertical movement.

### Physics

Include:

- Acceleration and deceleration
- Momentum
- Air resistance
- Gravity compensation
- Hover stabilisation
- Wind resistance
- Banking
- Inertia
- Collision detection
- Controlled braking
- Realistic turning
- Smooth camera interpolation

Provide both an accessible arcade flight mode and an optional realistic simulation mode.

Avoid frustrating controls and excessive camera shake.

---

## 9. Living city and NPC intelligence

This is one of the most important requirements.

Create a city that feels genuinely alive, even when the player is not interacting with it.

NPCs should exist naturally throughout the entire playable world.

**Do not create separate activity sections, demonstration rooms or dedicated activity-selection buttons.**

Activities must occur organically throughout London as the player explores.

### NPC appearance

Create realistic human characters with:

- Anatomically correct proportions
- Natural walking animations
- Realistic clothing
- Different hairstyles
- Diverse appearances
- Facial features
- Appropriate clothing for weather conditions
- Different heights and body types
- Natural posture
- Smooth joint movement
- Foot placement
- Clothing and accessory variation

Where possible, use appropriately licensed, realistic rigged human models and motion-capture animations.

### NPC activities

NPCs should perform believable everyday activities, including:

- Walking to work
- Shopping
- Entering and leaving shops
- Carrying shopping bags
- Purchasing products
- Talking to friends
- Walking dogs
- Jogging
- Cycling
- Playing football
- Playing basketball
- Taking photographs
- Drinking coffee
- Eating at restaurants
- Sitting on benches
- Reading books
- Using mobile phones
- Waiting for buses
- Crossing roads
- Visiting tourist attractions
- Working in shops
- Delivering parcels
- Performing street music
- Cleaning streets
- Walking in groups

### Behavioural intelligence

Implement:

- Finite state machines
- Navigation meshes or efficient pathfinding
- Daily schedules
- Destination selection
- Pedestrian avoidance
- Group behaviour
- Traffic light awareness
- Object interaction
- Dynamic reactions to nearby drones
- Context-sensitive animations
- Randomised but believable decision-making

NPCs should avoid walking through buildings, vehicles, furniture and each other.

Their population density should vary according to location, time of day and weather.

Tourist attractions should feel busy, while residential streets should feel quieter.

---

## 10. Traffic and public transport

Implement a functioning British traffic system with vehicles driving on the left.

Include:

- Red London double-decker buses
- Black London taxis
- Private cars
- Delivery vans
- Electric vehicles
- Motorcycles
- Bicycles
- Coaches
- Emergency vehicles
- River ferries
- Passenger trains
- Underground station entrances

Vehicles should:

- Follow road networks.
- Accelerate and brake smoothly.
- Obey traffic lights.
- Stop at pedestrian crossings.
- Maintain realistic following distances.
- Navigate junctions.
- Use indicators.
- Stop at bus stops.
- Display working headlights and brake lights.
- Avoid collisions.
- Respond to congestion.

Include realistic parked vehicles, road markings, speed limits and British road signage.

Implement varying traffic density and rush-hour behaviour.

---

## 11. Environmental detail

Populate London with realistic street furniture and environmental objects.

- British red telephone boxes
- Postboxes
- Bus shelters
- Streetlamps
- Traffic lights
- Zebra crossings
- Pedestrian signals
- Benches
- Bins
- Bollards
- Roadworks
- Construction cranes
- Advertising boards
- Shop signs
- Outdoor restaurant seating
- Bicycle racks
- Trees
- Flower beds
- Grass
- Leaves
- Puddles
- Manhole covers
- Kerbs
- Pavement cracks
- Street markets
- Public monuments

Include environmental wildlife such as pigeons, seagulls and ducks, with natural movement and reactions.

Ensure the world looks believable both at street level and from hundreds of metres above the ground.

---

## 12. Dynamic weather and time

Implement a fully dynamic day-and-night cycle.

Include:

- Sunrise
- Morning
- Midday
- Golden hour
- Sunset
- Blue hour
- Night
- Midnight

Implement realistic weather conditions.

- Clear skies
- Partly cloudy
- Overcast
- Light rain
- Heavy rain
- Fog
- Mist
- Wind
- Thunderstorms

Weather should affect the environment.

- Roads become wet and reflective.
- Puddles form.
- NPCs use umbrellas.
- Vehicle headlights activate.
- Visibility decreases.
- Trees respond to wind.
- Water reacts to rainfall.
- Drone flight responds to wind conditions.

Allow players to change the time and weather manually through a settings menu.

---

## 13. Nighttime London and water rendering

Recreate the atmosphere of London at night, particularly around the Thames.

Include:

- Purple illumination around the London Eye
- Golden illumination on the Palace of Westminster
- Illuminated clock faces
- Decorative Tower Bridge lighting
- Warm interior lighting
- Streetlamp pools of light
- Neon signage
- Reflections from passing vehicles
- Randomised occupied building windows
- Atmospheric light scattering

The Thames should feature:

- Animated waves
- Physically believable ripples
- Dynamic reflections
- Fresnel effects
- Boat wakes
- Water movement
- Reflected building lights
- Bridge shadows
- Rain interaction
- Changing colour according to lighting

Use the previously supplied London nighttime photographs and aerial reference images where available.

---

## 14. User interface

Create a professional, modern, cinematic interface suitable for a commercial game.

Use an original visual identity with minimal screen obstruction.

### Main menu

Include:

- SKYLARK logo
- Animated background
- Free flight
- Challenges
- Settings
- Graphics options
- Controls
- Audio settings
- Credits

### In-game HUD

Include:

- Circular minimap in the bottom-right corner
- Dynamic player direction indicator
- Speedometer
- Altitude indicator
- Compass
- Optional battery indicator
- Current district
- Objective markers
- Optional FPS counter
- Minimal targeting reticle

The minimap must accurately represent the playable environment and update in real time.

Include a full-screen interactive map with zooming, waypoint placement and landmark navigation.

Provide an option to disable the entire HUD for cinematic exploration.

---

## 15. Gameplay and objectives

The main gameplay experience should be unrestricted exploration.

The player should be able to spend hours exploring London without being forced to complete missions.

Also implement optional challenges.

- Time trials
- Checkpoint races
- Precision flying
- Indoor obstacle courses
- Landmark discovery
- Photography challenges
- Delivery missions
- Low-altitude flying
- Bridge navigation
- Rooftop landing challenges
- Hidden collectibles

Include:

- Personal best times
- Achievements
- Progress tracking
- Save and load functionality
- Unlockable drone customisation
- Difficulty settings

Maintain an accessible and enjoyable experience suitable for all ages.

---

## 16. Audio design

Implement immersive spatial audio.

Include:

- Drone propeller sounds that change with motor speed
- Wind noise
- Traffic ambience
- Distant conversations
- Footsteps
- Bicycle bells
- Bus engines
- River water
- Boat engines
- Birds
- Rain
- Thunder
- Church bells
- Big Ben chimes
- Indoor ambience

Audio should change according to the player's altitude, position, speed and surroundings.

Use original or appropriately licensed audio assets.

---

## 17. Technical architecture

Inspect the current implementation and improve its architecture.

Maintain the existing HTML, CSS, JavaScript and Three.js implementation where appropriate.

Avoid placing the entire game inside a single HTML file.

Use a modular, maintainable project structure similar to the following.

```text
Drone-Simulator-Game/
├── index.html
├── README.md
├── package.json
├── css/
│   ├── styles.css
│   ├── hud.css
│   └── menus.css
├── js/
│   ├── main.js
│   ├── game.js
│   ├── config.js
│   ├── engine/
│   │   ├── renderer.js
│   │   ├── physics.js
│   │   ├── lighting.js
│   │   ├── optimisation.js
│   │   └── audio.js
│   ├── drone/
│   │   ├── drone.js
│   │   ├── controls.js
│   │   └── camera.js
│   ├── world/
│   │   ├── london.js
│   │   ├── buildings.js
│   │   ├── landmarks.js
│   │   ├── interiors.js
│   │   ├── vegetation.js
│   │   ├── water.js
│   │   └── weather.js
│   ├── ai/
│   │   ├── pedestrians.js
│   │   ├── behaviours.js
│   │   ├── traffic.js
│   │   └── pathfinding.js
│   └── ui/
│       ├── hud.js
│       ├── minimap.js
│       └── menus.js
├── assets/
│   ├── models/
│   ├── textures/
│   ├── animations/
│   ├── shaders/
│   └── audio/
├── data/
├── tests/
└── docs/
```

Adapt this structure to the actual implementation. Only create files that serve a genuine purpose.

Use clean, documented, reusable code with meaningful variable names.

Avoid unnecessary dependencies, duplicated logic, hardcoded repetition and placeholder implementations.

Evaluate whether WebGPU or another rendering approach would improve the existing game. Preserve a working version before making significant architectural changes.

---

## 18. GPU and CPU optimisation

Develop the game with scalability and performance in mind from the beginning.

Implement where appropriate:

- Level of detail (LOD)
- Frustum culling
- Occlusion culling
- Distance-based rendering
- GPU instancing
- Geometry batching
- Texture atlases
- Compressed textures
- Object pooling
- Spatial partitioning
- World streaming
- Chunk-based loading
- Dynamic resolution scaling
- Efficient collision detection
- Web Workers
- Asynchronous asset loading
- Efficient shader compilation
- Memory management
- NPC simulation distance scaling
- Shadow caching

Avoid rendering or simulating the entire city at maximum complexity simultaneously.

Ensure areas become progressively more detailed as the player approaches them.

### Graphics presets

Provide the following presets:

- Low
- Medium
- High
- Ultra
- Cinematic
- Custom

Allow individual settings for:

- Resolution
- Render distance
- Texture quality
- Shadow resolution
- Reflection quality
- NPC density
- Traffic density
- Anti-aliasing
- Frame rate limits
- Motion blur
- Bloom
- Weather quality
- Post-processing

Include an optional built-in benchmark that allows me to measure performance on my RTX 4050.

---

## 19. Automated testing and debugging

Continuously test the implementation throughout development.

Create repeatable automated tests for:

- Game startup
- Drone controls
- Mouse movement
- Camera behaviour
- Collision detection
- Building entry
- NPC navigation
- Traffic behaviour
- Day-and-night transitions
- Weather transitions
- Landmark loading
- Minimap accuracy
- Checkpoint completion
- Save and load functionality
- Graphics settings
- Memory leaks
- Frame rate stability
- Asset loading
- Browser compatibility
- World boundaries

Where possible, use automated browser testing through Playwright or equivalent tools.

Capture genuine screenshots of the rendered game from multiple locations, including:

- Street level
- High altitude
- Inside shops
- Westminster
- Tower Bridge
- London Eye
- Canary Wharf
- Nighttime London
- Rainy streets
- Busy pedestrian areas

Inspect the screenshots critically and improve visual weaknesses.

Measure actual performance where the environment allows it.

Do not fabricate screenshots, test results, GPU benchmarks, performance improvements or completed features.

---

## 20. GitHub development workflow

**Never commit directly to `main` unless I explicitly authorise it.**

Inspect the current GitHub repository and existing pull requests before beginning.

Create separate feature branches where appropriate.

Suggested branch names:

```text
feature/realistic-london
feature/architecture-materials
feature/drone-physics
feature/npc-intelligence
feature/traffic-simulation
feature/dynamic-weather
feature/advanced-lighting
feature/water-rendering
feature/realistic-interiors
feature/audio-system
feature/ui-overhaul
feature/gpu-optimisation
feature/automated-testing
```

For each substantial development stage:

1. Create a feature branch from the appropriate working version.
2. Implement the necessary changes.
3. Test the implementation.
4. Fix identified bugs.
5. Commit changes using descriptive commit messages.
6. Push the branch to GitHub.
7. Create a pull request explaining the changes.
8. Document dependencies between pull requests.
9. Leave merging into `main` to me.

Ensure the latest development version contains all compatible previous improvements.

Update the README with:

- Game description
- Features
- Installation instructions
- Controls
- Graphics settings
- System requirements
- Project architecture
- Testing instructions
- Known limitations
- Development roadmap
- Asset licensing

---

## 21. Development priorities

Work through these stages in order while parallelising independent tasks.

| Priority | Development stage |
|---|---|
| 1 | Inspect, test and understand the existing game |
| 2 | Improve architecture and performance foundations |
| 3 | Correct geographical scale and city layout |
| 4 | Improve drone physics and camera controls |
| 5 | Improve buildings, materials and architectural detail |
| 6 | Improve lighting, shadows and reflections |
| 7 | Develop realistic NPC behaviour throughout the city |
| 8 | Implement realistic traffic and public transport |
| 9 | Expand enterable interiors |
| 10 | Implement weather and environmental simulation |
| 11 | Improve audio and environmental immersion |
| 12 | Polish menus, minimap and gameplay |
| 13 | Conduct performance benchmarking and optimisation |
| 14 | Perform comprehensive testing and bug fixing |
| 15 | Review and refine the complete experience |

If the entire specification cannot be completed in one execution, deliver the most substantial working improvements possible and maintain a persistent development roadmap.

Create and maintain:

```text
docs/ROADMAP.md
docs/DEVELOPMENT_LOG.md
docs/TEST_RESULTS.md
docs/PERFORMANCE.md
docs/KNOWN_ISSUES.md
```

These documents should allow future Codex sessions to resume development without repeating completed work.

---

## 22. Final deliverables

At the end of the development session, provide:

1. A fully playable, tested game build.
2. Updated GitHub source code.
3. Separate feature branches.
4. Pull request links.
5. A downloadable ZIP where supported.
6. Genuine gameplay screenshots.
7. A summary of implemented improvements.
8. Before-and-after performance comparisons.
9. Automated testing results.
10. Known bugs and limitations.
11. Instructions to open the project in VS Code.
12. Exact Git commands to access the latest development build.
13. A prioritised roadmap for future development.
14. Token usage and execution duration, where measurable.

Clearly distinguish completed functionality, partially implemented functionality and planned functionality.

## Final instruction

Treat this as a serious, long-term commercial game development project.

Be ambitious, creative, technically rigorous and self-critical. Continually examine the rendered results and identify opportunities to improve realism, immersion, gameplay, performance and code quality.

Use all available development agents productively. Make full use of the available execution time and computational resources. Maintain regular checkpoints so that progress survives interruptions.

**Begin by inspecting the existing repository. Then immediately start implementing, testing and refining the game. Do not respond with only a development plan.**
