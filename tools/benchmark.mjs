import { preview } from 'vite'
import { open } from './browser.mjs'
import fs from 'node:fs'
const server = await preview({ preview: { host: '127.0.0.1', port: 5197, strictPort: true } })
const { page, browser } = await open(1920, 1080)
try {
  await page.goto('http://127.0.0.1:5197/', { waitUntil: 'networkidle' })
  await page.click('#play')
  await page.waitForSelector('#hud', { timeout: 60000 })
  await page.keyboard.press('p')
  await page.waitForTimeout(2200)
  await page.keyboard.down('w')
  const result = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const start = performance.now(),
          frames = [],
          panel = []
        let prev = start
        function sample(now) {
          if (now > prev) frames.push(now - prev)
          prev = now
          if (now - start > 1000 * (panel.length + 1)) panel.push(document.querySelector('#perf').textContent)
          if (now - start < 30000) requestAnimationFrame(sample)
          else resolve({ frames, panel, elapsed: now - start })
        }
        requestAnimationFrame(sample)
      }),
  )
  fs.writeFileSync('.tools/release.json', JSON.stringify(result))
  console.log(result.frames.length, result.panel.at(-1))
  await page.screenshot({ path: '.tools/release.jpg', quality: 87 })
} finally {
  await browser.close()
  server.httpServer.close()
}
