import fs from 'node:fs'
const read = (name) => fs.readFileSync('.tools/' + name, 'utf-8')
const log = read('endurance.jsonl').trim().split('\n').map(JSON.parse),
  samples = log.filter((x) => x.elapsed)
const end = samples.at(-1),
  first = samples[0]
const dec = (x) => x.toFixed(1)
const range = (name, list = samples) =>
  Number(Math.min(...list.map((s) => s[name])).toFixed(2)) +
  '–' +
  Number(Math.max(...list.map((s) => s[name])).toFixed(2))
const quant = (a, q) => a.slice().sort((a, b) => a - b)[Math.floor((a.length - 1) * q)]
const places = [
  'Bhendi Bazaar',
  'Mumbai Main Road',
  'Dadar Gardens',
  'Old City',
  'Eastern Expressway',
  'City Outskirts',
]
const heap = (a) =>
  dec(
    quant(
      a.map((s) => s.heap / 1048576),
      0.5,
    ),
  )
const rows = places
  .map((name, i) => {
    const list = samples.filter((s) => s.district === i)
    return list.length
      ? '| ' +
          name +
          ' | ' +
          list.length +
          ' | ' +
          quant(
            list.map((s) => s.fps),
            0.5,
          ) +
          ' | ' +
          quant(
            list.map((s) => s.ms),
            0.95,
          ) +
          ' | ' +
          range('calls', list) +
          ' | ' +
          range('triangles', list) +
          ' |'
      : ''
  })
  .filter(Boolean)
const r = JSON.parse(read('release.json'))
const districts = JSON.parse(read('districts.json'))
const h = JSON.parse(read('handling.json'))
fs.mkdirSync('qa', { recursive: true })
for (const file of [
  'handling.json',
  'endurance.jsonl',
  'release.json',
  'districts.json',
  'license-check.txt',
  'start.jpg',
  'menu.jpg',
])
  fs.copyFileSync('.tools/' + file, 'qa/' + file)
fs.writeFileSync(
  'PERFORMANCE.md',
  `# Browser validation

Tests ran under Playwright in headless Brave on Windows with WebGL 2, ANGLE Direct3D 11 and an NVIDIA GeForce GTX 1650 Ti. Hardware acceleration was enabled. The display target was 1920 × 1080 for the timed runs. High quality allows adaptive pixel scaling. Results are specific to this machine. Some tests ran concurrently with building and another WebGL session.

## Production bundle

The [production frame trace](qa/release.json) contains ${r.frames.length} requestAnimationFrame intervals during ${dec(r.elapsed / 1000)} seconds with W held after spawning in Bhendi Bazaar. The monitor and HUD were visible. Throughput was **${dec((r.frames.length * 1000) / r.elapsed)} FPS**. Median frame interval was ${dec(quant(r.frames, 0.5))} ms, p95 was ${dec(quant(r.frames, 0.95))} ms and p99 was ${dec(quant(r.frames, 0.99))} ms. The slowest frame took ${dec(Math.max(...r.frames))} ms. Congestion and vehicle contacts can impede the player's movement.

TypeScript and Vite production build passed. The main 3D chunk is approximately 2.87 MB minified, 1.0 MB gzip, including Rapier WASM. Vite reports a large-chunk advisory. It loads separately from the menu. Rapier 0.19 emits an initialization deprecation warning. The final production smoke test entered gameplay, drove, cycled views, operated the horn, lights and indicator, changed graphics presets, shifted gears with the clutch, hid the HUD and returned to the title without uncaught page errors or HTTP errors.

## Continuous endurance test

[Raw five-second samples](qa/endurance.jsonl) cover **${dec(end.elapsed / 60)} minutes** of wall time. This was a scripted, physics-driven route with automatic steering, brake, reverse and recovery inputs in the development driving harness. It used the same core renderer and traffic, without the menu, HUD or audio. The run began before the last scenery, worker, vehicle alignment and traffic changes. It is a baseline for the simulation, not a 20-minute certification of the final release.

- The harness produced ${end.frame - first.frame} frames between the first and last samples, averaging ${dec((end.frame - first.frame) / (end.elapsed - first.elapsed))} FPS. Render scale ranged from ${range('resolution')} at device pixel ratio 1.
- The integrated wheel-speed distance estimate reached ${dec(end.travel / 1000)} km. The harness attempted to back out of stalls ${end.recover} times and sometimes called recovery. The driver did not complete the entire planned loop. ${end.events} events were triggered.
- Live chunks ranged from ${range('chunks')}. The engine recorded ${end.loads} chunk builds including LOD changes and ${end.unloads} removals. No level-loading screens were used. Active vehicle counts ranged from ${range('vehicles')}, pedestrians from ${range('peds')} and physics bodies from ${range('bodies')}.
- Median JS heap was ${heap(samples.slice(0, 24))} MiB in the opening two minutes and ${heap(samples.slice(-24))} MiB in the closing two. The renderer ended with ${end.geometries} geometries and ${end.textures} textures. This finite trace does not establish a long-term memory bound or measure total GPU allocation.
- Logged browser errors and failed requests totaled ${log.length - samples.length}.

Each row summarizes one-second renderer averages sampled at five-second intervals. The p95 column below is the 95th percentile of those interval averages.

| District | Samples | Median FPS | p95 ms | Draw calls | Triangles |
|---|---:|---:|---:|---:|---:|
${rows.join('\n')}

## Handling and district regression checks

An [isolated fixed-step test](qa/handling.json) without surrounding vehicle or building colliders reached ${dec(h.top)} km/h in fourth, stopped at ${h.stopped} km/h with the handbrake and reached ${dec(-h.reverse)} km/h reversing. Steering, wheel rotation, lean direction and recovery assertions passed.

A separate [1366 × 768 district check](qa/districts.json) moved the player directly to all six districts and back with worker streaming enabled. The expressway reached 7 m. A complete comparison of the origin cell's permanent model IDs and x/z positions matched after unloading and reloading. This stress test used instantaneous relocations, so the snapshots are unsuitable as sustained FPS measurements. A cold main-road transition measured ${districts[1].ms} ms on the sampled interval. The opening bazaar drew ${districts[0].calls} calls and ${districts[0].triangles.toLocaleString('en-US')} triangles, exceeding the 1.5 million triangle target. Shader warm-up, dense stalls and repeated buildings remain optimization opportunities.

See [the opening scene](qa/start.jpg), [title screen](qa/menu.jpg) and [license verification record](qa/license-check.txt).
`,
)
