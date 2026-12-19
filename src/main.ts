import './style.css'
import { inject } from '@vercel/analytics'
import {
  createElement,
  ArrowLeft,
  ArrowRight,
  Play,
  ChevronsRight,
  Monitor,
  Gamepad2,
  Users,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  MapPin,
  LogOut,
  Lightbulb,
} from 'lucide'
import { byId as el, check, hud, toast } from './hud'
import type { Game } from './game'
import { Sound } from './audio'
import { keys } from './input'
import { clamp, pi } from './network'

if (import.meta.env.PROD) inject()

const icons = {
  Play,
  ChevronsRight,
  Monitor,
  Gamepad2,
  Users,
  Volume2,
  Maximize,
  ArrowLeft,
  ArrowRight,
  MapPin,
  LogOut,
  Lightbulb,
}
for (const e of document.querySelectorAll<HTMLElement>('[data-icon]'))
  e.replaceWith(createElement(icons[e.dataset.icon as keyof typeof icons]))
const menu = el('menu'),
  home = el('home'),
  panel = el('panel'),
  play = el('play')
const select = (id: string) => el<HTMLSelectElement>(id)
let game: Game | undefined,
  sound: Sound | undefined,
  paused = false,
  loading = false,
  muted = false,
  ready = false
const bindings = [
  ['Accelerate', 'W'],
  ['Brake / reverse', 'S'],
  ['Steer', 'A / D'],
  ['Handbrake', 'Space'],
  ['Horn', 'H'],
  ['Headlights', 'L'],
  ['Indicators', 'Q / E'],
  ['Camera', 'V'],
  ['Look around', 'Drag mouse'],
  ['Camera zoom', 'Scroll'],
  ['Recover', 'R'],
  ['Pause', 'Esc'],
  ['Toggle HUD', 'U'],
  ['Performance', 'P'],
  ['Clutch', 'C'],
  ['Shift gears', 'C + ↑ / ↓'],
  ['Foot brake', 'F'],
  ['Reverse gear', 'C + S'],
]
el('bindings').innerHTML = bindings.map(([a, b]) => '<div>' + a + '<kbd>' + b + '</kbd></div>').join('')
const settings = [...document.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input,select')]
function configure() {
  if (!game || !ready) return
  const q = select('quality').selectedIndex
  if (q !== game.quality) game.preset(q)
  game.player.manual = !!select('transmission').selectedIndex
  game.player.reactions.enabled = check('banter')
  if (!check('banter')) game.player.reactions.current = undefined
  if (!game.player.manual && !game.player.gear) game.player.gear = 1
  if (sound) {
    sound.muted = muted
    for (const k of ['master', 'engine', 'effects', 'ambience'] as const)
      sound.set(k, Number(el<HTMLInputElement>(k).value))
  }
}
for (const input of settings) {
  const saved = localStorage.getItem('ri-' + input.id)
  if (saved !== null) {
    if (input instanceof HTMLInputElement && input.type === 'checkbox') input.checked = saved === '1'
    else input.value = saved
  }
  input.oninput = () => {
    localStorage.setItem(
      'ri-' + input.id,
      input instanceof HTMLInputElement && input.type === 'checkbox' ? String(+input.checked) : input.value,
    )
    configure()
  }
}
function utility(id: string, label: string, icon: typeof Play) {
  const b = el(id)
  b.title = label
  b.setAttribute('aria-label', label)
  b.replaceChildren(createElement(icon))
}
el('mute').onclick = () => {
  muted = !muted
  utility('mute', muted ? 'Enable sound' : 'Mute sound', muted ? VolumeX : Volume2)
  configure()
}
el('full').onclick = () => {
  if (document.fullscreenElement) void document.exitFullscreen()
  else void document.documentElement.requestFullscreen()
}
document.addEventListener('fullscreenchange', () =>
  utility(
    'full',
    document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen',
    document.fullscreenElement ? Minimize : Maximize,
  ),
)
let prev: HTMLElement = play
function back() {
  home.hidden = false
  panel.hidden = true
  menu.classList.remove('sub')
  prev.focus({ preventScroll: true })
}
el('back').onclick = back
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-page]'))
  b.onclick = () => {
    prev = b
    home.hidden = true
    panel.hidden = false
    menu.classList.add('sub')
    panel.querySelector('h2')!.textContent = b.textContent
    for (const div of panel.querySelectorAll<HTMLElement>(':scope > div')) {
      div.hidden = div.id !== b.dataset.page
      div.scrollTop = 0
    }
    el('back').focus({ preventScroll: true })
  }
fetch('/models.json')
  .then((r) => r.json())
  .then((rows: { name: string; source: string; creator: string }[]) => {
    const box = el('credits')
    box.innerHTML =
      '<h3>3D models</h3><p>Adapted for scale, materials and performance. Sourced through <a href="https://huggingface.co/datasets/allenai/objaverse">Objaverse</a> under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</p>'
    for (const r of rows) {
      const a = document.createElement('a'),
        p = document.createElement('p')
      a.href = r.source
      a.textContent = r.name
      p.append(a, ' · ' + r.creator)
      box.append(p)
    }
    box.insertAdjacentHTML(
      'beforeend',
      '<h3>Surfaces and sound · CC0</h3><p>Poly Haven · Dimitrios Savva and Rob Tuytel</p><p>Car Horn · 15HPanska_Ruttner_Jan</p><p>Market recorded audio · Aishatu98</p><h3>Crash dialogue</h3><p>Original Hindi lines · synthetic voices by Kokoro-82M</p><h3>Interface</h3><p>Anton, Barlow and Noto Sans Devanagari · OFL</p><p>Lucide icons · ISC</p><p>Title artwork generated with OpenAI.</p>',
    )
    for (const a of box.querySelectorAll('a')) {
      a.target = '_blank'
      a.rel = 'noopener'
    }
  })
function showMenu(isPause: boolean) {
  paused = isPause
  menu.hidden = false
  menu.classList.toggle('paused', paused)
  home.querySelector('h1')!.hidden = paused
  el('pausedTitle').hidden = !paused
  play.querySelector('span')!.textContent = paused ? 'Resume' : 'Play'
  el('quit').hidden = !paused
  el('hud').hidden = el('perf').hidden = true
  game?.stop()
  sound?.pause()
  ;(document.activeElement as HTMLElement)?.blur()
}
el('quit').onclick = () => showMenu(false)
async function begin() {
  if (loading || game?.running) return
  loading = true
  try {
    if (!game) {
      el('loading').hidden = false
      const { Game } = await import('./game')
      game = new Game()
      game.quality = select('quality').selectedIndex
      await game.init((n) => (el<HTMLProgressElement>('loading').value = n))
      ready = true
      game.onFrame = (g) => {
        hud(g)
        if (g.frame % 4 === 0) sound?.update()
      }
      if ('AudioContext' in window) sound = new Sound(game)
    }
    if (!ready) throw Error('Game initialization failed')
    configure()
    sound?.play()
    el('loading').hidden = menu.hidden = true
    game.start()
  } catch (e) {
    console.error(e)
    el('loading').hidden = false
    el('loading').innerHTML =
      '<b>Could not start</b><span>Check WebGL 2 and the local game files.</span><button id="retry">Reload</button>'
    el('retry').onclick = () => location.reload()
  } finally {
    loading = false
  }
}
play.onclick = begin
window.addEventListener('keydown', (e) => {
  if (loading) return
  const code = e.code
  if (!game?.running) {
    if (code === 'Escape') {
      if (!panel.hidden) back()
      else if (paused) void begin()
    } else if (!home.hidden) {
      const buttons = Array.from(home.querySelectorAll<HTMLButtonElement>('nav button:not([hidden])'))
      if (code === 'ArrowUp' || code === 'ArrowDown') {
        e.preventDefault()
        const i = buttons.indexOf(document.activeElement as HTMLButtonElement)
        buttons[
          i < 0
            ? code === 'ArrowUp'
              ? buttons.length - 1
              : 0
            : (i + (code === 'ArrowUp' ? -1 : 1) + buttons.length) % buttons.length
        ].focus()
      } else if (code === 'Enter' && document.activeElement === document.body) void begin()
    }
    return
  }
  if (code === 'Space' || code.startsWith('Arrow')) e.preventDefault()
  keys.add(code)
  if (e.repeat) return
  const p = game.player
  if (code === 'Escape') showMenu(true)
  if (code === 'KeyR') {
    p.reset()
    game.look = game.pitch = 0
    toast('Back on the road')
  }
  if (code === 'KeyH') {
    sound?.horn()
    game.life.horn()
  }
  if (code === 'KeyL') p.lights = !p.lights
  if (code === 'KeyQ' || code === 'KeyE') {
    const side = code === 'KeyQ' ? -1 : 1
    p.signal = p.signal === side ? 0 : side
  }
  if (code === 'KeyV') {
    game.cam = (game.cam + 1) % 3
    game.look = game.pitch = 0
    toast(['Chase camera', 'Driver view', 'Cinematic camera'][game.cam])
  }
  if (code === 'KeyU' || code === 'KeyP') {
    const id = code === 'KeyU' ? 'hudToggle' : 'perfToggle'
    el<HTMLInputElement>(id).checked = !check(id)
    el(id).dispatchEvent(new Event('input'))
  }
  if (p.manual && keys.has('KeyC')) {
    if (code === 'ArrowUp') p.gear = Math.min(4, p.gear + 1)
    if (code === 'ArrowDown') p.gear = Math.max(Math.abs(p.speed) > 1 ? 0 : -1, p.gear - 1)
    if (code === 'KeyS' && Math.abs(p.speed) < 1) p.gear = -1
  }
})
window.addEventListener('keyup', (e) => keys.delete(e.code))
window.addEventListener('blur', () => {
  if (game?.running) showMenu(true)
})
window.addEventListener('mousemove', (e) => {
  if (!game?.running || !(e.buttons & 1)) return
  game.look = clamp(game.look - e.movementX * 0.006, -pi, pi)
  game.pitch = clamp(game.pitch - e.movementY * 0.004, -0.72, 0.5)
})
window.addEventListener('mouseup', () => {
  if (game?.running) game.look = game.pitch = 0
})
window.addEventListener('wheel', (e) => {
  if (game?.running) game.zoom = clamp(game.zoom + Math.sign(e.deltaY) * 0.55, 3, 10)
})
if (import.meta.env.DEV && new URLSearchParams(location.search).has('inspect'))
  Object.defineProperty(window, 'simulation', { get: () => game })
