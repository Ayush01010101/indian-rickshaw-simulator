import { chromium } from 'playwright'
export async function open(w = 1440, h = 900) {
  const browser = await chromium.launch({
    executablePath:
      process.env.BROWSER_PATH || 'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',
    headless: true,
    args: ['--enable-gpu', '--ignore-gpu-blocklist', '--disable-background-timer-throttling'],
  })
  const page = await browser.newPage({ viewport: { width: w, height: h } })
  page.on('console', (m) => console.log(m.type(), m.text().slice(0, 500)))
  page.on('pageerror', (m) => console.log('ERROR', m.stack))
  page.on('response', (r) => {
    if (r.status() >= 400) console.log(r.status(), r.url())
  })
  return { browser, page }
}
if (process.argv[2] === 'gallery') {
  const { browser, page } = await open(1440, 1200)
  try {
    await page.goto('http://127.0.0.1:5180/tools/gallery.html')
    await page.waitForFunction(() => document.title === 'done', null, { timeout: 25000 })
    await page.screenshot({ path: '.tools/gallery.jpg', quality: 86 })
  } finally {
    await browser.close()
  }
}
