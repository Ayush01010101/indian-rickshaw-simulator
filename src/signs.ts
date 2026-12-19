import * as T from 'three'
import { register } from './assets'
export const signs = [
  ['श्री गणेश किराणा', 'SHREE GANESH STORES', '#a12514'],
  ['मुंबई वडापाव', 'MUMBAI VADA PAV', '#dd7813'],
  ['भारत मेडिकल', 'BHARAT MEDICAL & GENERAL', '#087356'],
  ['साई मोबाईल', 'SAI MOBILE REPAIR', '#1847a7'],
  ['महाराष्ट्र गॅरेज', 'MAHARASHTRA GARAGE', '#294364'],
  ['राम श्याम पान भंडार', 'RAM SHYAM PAAN HOUSE', '#8f1511'],
  ['अमृततुल्य चहा', 'AMRUTTULYA TEA HOUSE', '#ce4321'],
  ['जनता वस्त्रालय', 'JANTA TEXTILES', '#941b56'],
  ['ताजी फळे', 'FRESH FRUIT MARKET', '#0e7962'],
  ['न्यू इंडिया बेकरी', 'NEW INDIA BAKERY', '#166592'],
  ['महालक्ष्मी भाजी मंडई', 'MAHALAXMI MARKET', '#bf3518'],
  ['कोकण खानावळ', 'KONKAN DINING HOUSE', '#245241'],
  ['शिवशक्ती ढाबा', 'SHIVSHAKTI DHABA', '#af2d0f'],
  ['बस थांबा', 'BUS STOP', '#ab2616'],
  ['रिक्षा थांबा', 'AUTO STAND', '#181f25'],
  ['दादर   ↑   DADAR', 'EASTERN EXPRESS HIGHWAY', '#166450'],
]
export async function signage() {
  await document.fonts.load('700 60px "Noto Sans Devanagari"', 'भारत')
  const c = document.createElement('canvas')
  c.width = 2048
  c.height = 512
  const ctx = c.getContext('2d')!
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const mat = new T.MeshStandardMaterial({
    map,
    roughness: 0.72,
    side: T.FrontSide,
    emissiveMap: map,
    emissive: 0x555555,
  })
  signs.forEach(([top, sub, color], i) => {
    const x = i % 4,
      y = Math.floor(i / 4)
    ctx.save()
    ctx.translate(x * 512, y * 128)
    ctx.fillStyle = color
    ctx.fillRect(0, 0, 512, 128)
    ctx.strokeStyle = '#ffe5a9'
    ctx.lineWidth = 3
    ctx.strokeRect(5, 5, 502, 118)
    ctx.textAlign = 'center'
    ctx.fillStyle = '#fff7e2'
    ctx.font = '700 57px "Noto Sans Devanagari", sans-serif'
    ctx.fillText(top, 256, 72, 475)
    ctx.fillStyle = '#ffea99'
    ctx.font = 'bold 27px Arial'
    ctx.fillText(sub, 256, 108, 480)
    ctx.restore()
    const geo = new T.PlaneGeometry(1, 1),
      uv = geo.attributes.uv
    for (let j = 0; j < 4; j++)
      uv.setXY(j, (x + 0.005 + uv.getX(j) * 0.99) / 4, 1 - (y + 0.02 + (1 - uv.getY(j)) * 0.96) / 4)
    register('sign' + i, geo, mat)
  })
  const fabric = document.createElement('canvas')
  fabric.width = 256
  fabric.height = 32
  const f = fabric.getContext('2d')!
  f.fillStyle = '#fff'
  f.fillRect(0, 0, 256, 32)
  f.fillStyle = '#aeaca5'
  for (let i = 0; i < 16; i++) f.fillRect(i * 16, 0, 7, 32)
  const shade = new T.CanvasTexture(fabric)
  shade.colorSpace = T.SRGBColorSpace
  register(
    'shade',
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new T.MeshStandardMaterial({ map: shade, side: T.DoubleSide }),
  )
}
