import * as T from 'three'
import { Batches, register } from './assets'
import { type Obstacle, type Auto } from './driving'
import { cells, distance, green, nodes, pi } from './network'
import { generate, type Placement } from './lots'
const levelRange = [130, 185, 240, 310]
export class Streets {
  live = new Map<number, { lod: number; items: Placement[] }>()
  batches: Batches
  nearby: Obstacle[] = []
  loaded = 0
  unloaded = 0
  worker: Worker | undefined
  pending = new Map<number, number>()
  dirty = false
  prev = new T.Vector3(9999, 0, 9999)
  dir = new T.Vector3()
  constructor(scene: T.Scene) {
    this.batches = new Batches(scene)
    if (typeof Worker !== 'undefined') {
      this.worker = new Worker(new URL('./stream.worker.ts', import.meta.url), { type: 'module' })
      this.worker.onmessage = ({ data: { key, lod, items } }) => {
        if (this.pending.get(key) !== lod) return
        this.pending.delete(key)
        this.live.set(key, { lod, items })
        this.loaded++
        this.dirty = true
      }
      this.worker.onerror = () => {
        this.worker?.terminate()
        this.worker = undefined
        this.pending.clear()
      }
    }
    const tex = (id: string) => {
      const t = new T.TextureLoader().load('/assets/' + id + '.jpg')
      t.wrapS = t.wrapT = T.RepeatWrapping
      t.repeat.set(1.4, 3.6)
      t.anisotropy = 6
      return t
    }
    const map = tex('asphalt'),
      normalMap = tex('normal')
    map.colorSpace = T.SRGBColorSpace
    const concrete = tex('concrete')
    concrete.colorSpace = T.SRGBColorSpace
    concrete.repeat.set(1, 3)
    register(
      'sidewalk',
      new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
      new T.MeshStandardMaterial({ map: concrete, color: new T.Color(1.8, 1.8, 1.8), roughness: 1 }),
    )
    const plane = new T.PlaneGeometry(1, 1).rotateX(-pi / 2)
    register(
      'asphalt',
      plane,
      new T.MeshStandardMaterial({
        map,
        color: new T.Color(2.2, 2.3, 2.45),
        normalMap,
        normalScale: new T.Vector2(0.45, 0.45),
        roughness: 0.85,
      }),
    )
    const soil = tex('dry_ground_rocks')
    soil.colorSpace = T.SRGBColorSpace
    register(
      'dirt',
      plane,
      new T.MeshStandardMaterial({ map: soil, color: new T.Color(1.35, 1.34, 1.35), roughness: 1 }),
    )
    const flag = new T.BufferGeometry()
    flag.setAttribute(
      'position',
      new T.Float32BufferAttribute([-0.5, 0.5, 0, 0.5, 0.5, 0, 0.1, -0.5, 0.32], 3),
    )
    flag.computeVertexNormals()
    register('pennant', flag, new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 1 }))
    const patch = new T.CircleGeometry(0.5, 27).rotateX(-pi / 2)
    const v = patch.attributes.position
    for (let i = 1; i < v.count; i++) {
      const k = 0.68 + 0.27 * Math.sin(i * 23) ** 2
      v.setXYZ(i, v.getX(i) * k, 0, v.getZ(i) * k)
    }
    register('patch', patch, new T.MeshStandardMaterial({ roughness: 1, transparent: true, opacity: 0.53 }))
    register('signallight', new T.CircleGeometry(0.5, 12), new T.MeshBasicMaterial())
    const grass = tex('aerial_grass_rock')
    grass.colorSpace = T.SRGBColorSpace
    grass.repeat.set(240, 240)
    const ground = new T.Mesh(
      new T.PlaneGeometry(4500, 4500).rotateX(-pi / 2),
      new T.MeshStandardMaterial({ map: grass, roughness: 1 }),
    )
    ground.position.y = -0.015
    ground.receiveShadow = true
    scene.add(ground)
  }
  update(player: Auto, camera: T.PerspectiveCamera, quality: number, initial = false) {
    const pos = player.pos,
      dir = camera.getWorldDirection(new T.Vector3())
    const radius = levelRange[quality],
      focus = {
        x: pos.x - Math.sin(player.yaw) * player.speed * 2,
        z: pos.z - Math.cos(player.yaw) * player.speed * 2,
      }
    let budget = initial ? 24 : 2,
      changed = this.dirty
    this.dirty = false
    const queue: { key: number; d: number; lod: number }[] = []
    for (const [key, c] of cells) {
      const d = distance(c, focus),
        prev = this.live.get(key)
      if (d > radius * 1.8 + 165) {
        this.pending.delete(key)
        if (this.live.delete(key)) {
          this.unloaded++
          changed = true
        }
        continue
      }
      if (d > radius * 1.8 + 92) continue
      const lod = d < (prev?.lod === 0 ? 218 : 195) ? 0 : d < (prev?.lod === 1 ? 374 : 350) ? 1 : 2
      if (this.pending.get(key) !== lod) this.pending.delete(key)
      if (prev?.lod !== lod) queue.push({ key, d, lod })
    }
    queue.sort((a, b) => a.d - b.d)
    for (const { key, d, lod } of queue) {
      // Generate essential road and collision data immediately. Prefetch the rest off-thread.
      if (!initial && d > 145 && this.worker) {
        if (!this.pending.has(key) && this.pending.size < 8) {
          this.pending.set(key, lod)
          this.worker.postMessage({ key, lod })
        }
        continue
      }
      if (budget-- <= 0 && d > 145) break
      this.pending.delete(key)
      const items = generate(key, lod)
      this.live.set(key, { lod, items })
      this.loaded++
      changed = true
    }
    if (
      !changed &&
      this.prev.distanceTo(pos) < 1.25 &&
      this.dir.dot(dir) > 0.997 &&
      Math.floor(player.time * 60) % 15 !== 0
    )
      return
    this.prev.copy(pos)
    this.dir.copy(dir)
    const view = new T.Frustum().setFromProjectionMatrix(
      new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    )
    const sphere = new T.Sphere()
    this.batches.begin()
    this.nearby = []
    for (const { items } of this.live.values())
      for (const i of items) {
        const dx = i.x - pos.x,
          dz = i.z - pos.z,
          dist = dx * dx + dz * dz,
          range = Math.min(i.range, radius * (i.range >= 330 ? 1.55 : 1))
        if (dist > range * range) continue
        if (i.solid && dist < 1600 && Math.abs(i.y - pos.y) < 3) this.nearby.push(i)
        if (dist > 165 * 165 && i.id.startsWith('city') && i.h < 13) continue
        if (dist > 115 * 115 && i.id === 'city30') continue
        const near = dist < 33 * 33
        sphere.center.set(i.x, i.y + i.h * 0.5, i.z)
        sphere.radius = 3 + Math.max(i.w, i.h, i.d) * 0.85
        if (!near && !view.intersectsSphere(sphere)) continue
        if (i.signal !== undefined)
          i.tint = green(nodes[i.signal], i.horizontal!, player.time) ? 0x36ff42 : 0xff2010
        this.batches.put(
          dist > 127 * 127 && i.id.startsWith('city') ? { ...i, id: 'city3' } : i,
          near &&
            quality > 0 &&
            i.h > 0.42 &&
            i.id !== 'wire' &&
            !['paint', 'contact', 'asphalt', 'dirt'].includes(i.id),
        )
      }
    this.batches.end()
    player.sync(this.nearby)
  }
}
