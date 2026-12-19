import type { Item } from './assets'
import { at, chunk, cells, height, maxWidth, pi, seeded, type Road } from './network'
export type Placement = Item & { range: number; solid: boolean; signal?: number; horizontal?: boolean }
const buildings = [
  [35, 3, 38, 35, 16, 15],
  [3, 9, 35, 0, 3, 30],
  [6, 35, 0, 9, 6],
  [38, 15, 12, 16, 38],
  [60, 0, 3, 9],
  [60, 6, 12, 46],
]
const dimensions: Record<number, number[]> = {
  35: [17, 17, 14],
  3: [13, 22, 12],
  0: [25, 17, 10],
  38: [7.5, 8, 8],
  16: [20, 8, 9],
  9: [20, 45, 18],
  15: [10, 7, 6],
  6: [9, 8, 8],
  12: [14, 4.6, 5],
  60: [22, 8, 12],
  30: [25, 48, 22],
  46: [8, 4.5, 6],
  23: [31, 12, 21],
}
const tones = [0xfaf3dc, 0xffd7aa, 0xc3e2de, 0xfffdf5, 0xdcd4b5, 0xf3c5af, 0xffe7c5, 0xb7d2dc, 0xfbdb95]
const colors = [0xc44c2d, 0xe68e24, 0x22736f, 0x247bbc, 0xb3212b, 0x285639, 0xf9b342]

function populate(r: Road, key: number, lod: number, items: Placement[]) {
  const rand = seeded(r.id * 9619 + 723),
    pick = <T>(list: T[]): T => list[Math.floor(rand() * list.length)]
  const half = r.wide / 2,
    angle = r.h ? pi / 2 : 0,
    market = r.area === 0,
    open = r.area === 5
  const start = maxWidth(r.a, r.h),
    end = r.len - maxWidth(r.b, r.h)
  function put(
    id: string,
    t: number,
    off: number,
    w: number,
    h: number,
    d: number,
    y: number,
    yaw = angle,
    tint = 0xffffff,
    range = 145,
    solid = false,
    tilt = 0,
  ) {
    const { x, z } = at(r, t, off)
    if (chunk(x, z) !== key || (lod === 2 && range < 350) || (lod === 1 && range < 150)) return
    const a: Placement = { id, x, z, w, d, h, y, yaw, tint, range, solid, tilt }
    items.push(a)
    return a
  }
  const high = (t: number) => (r.bridge ? height(r.a.x + t, -820) : 0)
  const spacing = r.bridge ? 4 : 28
  for (let i = 0; i < r.len; i += spacing) {
    const len = Math.min(spacing, r.len - i),
      t = i + len * 0.5,
      y = high(t),
      tilt = Math.atan2(high(i) - high(i + len), len)
    put(
      r.dirt ? 'dirt' : 'asphalt',
      t,
      0,
      r.wide,
      1,
      len + 0.04,
      y + (r.h ? 0.013 : 0.006),
      angle,
      r.dirt ? 0xd8a268 : r.broken ? 0xb8c0c8 : 0xf4f6ff,
      410,
      false,
      tilt,
    )
    if (y > 0.1) {
      put('paving', t, 0, 21, 0.58, len + 0.05, y - 0.61, angle, 0x969083, 460, false, tilt)
      for (const side of [-1, 1])
        put('paving', t, side * 10.3, 0.4, 0.91, len + 0.05, y, angle, 0xada99c, 320, true, tilt)
      if (i % 24 === 0 && t > start + 3 && t < end - 3)
        put('paving', t, 0, 6, y - 0.2, 2, 0, angle, 0x9e9485, 420, true)
    }
  }
  if (lod < 2) {
    for (let t = start + 3; t < end - 1; t += 6) {
      if (!r.dirt && r.wide >= 9) {
        for (const side of r.wide > 12 ? [-1, 1] : [0])
          put(
            'paint',
            t,
            side * r.wide * 0.25,
            0.12,
            1,
            2.35,
            high(t) + 0.036,
            angle,
            0xe6dfbe,
            185,
            false,
            (high(t - 1) - high(t + 1)) * 0.5,
          )
      }
      if ((r.broken || market) && rand() < 0.28)
        put(
          'patch',
          t,
          rand() * 5 - 2.5,
          0.45 + rand(),
          1,
          0.55 + rand() * 1.2,
          0.028,
          angle + rand() * 0.5,
          0x302e2a,
          67,
        )
    }
    if (r.area === 2)
      for (let i = -4; i <= 4; i++)
        put('paving', 18, i, 0.97, 0.08, 0.95, 0.014, angle, i % 2 ? 0xfade71 : 0x433f37, 85)
    for (const [n, t] of [
      [r.a, start + 2],
      [r.b, end - 2],
    ] as const)
      if (n.signal) {
        for (let o = -half + 1; o < half; o += 1.15)
          put('paint', t, o, 0.53, 1, 2.8, 0.042, angle, 0xf6f2e9, 148)
        const side = n === r.a ? 1 : -1
        const pos = (r.h ? -side : side) * (half + 0.43)
        put('prop47', t, pos, 0.46, 4.6, 0.45, 0.1, angle + (side > 0 ? 0 : pi), 0xffffff, 142)
        const signal = put(
          'signallight',
          t + side * 0.27,
          pos,
          0.24,
          0.24,
          1,
          4.25,
          angle + (side > 0 ? 0 : pi),
          0xff2200,
          144,
        )
        if (signal) {
          signal.signal = n.index
          signal.horizontal = r.h
        }
      }
  }
  // Keep the random stream for permanent building lots independent of detail levels.
  const sideRand = seeded(194729 * r.id + 31)
  for (const side of [-1, 1]) {
    const face = angle + (side * (r.h ? -1 : 1) > 0 ? -pi / 2 : pi / 2)
    const walk = market ? 3.9 : open ? 2 : 3.1
    const curb = half + walk
    if (lod === 0 && !r.dirt)
      for (let i = start + 4; i < end - 1; i += 24) {
        put('paint', i, side * (half - 0.27), 0.4, 1, 0.78, 0.03, angle, 0x222123, 48)
        for (let j = -3; j <= 3; j++)
          put('paint', i + j * 0.105, side * (half - 0.27), 0.4, 1, 0.04, 0.035, angle, 0x6d6a5d, 35)
      }
    if (!r.dirt && lod < 2 && !r.bridge) {
      for (let t = start; t < end; t += 12) {
        const l = Math.min(end - t, 12),
          m = t + l / 2
        put('sidewalk', m, side * (half + walk / 2), walk, 0.145, l, high(m) - 0.02, angle, 0xb5a895, 250)
        if (r.wide >= 13 || market)
          for (let j = 0; j < l; j += 1.4)
            put(
              'paving',
              t + j + Math.min(0.7, (l - j) * 0.5),
              side * (half + 0.05),
              0.18,
              0.18,
              Math.min(1.42, l - j),
              high(t + j + Math.min(0.7, (l - j) * 0.5)),
              angle,
              Math.round(j / 1.4) % 2 ? 0xffb71b : 0x322f2c,
              98,
            )
      }
    }
    if (r.bridge && lod < 2) {
      for (let i = start; i < end - 1; i += 2)
        put(
          'paving',
          i + 1,
          side * 0.18,
          0.35,
          0.56,
          2,
          high(i + 1),
          angle,
          Math.floor(i / 2) % 2 ? 0xd69f13 : 0x28272a,
          224,
          true,
        )
    }
    let cursor = start + 1
    while (cursor < end - 4) {
      const choice = buildings[r.area]
      let b = choice[Math.floor(sideRand() * choice.length)]
      if (b === 30 && sideRand() > 0.16) b = 3
      if (
        (r.id % 43 === 2 && side === 1 && cursor === start + 1) ||
        (r.a.x === 0 && r.a.z === -96 && !r.h && side === -1 && cursor === start + 1)
      )
        b = 23
      const [width, ht, depth] = dimensions[b]
      const w = Math.min(end - cursor, width * (0.89 + sideRand() * 0.26)),
        t = cursor + w / 2
      const h = ht * (0.85 + sideRand() * 0.33),
        color = tones[Math.floor(sideRand() * tones.length)]
      const gap = open ? 18 + sideRand() * 32 : r.area === 2 ? 3 + sideRand() * 6 : 0.07 + sideRand() * 0.55
      cursor += w + gap
      if (w < 4) break
      put(
        'city' + b,
        t,
        side * (curb + depth / 2),
        w,
        h,
        depth,
        0,
        face,
        color,
        b === 30 ? 165 : Math.min(580, 320 + h * 7),
        true,
      )
      const shop = sideRand() < (market ? 0.98 : r.area === 3 ? 0.8 : r.area === 2 ? 0.17 : open ? 0.23 : 0.5)
      const sign = open ? 12 : (Math.floor(sideRand() * 12) + Math.floor(t / 9) + r.id) % 12,
        shade = colors[Math.floor(sideRand() * colors.length)]
      const tree = sideRand()
      const trim = seeded((r.id * 5891 + Math.floor(cursor * 49)) * side)
      if (h > 6 && b !== 6 && b !== 23 && trim() < 0.61) {
        put(
          'detail0',
          t + w * 0.18,
          side * (curb + depth * 0.34),
          1.48,
          1.89,
          1.48,
          h - 0.15,
          face,
          0xffffff,
          110,
        )
      }
      if (h > 6 && b !== 6 && b !== 23 && trim() < 0.83) {
        for (let k = 0; k < (h > 12 ? 3 : 1); k++)
          put(
            'detail11',
            t - w * 0.28,
            side * (curb - 0.16),
            1.14,
            0.74,
            0.51,
            4.85 + k * 3.27,
            face,
            0xffffff,
            89,
          )
      }
      if (shop && lod === 0 && !r.bridge && (sign === 7 || (market && trim() < 0.24))) {
        put('wire', t, side * (curb - 0.73), 3.68, 0.022, 0.022, 2.49, face)
        for (let k = 0; k < 5; k++)
          put(
            k % 2 ? 'walk37' : 'walk43',
            t + (k - 2) * 0.7,
            side * (curb - 0.73),
            0.64,
            k % 2 ? 1.46 : 0.91,
            0.25,
            k % 2 ? 1.02 : 1.57,
            face,
            colors[Math.floor(trim() * colors.length)],
            49,
          )
      }
      if (shop && market && trim() < 0.14)
        put('detail37', t + w * 0.27, side * (curb - 0.62), 2.46, 1.37, 0.74, 0.15, face, 0xffffff, 33)
      if (tree < (market ? 0.26 : open ? 0.95 : 0.59)) {
        const palm = sideRand() > 0.43
        put(
          palm ? 'prop17' : 'prop6',
          t + w * 0.39,
          side * (half + 1),
          palm ? 5 : 6,
          palm ? 11 + sideRand() * 4 : 6 + sideRand() * 3,
          palm ? 5 : 6,
          0.08,
          tree * 13,
          0xffffff,
          242,
        )
      }
      if (shop && lod === 0 && !r.bridge) {
        const n = Math.max(1, Math.floor(w / 6.4))
        for (let j = 0; j < n; j++) {
          const u = t - w / 2 + (w / n) * (j + 0.5),
            sz = Math.min(6.8, (w / n) * 0.94)
          put('sign' + ((sign + j) % 13), u, side * (curb - 0.31), sz, 1.13, 1, 3.54, face, 0xffffff, 105)
          put(
            'shade',
            u,
            side * (curb - 1.03),
            sz,
            1,
            2.15,
            2.69,
            face,
            j ? pick(colors) : shade,
            100,
            false,
            0.23,
          )
          if (market || r.area === 3 || r.area === 1) {
            put('city12', u, side * (curb + 0.32), sz, 2.97, 1.27, 0.01, face, pick(tones), 105)
          }
        }
      }
    }
    if (lod > 0) continue
    for (let t = start + 7; t < end - 3; t += market ? 8 + rand() * 4 : 14 + rand() * 17) {
      if (r.bridge) break
      const v = rand(),
        station = r.wide >= 13 && t === start + 7 && side === 1
      if (station) {
        put('prop42', t, side * (half + 1.6), 5.3, 2.8, 2.8, 0.13, face, 0xffffff, 129, true)
        put('sign13', t, side * (half + 0.15), 2.1, 0.52, 1, 2.65, face)
      } else if (v < (market ? 0.63 : open ? 0.06 : 0.17)) {
        const id = pick(['shop27', 'detail45', 'shop3', 'shop0'])
        const w = id === 'shop27' ? 3.6 : id === 'detail45' ? 4.6 : 2.1
        put(
          id,
          t,
          side * (half + 2.22),
          w,
          id === 'shop0' ? 3.7 : 2.22,
          1.65,
          0.14,
          face,
          0xffffff,
          id === 'shop0' ? 55 : 85,
          true,
        )
        put('contact', t, side * (half + 2.22), w * 1.55, 1, 3.2, 0.17, face, 0xffffff, 65)
      } else if (v < 0.88 && !open) {
        const id = pick(['cars32', 'auto18', 'cars72', 'cars32'])
        put(
          id,
          t,
          side * (half - 0.25),
          0.78,
          1.23,
          1.91,
          0.035,
          angle + rand() * 0.71 + (side > 0 ? pi : 0),
          pick(tones),
          63,
          true,
        )
        put('contact', t, side * (half - 0.25), 1.9, 1, 3, 0.048, angle, 0xffffff, 60)
      }
    }
    if (r.area === 1 && side === -1 && r.id % 3 === 1) {
      put('sign14', end - 9, side * (half + 0.5), 2.4, 0.62, 1, 2.8, face)
      for (let j = 0; j < 3; j++)
        put(
          'auto12',
          end - 8 - j * 3.4,
          side * (half - 0.94),
          1.6,
          1.82,
          2.77,
          0.04,
          angle + 0.1,
          0xffffff,
          88,
          true,
        )
    }
    if ((market || r.area === 3) && side > 0 && r.id % 3 !== 1) {
      for (let k = 0; k < 2; k++) {
        const t = start + 14 + k * 32
        if (t > end - 4) break
        put('wire', t, 0, half * 2 + 3, 0.021, 0.022, 6.48, angle)
        for (let j = -half - 0.7; j < half + 1; j += 0.61)
          put('pennant', t, j, 0.45, 0.61, 0.45, 6.18, angle, colors[(Math.floor(j + half + 1) + k) % 7], 79)
      }
    }
    if (open) {
      const seed = seeded(r.id * 500 + side)
      for (let t = start + 5; t < end - 6; t += 8 + seed() * 14) {
        const pos = side * (curb + 20 + seed() * 16)
        put(
          seed() > 0.32 ? 'prop6' : 'prop17',
          t,
          pos,
          5 + seed() * 4,
          7 + seed() * 6,
          7,
          0,
          seed() * 6,
          0xffffff,
          237,
        )
      }
    }
    if ((!open || side > 0) && !r.bridge) {
      for (let t = start + 2; t < end; t += 26) {
        put('prop66', t, side * (half + 0.65), 0.52, 8.6, 1.5, high(t), angle, 0xffffff, 141)
        if (t + 26 < end)
          for (let k = 0; k < 3; k++)
            for (let j = 0; j < 6; j++) {
              const sag = (a: number) => 7.9 - 0.7 * Math.sin((pi * a) / 6) - k * 0.31
              put(
                'wire',
                t + ((j + 0.5) * 26) / 6,
                side * (half + 0.61 + k * 0.17),
                0.028,
                0.028,
                4.38,
                (sag(j) + sag(j + 1)) / 2,
                angle,
                0xffffff,
                91,
                false,
                ((sag(j) - sag(j + 1)) * 6) / 26,
              )
            }
      }
    }
    if (r.bridge && side === 1) {
      const offset = Math.min(end - 4, start + 24)
      put('sign15', offset, -4.8, 6, 1.65, 1, high(offset) + 5.8, -angle)
      put('sign15', offset, 4.8, 6, 1.65, 1, high(offset) + 5.8, angle)
      put('paving', offset, 0, 0.19, 6.8, 0.19, high(offset), angle, 0x666a69)
      put('paving', offset, 0, 15.6, 0.14, 0.16, high(offset) + 6.62, angle, 0x666a69)
      for (let i = 0; i < 4; i++)
        put(
          'prop56',
          end - 12 - i * 3,
          half - 1,
          0.64,
          1.1,
          2.55,
          high(end - 12 - i * 3),
          angle,
          0xffffff,
          110,
          true,
        )
    }
  }
}
export function generate(key: number, lod: number) {
  const items: Placement[] = []
  for (const edge of cells.get(key)!.edges) populate(edge, key, lod, items)
  return items
}
