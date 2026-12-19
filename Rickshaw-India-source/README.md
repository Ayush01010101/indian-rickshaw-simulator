# Rickshaw India: Street Chaos

A desktop WebGL 2 free-drive game set in a fictional Mumbai-inspired city. There are no objectives, earnings or timers. Play starts on a bazaar street, looking north. Turn left for the Old City, right for Mumbai Main Road, or head north toward the expressway. Drive south to reach Dadar Gardens. The road network is fictional and unsuitable for navigation.

## Run locally

Use Node.js 22.12+ or Node 24 with npm. From the project folder run

```sh
npm install
npm run dev
```

Open the local URL printed by Vite in a desktop browser with hardware acceleration enabled. On this Windows workspace dependencies are already installed. [Start Game.cmd](Start%20Game.cmd) opens the local development server and checks for the Codex Node runtime if Node is absent from PATH. All runtime models, audio, fonts, lighting and road textures are local. The initial Play action loads the 3D library, so cold startup may take several seconds.

```sh
npm run build
npm run preview
```

The build type-checks the TypeScript project and produces `dist/`. Serve that directory at the root of an HTTP server. Opening index.html directly over file:// does not support the worker, modules and asset fetches.

## Driving

| Input | Effect |
|---|---|
| W | Throttle |
| S | Brake, then reverse in automatic. Brake only in manual |
| A / D | Progressive steering |
| Space | Handbrake |
| H | Horn and pedestrian alert |
| L | Headlights |
| Q / E | Left and right indicators. Press again to cancel |
| V | Chase, driver seat, cinematic |
| Left mouse drag / release | Look around / recenter |
| Wheel | Chase and cinematic distance |
| R | Center on the nearest road, clear speed and reset steering |
| Esc | Pause or resume |
| U / P | HUD / diagnostic panel |
| C + Up or Down | Manual clutch and shift through reverse, neutral and four forward gears |
| C + S | Select reverse in manual while stopped, then release C and use W |
| F | Foot brake |

Select manual under Controls. Graphics offers Low, Medium, High and Ultra plus separate HUD, FPS and profiling toggles. Audio includes a master level and three mix controls. Settings persist in local storage. Returning to the title holds the current session in memory. Reload the page for a fresh drive. A north-up minimap shows the same roads as the driving simulation. The triangle follows the vehicle heading.

### Crash dialogue

NPCs shout in Hindi when you collide with traffic, parked vehicles or pedestrians. Matching Romanized subtitles identify the speaker. Impacts at 5 m/s or above use stronger language. A 4.5-second cooldown prevents overlapping reactions. Under Audio, turn off **Crash reactions · explicit Hindi** to disable both speech and subtitles. Traffic and horns controls the voice level. The audio files are local and require no speech service.

Run `node tools/reactions.mjs` to exercise contacts, near misses, cooldown, voice playback and the saved switch. The included clips are ready to play. To regenerate them optionally, see [crash dialogue credits](ASSET_CREDITS.md#crash-dialogue) and run `tools/voices.py` with the files described there.

## Implementation

- `src/network.ts` defines a 3.92 × 3.92 km network with 420 graph vertices and 713 segments. Summing the segment lengths gives 139.18 km, counting a two-way road once. Some crossings are grade-separated. Major arterials, variable block spacing, narrow lanes, dirt roads and a raised east–west expressway connect six districts.
- `src/lots.ts`, `src/stream.worker.ts` and `src/world.ts` own deterministic lot generation, prefetching, LOD, selective shadows, shared instance batches and nearby obstacles. The worker prepares 128 m cells ahead of travel. Essential near data can also be generated synchronously. The ground constraint remains available when a decorative chunk is missing. Far chunks and unused colliders are removed. The small model library and reusable instance buffers stay resident.
- `src/assets.ts` loads local Meshopt GLBs. Vehicle meshes are oriented with forward along negative Z. Static scene props share geometry, materials and instance buffers. The seated driver is posed from an imported character in `src/driver.ts`. The rickshaw’s separate front fork and three wheel pivots follow the driving state.
- `src/driving.ts` runs at 60 Hz with interpolated presentation. A constrained Rapier rigid body resolves horizontal impacts. A single steered front contact, speed-dependent steering, ratio-dependent torque, lateral slip, brake drag and an animated suspension approximate the vehicle. The flyover uses a separate height profile.
- `src/cityLife.ts` contains pooled traffic and walkers, turning and lane selection, local neighbour bins, staggered decisions, signals, crossing decisions, horn reactions and contextual street events. `src/audio.ts` mixes synthesized engine pulses, tires, passing vehicles, horns, street ambience and occasional environmental cues.
- `src/main.ts`, `src/hud.ts` and `src/game.ts` connect settings, controls, telemetry, cameras and rendering. `P` reports sampled FPS, frame time, active chunks, draw calls, triangles, physics counts and browser resource counts. JavaScript heap estimates are browser-dependent.

## Assets and testing

See [ASSET_CREDITS.md](ASSET_CREDITS.md), [the machine-readable manifest](public/asset-manifest.json), [artwork notes](ARTWORK.md) and [performance report](PERFORMANCE.md). Models were selected from commercially reusable Sketchfab downloads archived by Objaverse. General-purpose apartment blocks, shopfronts, walkers, cars and a bus were adapted where an exact local equivalent was unavailable. Model searches also considered Kenney, OpenGameArt, ambientCG, Poly Haven and Wikimedia Commons. Only items with identifiable licenses were included.

The distributed GLBs are ready to run. Reprocessing is optional. `tools/prepare.mjs` expects each original GLB at `.tools/<id>.glb` and its source record at `.tools/<id>.meta` with name, creator, source, archive and license. Obtain originals from the archive links in the manifest, respecting source licenses. Set PY to Python with Pillow and NumPy. Run `node tools/prepare.mjs` and `node tools/credits.mjs` to regenerate the optimized files and tables. `tools/verify-licenses.py` checks the original public records using curl.exe.

For browser checks, create a .tools folder, set BROWSER_PATH to the executable of a Chromium browser or use the default Brave installation on Windows. Run `node tools/release-test.mjs` after building. For `node tools/districts.mjs` and `node tools/handling.mjs`, start Vite on port 5180 with `npm run dev -- --host 127.0.0.1 --port 5180`. The continuous test, `node tools/endurance.mjs`, runs its own Vite server on port 5191 for at least 20 real minutes. It logs to .tools/endurance.jsonl.

## Scope and limitations

This is a playable simulator with an emphasis on the bazaar. Generic architecture, repeated storefront modules, a predominantly orthogonal road layout and low-poly people and traffic remain visible. Traditional clothing is displayed on shop racks. The animated crowd uses three main rigs with limited gestures, skin and outfit variants. Scooters and bicycles are parked props. The full proposed clothing, shopping, passenger and event animation set is incomplete. Some vehicle meshes lack cabin detail and traffic wheel articulation. The live graphics differ from the generated menu artwork.

The physics model constrains full overturns. Body lean, individual hub motion and loss of grip stand in for fully simulated wheel springs and rollovers. Pedestrians avoid vehicles without ragdolls. Drivers occasionally overlap, jam or turn abruptly at intersections. Recovery may be needed in congestion. Ground-level crossings near ramps, curb alignment, distant LOD transitions and first-use shader compilation can show artifacts or stutter. The generic market recording and synthesized engine are approximations. Performance varies by device.

