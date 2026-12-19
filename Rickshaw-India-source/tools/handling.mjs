import { open } from './browser.mjs'
import { strict as assert } from 'node:assert'
import fs from 'node:fs'
const { browser, page } = await open(1280, 720)
try {
  await page.goto('http://127.0.0.1:5180/?inspect', { waitUntil: 'networkidle' })
  await page.click('#play')
  await page.waitForSelector('#hud', { timeout: 60000 })
  await page.keyboard.down('KeyW')
  const output = await page.evaluate(() => {
    const g = simulation,
      p = g.player
    g.stop()
    p.sync([])
    for (const v of g.life.cars) v.release(p)
    p.pos.set(0, 0, 71)
    p.yaw = 0
    p.reset()
    function run(code, seconds) {
      window.dispatchEvent(new KeyboardEvent('keydown', { code }))
      for (let i = 0; i < seconds * 60; i++) p.tick()
      window.dispatchEvent(new KeyboardEvent('keyup', { code }))
    }
    g.running = true
    run('KeyW', 30)
    const top = p.speed * 3.6,
      gear = p.gear,
      wheel = p.wheelAngle
    run('Space', 4)
    const stopped = p.speed * 3.6
    run('KeyS', 4)
    const reverse = p.speed * 3.6
    p.reset()
    run('KeyW', 2)
    run('KeyA', 1)
    p.draw(0.5)
    const left = p.yaw,
      steer = p.fork.rotation.y,
      roll = p.roll
    p.reset()
    const restored = p.speed === 0 && p.steer === 0
    g.running = false
    return { top, gear, wheel, stopped, reverse, left, steer, roll, restored }
  })
  console.log(output)
  assert(output.top >= 55 && output.top <= 65)
  assert.equal(output.gear, 4)
  assert(output.wheel < -100)
  assert(Math.abs(output.stopped) < 0.05 && output.reverse < 0)
  assert(output.left > 0 && output.steer > 0 && output.roll < 0 && output.restored)
  fs.writeFileSync('.tools/handling.json', JSON.stringify(output, null, 2))
} finally {
  await browser.close()
}
