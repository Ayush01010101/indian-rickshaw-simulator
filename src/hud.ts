import type { Game } from './game'
import { district, districts, roads, clamp } from './network'
export const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
export const check = (id: string) => byId<HTMLInputElement>(id).checked
let until = 0
export function toast(message: string) {
  const t = byId('toast')
  t.textContent = message
  t.hidden = false
  until = performance.now() + 1480
}
const canvas = byId<HTMLCanvasElement>('map'),
  ctx = canvas.getContext('2d')!
function minimap(g: Game) {
  const p = g.player
  ctx.fillStyle = '#141d24'
  ctx.fillRect(0, 0, 420, 420)
  ctx.save()
  ctx.translate(210, 210)
  ctx.scale(1.36, 1.36)
  ctx.translate(-p.pos.x, -p.pos.z)
  ctx.lineCap = 'round'
  for (const r of roads) {
    if (r.a.x > p.pos.x + 165 || r.b.x < p.pos.x - 165 || r.a.z > p.pos.z + 165 || r.b.z < p.pos.z - 165)
      continue
    ctx.strokeStyle = r.bridge ? '#f0ce89' : r.dirt ? '#998971' : r.wide >= 13 ? '#e0dfd2' : '#9ca9af'
    ctx.lineWidth = r.wide
    ctx.beginPath()
    ctx.moveTo(r.a.x, r.a.z)
    ctx.lineTo(r.b.x, r.b.z)
    ctx.stroke()
  }
  ctx.restore()
  ctx.save()
  ctx.translate(210, 210)
  ctx.rotate(-p.yaw)
  ctx.fillStyle = '#ffbc1b'
  ctx.strokeStyle = '#1b2023'
  ctx.lineWidth = 4
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(0, -28)
  ctx.lineTo(19, 18)
  ctx.lineTo(0, 10)
  ctx.lineTo(-19, 18)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}
let last = 0
export function hud(g: Game) {
  const p = g.player
  const now = performance.now()
  if (now - last < 50) return
  last = now
  const show = check('hudToggle')
  byId('hud').hidden = !show
  if (show) {
    minimap(g)
    byId('district').textContent = districts[district(p.pos.x, p.pos.z)]
    byId('speed').textContent = Math.round(Math.abs(p.speed * 3.6)).toString()
    byId('gear').textContent = p.gear < 0 ? 'R' : !p.gear ? 'N' : (p.manual ? 'M' : 'D') + p.gear
    byId('rpm').textContent = p.manual ? Math.round(p.rpm) + ' RPM' : ''
    byId('meter').firstElementChild!.setAttribute(
      'style',
      'width:' + clamp((p.manual ? p.rpm / 6400 : Math.abs(p.speed) / 17.5) * 100, 0, 100) + '%',
    )
    byId('toast').hidden = now > until
    const line = p.reactions.current,
      caption = byId('reaction')
    caption.hidden = !line || line.until <= p.time
    if (line && !caption.hidden && caption.dataset.clip !== line.clip) {
      caption.dataset.clip = line.clip
      caption.querySelector('b')!.textContent = line.speaker
      caption.querySelector('span')!.textContent = line.caption
    }
    const blink = p.time % 1 < 0.5
    Array.from(byId('signals').children).forEach((icon, i) =>
      icon.classList.toggle('active', i === 1 ? p.lights : blink && p.signal === i - 1),
    )
  }
  const panel = byId('perf'),
    detail = check('perfToggle')
  panel.hidden = !detail && !check('fpsToggle')
  if (panel.hidden) return
  const s = g.status(),
    heap = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
  panel.textContent =
    s.fps +
    ' FPS' +
    (detail
      ? [
          '  ' + s.ms + ' ms   ' + Math.round(s.resolution * 100) + '%',
          s.calls + ' draws   ' + s.triangles.toLocaleString() + ' triangles',
          s.chunks + ' chunks   ' + s.vehicles + ' vehicles   ' + s.peds + ' people',
          s.bodies + ' bodies   ' + s.colliders + ' colliders',
          s.textures + ' textures   ' + s.geometries + ' geometries',
          heap ? 'JS heap ~' + Math.round(heap.usedJSHeapSize / 1048576) + ' MiB' : '',
        ].join('\n')
      : '')
}
