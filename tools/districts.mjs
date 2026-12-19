import { open } from './browser.mjs'
import { strict as assert } from 'node:assert'
import fs from 'node:fs'
const { browser, page } = await open(1366, 768)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
try {
  await page.goto('http://127.0.0.1:5180/?inspect', { waitUntil: 'networkidle' })
  await page.click('#play')
  await page.waitForSelector('#hud', { state: 'visible', timeout: 60000 })
  await page.waitForTimeout(2100)
  const list = [
    [0, 71, 0],
    [385, -82, 0],
    [-611, 181, 0],
    [0, 841, 0],
    [-301, -820, -Math.PI / 2],
    [1640, 1871, Math.PI],
    [0, 71, 0],
  ]
  const points = []
  for (const [j, [x, z, yaw]] of list.entries()) {
    await page.evaluate(
      ({ x, z, yaw }) => {
        const g = window.simulation,
          p = g.player
        g.stop()
        p.pos.set(x, 0, z)
        p.yaw = g.heading = yaw
        p.onBridge = z === -820
        p.reset()
        for (const v of g.life.cars) v.active = false
        g.life.timer = 0
        g.life.tick(g.quality)
        g.life.spawn(true, g.quality)
        g.cameraUpdate(0.016, true)
        g.world.update(p, g.camera, 2, true)
        g.start()
      },
      { x, z, yaw },
    )
    await page.waitForTimeout(2650)
    await page.screenshot({ path: '.tools/district' + j + '.jpg', quality: 85 })
    const sample = await page.evaluate(() => {
      const g = window.simulation
      const key = g.world.live.get(0)
      return { status: g.status(), fixed: key?.items.map(({ x, z, id }) => [x, z, id]), y: g.player.pos.y }
    })
    points.push(sample)
    console.log(j, sample.status.district, sample.status.fps, sample.status.triangles, sample.y)
  }
  fs.writeFileSync(
    '.tools/districts.json',
    JSON.stringify(
      points.map((p) => p.status),
      null,
      2,
    ),
  )
  assert.deepEqual(points[0].fixed, points.at(-1).fixed)
  assert(points[0].fixed.length > 10)
  assert.deepEqual(
    points.map((p) => p.status.district),
    [0, 1, 3, 2, 4, 5, 0],
  )
  assert(points[4].y > 6)
  assert.deepEqual(errors, [])
  console.log('PASS')
} finally {
  await browser.close()
}
