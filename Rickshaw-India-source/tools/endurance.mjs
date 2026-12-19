import { open } from './browser.mjs'
import { createServer } from 'vite'
import fs from 'node:fs'
const server = await createServer({
  server: { port: 5191, host: '127.0.0.1', hmr: false, watch: null },
  cacheDir: '.tools/longcache',
  optimizeDeps: {
    include: [
      'three',
      'three/addons/loaders/GLTFLoader.js',
      'three/addons/libs/meshopt_decoder.module.js',
      'three/addons/utils/SkeletonUtils.js',
      'three/addons/environments/RoomEnvironment.js',
      '@dimforge/rapier3d-compat',
    ],
  },
})
await server.listen()
const { browser, page } = await open(1920, 1080)
const log = '.tools/endurance.jsonl'
const write = (row) => fs.appendFileSync(log, JSON.stringify(row) + '\n')
fs.writeFileSync(log, '')
page.on('pageerror', (e) => write({ error: e.message }))
page.on('console', (m) => {
  if (m.type() === 'error') write({ error: m.text() })
})
page.on('requestfailed', (r) => write({ fail: r.url() }))
try {
  await page.goto('http://127.0.0.1:5191/tools/drive.html')
  await page.waitForFunction(() => window.g?.frame > 25, null, { timeout: 90000 })
  await page.evaluate(() => {
    const path = [
      [-1.4, 71],
      [-1.4, -1098],
      [886, -1098],
      [886, 1158],
      [-888, 1158],
      [-888, -353],
      [-1.4, -353],
      [-1.4, -1658],
      [1373, -1658],
      [1373, 1408],
      [-1100, 1408],
      [-1100, 0],
      [-1.4, 0],
    ]
    let n = 1,
      stall = 0,
      then = 0,
      recover = 0,
      reverse = 0,
      mark = 0
    window.t0 = performance.now()
    window.driving = () => ({
      target: n,
      recover,
      elapsed: (performance.now() - t0) / 1000,
      heap: performance.memory?.usedJSHeapSize,
      frame: g.frame,
      ...g.status(),
    })
    g.onFrame = () => {
      const p = g.player,
        t = p.time,
        dt = t - then
      then = t
      let [x, z] = path[n],
        [a, b] = path[n - 1]
      let dx = x - p.pos.x,
        dz = z - p.pos.z,
        d = Math.hypot(dx, dz)
      if (d < 6 || ((x - a) * dx + (z - b) * dz < 0 && d < 22)) {
        n = n === path.length - 1 ? 1 : n + 1
        return
      }
      if (Math.abs(x - a) < 2) dz = Math.sign(dz) * Math.min(8, Math.abs(dz))
      else dx = Math.sign(dx) * Math.min(8, Math.abs(dx))
      const yaw = Math.atan2(-dx, -dz) - p.yaw
      const da = Math.atan2(Math.sin(yaw), Math.cos(yaw))
      const speed = d < 24 ? Math.min(10, 3 + d * 0.29) : Math.abs(da) > 0.4 ? 4 : 13.7
      keys.clear()
      if (Math.abs(p.speed) < 0.44) stall += dt
      else stall = 0
      if (stall > 2.1) {
        stall = 0
        reverse = t + 1.65
        recover++
        if (t - mark < 12) p.reset()
        mark = t
      }
      if (reverse > t) {
        keys.add('KeyS')
        keys.add('KeyD')
        return
      }
      if (p.speed < speed) keys.add('KeyW')
      if (p.speed > speed + 1) keys.add('Space')
      if (Math.abs(da - p.steer * 0.45) > 0.033) keys.add(da - p.steer * 0.45 > 0 ? 'KeyA' : 'KeyD')
    }
  })
  let elapsed = 0
  while (elapsed < 1200) {
    await page.waitForTimeout(5000)
    const data = await page.evaluate(() => driving())
    elapsed = data.elapsed
    write(data)
    if (!Number.isFinite(data.x)) throw Error('invalid position')
  }
} finally {
  await browser.close()
  await server.close()
}
