export const pi = Math.PI,
  clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(x, b))
export function seeded(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export const districts = [
  'Bhendi Bazaar',
  'Mumbai Main Road',
  'Dadar Gardens',
  'Old City',
  'Eastern Expressway',
  'City Outskirts',
]
export const district = (x: number, z: number) =>
  Math.abs(z + 820) < 125
    ? 4
    : Math.abs(x) > 1410 || Math.abs(z) > 1460
      ? 5
      : z > 510
        ? 2
        : x < -465
          ? 3
          : x > 370 || z < -360
            ? 1
            : 0
export const xs = [
  -1960, -1640, -1390, -1100, -890, -765, -611, -456, -305, -174, -82, 0, 106, 237, 385, 605, 888, 1120, 1375,
  1640, 1960,
]
export const zs = [
  -1960, -1660, -1360, -1100, -820, -580, -355, -187, -96, 0, 116, 250, 394, 526, 715, 922, 1160, 1410, 1670,
  1960,
]
export type Pt = { x: number; z: number }
export const distance = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z)
export type Junction = Pt & { links: Road[]; signal: boolean; index: number }
export type Road = {
  a: Junction
  b: Junction
  len: number
  wide: number
  h: boolean
  id: number
  area: number
  dirt: boolean
  broken: boolean
  bridge: boolean
}
export const roads: Road[] = [],
  nodes: Junction[] = []
export function height(x: number, z: number) {
  if (Math.abs(z + 820) > 12) return 0
  const t = clamp((568 - Math.abs(x)) / 125, 0, 1)
  return 7 * t * t * (3 - 2 * t)
}
for (const [i, x] of xs.entries())
  for (const [j, z] of zs.entries()) {
    const k = nodes.length
    const b: Junction = { x, z, links: [], index: k, signal: false }
    nodes.push(b)
    for (const h of [true, false]) {
      if (h ? !i : !j) continue
      const a = nodes[k - (h ? zs.length : 1)],
        area = district((x + a.x) / 2, (z + a.z) / 2)
      const highway = h && z === -820,
        arterial = h ? [-355, 526, 1160].includes(z) : [-1100, 385, 888].includes(x)
      const dirt = area === 5 && !arterial && (h ? j : i) % 3 === 1
      const edge = i === xs.length - 1 || j === zs.length - 1 || !i || !j
      if (
        !edge &&
        !arterial &&
        !highway &&
        ((!h && i >= 8 && i <= 13 && i !== 11 && (z <= -580 || z >= 715)) ||
          (h && j >= 7 && j <= 11 && j !== 9 && Math.abs(x) > 650))
      )
        continue
      const r: Road = {
        a,
        b,
        len: distance(a, b),
        wide: highway
          ? 21
          : arterial
            ? 16
            : dirt
              ? 6
              : area === 0
                ? 9
                : area === 3
                  ? 7
                  : area === 1
                    ? 13
                    : 9.5,
        h,
        id: roads.length,
        area,
        dirt,
        broken: area === 3 || (area === 0 && j % 3 === 0),
        bridge: highway,
      }
      roads.push(r)
      a.links.push(r)
      b.links.push(r)
    }
  }
for (const n of nodes)
  n.signal = n.links.length >= 3 && n.links.some((r) => r.wide >= 13) && !height(n.x, n.z)
export function at(r: Road, s: number, side = 0): Pt {
  return { x: r.a.x + (r.h ? s : side), z: r.a.z + (r.h ? side : s) }
}
export function project(r: Road, p: Pt) {
  return r.h ? p.x - r.a.x : p.z - r.a.z
}
export function nearest(p: Pt, only?: Road[]) {
  let road = roads[0],
    min = Infinity,
    point = road.a as Pt
  for (const r of only || roads) {
    const q = at(r, clamp(project(r, p), 0, r.len)),
      d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2
    if (d < min) {
      min = d
      road = r
      point = q
    }
  }
  return { road, point, dist: Math.sqrt(min) }
}
export const green = (n: Junction, h: boolean, time: number) =>
  h ? (time + n.index * 1.8) % 21 < 10 : (time + n.index * 1.8) % 21 >= 11
export const maxWidth = (n: Junction, h: boolean) =>
  Math.max(0, ...n.links.filter((r) => h !== r.h).map((r) => r.wide / 2))
export const chunk = (x: number, z: number) => Math.floor(x / 128) + Math.floor(z / 128) * 1000
export const cells = new Map<number, { x: number; z: number; edges: Road[]; nodes: Junction[] }>()
for (let i = -16; i < 16; i++)
  for (let j = -16; j < 16; j++) {
    const x = i * 128 + 64,
      z = j * 128 + 64
    cells.set(chunk(x, z), {
      x,
      z,
      edges: roads.filter(
        (r) => x >= r.a.x - 102 && x <= r.b.x + 102 && z >= r.a.z - 102 && z <= r.b.z + 102,
      ),
      nodes: nodes.filter((n) => chunk(n.x, n.z) === chunk(x, z)),
    })
  }
