import { createServer } from 'vite'
import { open } from './browser.mjs'
import assert from 'node:assert/strict'
const server = await createServer({
  server: { host: '127.0.0.1', port: 5198, strictPort: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: ['lucide', 'three', '@dimforge/rapier3d-compat'] },
  cacheDir: '.tools/reaction-cache',
})
await server.listen()
const { browser, page } = await open(1440, 900)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('response', (res) => {
  if (res.status() >= 400) errors.push(res.url())
})
try {
  await page.addInitScript(() => {
    window.shouts = 0
    const play = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (!this.loop && this.buffer?.numberOfChannels === 1 && this.buffer.duration > 1.4) window.shouts++
      return play.apply(this, args)
    }
  })
  await page.goto('http://127.0.0.1:5198/?inspect', { waitUntil: 'networkidle', timeout: 70000 })
  await page.click('#play')
  await page.waitForSelector('#hud', { state: 'visible', timeout: 60000 })
  const car = await page.evaluate(() => {
    const g = window.simulation,
      p = g.player,
      life = g.life
    // Hold the world still between controlled physics steps, keeping audio and HUD active.
    cancelAnimationFrame(g.raf)
    for (const v of life.cars) v.release(p)
    p.sync([])
    p.reset()
    p.time += 1
    const v = life.cars[0]
    v.p.copy(p.pos)
    v.p.z -= v.d * 0.45 + 1.45
    v.speed = v.goal = 0
    v.yaw = 0
    v.obj.rotation.y = 0
    v.update(0, p)
    p.body.setLinvel({ x: 0, y: 0, z: -8 }, true)
    for (let i = 0; i < 4; i++) p.tick()
    const line = p.reactions.current
    v.release(p)
    p.tick()
    return line
  })
  console.log('Car', car)
  assert.match(car.speaker, /Driver|Rider/)
  assert.match(car.clip, /^v(0[6-9]|10)-/)
  await page.waitForFunction(() => window.shouts === 1)
  await page.evaluate(() => simulation.onFrame(simulation))
  await page.waitForSelector('#reaction')
  await page.screenshot({ path: '.tools/reaction.jpg', quality: 90 })
  const result = await page.evaluate(() => {
    const g = simulation,
      p = g.player,
      line = p.reactions.current,
      w = g.life.people[0]
    const touch = (x) => {
      w.p.copy(p.pos)
      w.p.x += x
      w.timer = 0.1
      w.update(1 / 60, p, [], [w], 0)
    }
    p.speed = 2.5
    p.yaw = 0
    touch(0)
    const cooldown = p.reactions.current === line
    p.time += 6
    touch(0)
    const held = p.reactions.current === line
    touch(1.5)
    const miss = p.reactions.current === line
    touch(0.5)
    const pedestrian = p.reactions.current
    return { cooldown, held, miss, pedestrian }
  })
  console.log('Walker', result)
  assert(result.cooldown && result.held && result.miss)
  assert.match(result.pedestrian.clip, /^p0[1-5]-/)
  await page.waitForFunction(() => window.shouts === 2)
  const staticHits = await page.evaluate(() => {
    const g = simulation,
      p = g.player
    function crash(id) {
      p.sync([])
      p.reset()
      p.time += 6
      p.sync([{ id, w: 1, d: 2, x: p.pos.x, z: p.pos.z - 2.32, yaw: 0 }])
      p.body.setLinvel({ x: 0, y: 0, z: -4 }, true)
      for (let k = 0; k < 6; k++) p.tick()
      return p.reactions.current?.speaker ?? null
    }
    const wall = crash('city3'),
      parked = crash('cars32')
    p.reactions.enabled = false
    return { wall, parked, off: crash('cars32') }
  })
  assert.deepEqual(staticHits, { wall: null, parked: 'Owner', off: null })
  await page.keyboard.press('Escape')
  await page.click('[data-page="audio"]')
  await page.uncheck('#banter')
  assert.equal(await page.evaluate(() => localStorage.getItem('ri-banter')), '0')
  assert.deepEqual(errors, [])
  console.log('PASS', staticHits)
} finally {
  await browser.close()
  await server.close()
}
