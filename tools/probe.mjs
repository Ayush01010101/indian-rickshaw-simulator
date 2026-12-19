import { open } from './browser.mjs'
const { browser, page } = await open(1600, 900)
try {
  await page.goto('http://127.0.0.1:5180/tools/drive.html')
  await page.waitForFunction(() => window.g?.frame > 40, null, { timeout: 20000 })
  for (const [i, cam] of [0, 1, 2, 0].entries()) {
    await page.evaluate(
      ({ cam, i }) => {
        g.cam = cam
        if (i === 3) keys.add('KeyW')
      },
      { cam, i },
    )
    await page.waitForTimeout(i === 3 ? 4200 : 1200)
    console.log(await page.evaluate(() => g.status()))
    await page.screenshot({ path: '.tools/drive' + i + '.jpg', quality: 89 })
  }
} finally {
  await browser.close()
}
