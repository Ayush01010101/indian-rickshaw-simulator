# Browser validation

Tests ran under Playwright in headless Brave on Windows with WebGL 2, ANGLE Direct3D 11 and an NVIDIA GeForce GTX 1650 Ti. Hardware acceleration was enabled. The display target was 1920 × 1080 for the timed runs. High quality allows adaptive pixel scaling. Results are specific to this machine. Some tests ran concurrently with building and another WebGL session.

## Production bundle

The [production frame trace](qa/release.json) contains 1494 requestAnimationFrame intervals during 30.0 seconds with W held after spawning in Bhendi Bazaar. The monitor and HUD were visible. Throughput was **49.8 FPS**. Median frame interval was 20.8 ms, p95 was 27.8 ms and p99 was 34.9 ms. The slowest frame took 76.6 ms. Congestion and vehicle contacts can impede the player's movement.

TypeScript and Vite production build passed. The main 3D chunk is approximately 2.87 MB minified, 1.0 MB gzip, including Rapier WASM. Vite reports a large-chunk advisory. It loads separately from the menu. Rapier 0.19 emits an initialization deprecation warning. The final production smoke test entered gameplay, drove, cycled views, operated the horn, lights and indicator, changed graphics presets, shifted gears with the clutch, hid the HUD and returned to the title without uncaught page errors or HTTP errors.

## Continuous endurance test

[Raw five-second samples](qa/endurance.jsonl) cover **20.0 minutes** of wall time. This was a scripted, physics-driven route with automatic steering, brake, reverse and recovery inputs in the development driving harness. It used the same core renderer and traffic, without the menu, HUD or audio. The run began before the last scenery, worker, vehicle alignment and traffic changes. It is a baseline for the simulation, not a 20-minute certification of the final release.

- The harness produced 129652 frames between the first and last samples, averaging 108.5 FPS. Render scale ranged from 0.93–1 at device pixel ratio 1.
- The integrated wheel-speed distance estimate reached 5.6 km. The harness attempted to back out of stalls 78 times and sometimes called recovery. The driver did not complete the entire planned loop. 71 events were triggered.
- Live chunks ranged from 56–64. The engine recorded 2060 chunk builds including LOD changes and 268 removals. No level-loading screens were used. Active vehicle counts ranged from 18–39, pedestrians from 8–54 and physics bodies from 1–18.
- Median JS heap was 66.4 MiB in the opening two minutes and 66.1 MiB in the closing two. The renderer ended with 145 geometries and 213 textures. This finite trace does not establish a long-term memory bound or measure total GPU allocation.
- Logged browser errors and failed requests totaled 0.

Each row summarizes one-second renderer averages sampled at five-second intervals. The p95 column below is the 95th percentile of those interval averages.

| District | Samples | Median FPS | p95 ms | Draw calls | Triangles |
|---|---:|---:|---:|---:|---:|
| Bhendi Bazaar | 19 | 103 | 11.98 | 189–272 | 1079289–1793613 |
| Mumbai Main Road | 189 | 114 | 15.03 | 93–358 | 427840–1184157 |
| Dadar Gardens | 19 | 101 | 14.29 | 123–217 | 421880–642574 |
| Eastern Expressway | 12 | 131 | 13.34 | 107–282 | 538115–810630 |

## Handling and district regression checks

An [isolated fixed-step test](qa/handling.json) without surrounding vehicle or building colliders reached 58.5 km/h in fourth, stopped at 0 km/h with the handbrake and reached 16.6 km/h reversing. Steering, wheel rotation, lean direction and recovery assertions passed.

A separate [1366 × 768 district check](qa/districts.json) moved the player directly to all six districts and back with worker streaming enabled. The expressway reached 7 m. A complete comparison of the origin cell's permanent model IDs and x/z positions matched after unloading and reloading. This stress test used instantaneous relocations, so the snapshots are unsuitable as sustained FPS measurements. A cold main-road transition measured 1286.5 ms on the sampled interval. The opening bazaar drew 365 calls and 1,681,082 triangles, exceeding the 1.5 million triangle target. Shader warm-up, dense stalls and repeated buildings remain optimization opportunities.

See [the opening scene](qa/start.jpg), [title screen](qa/menu.jpg) and [license verification record](qa/license-check.txt).
