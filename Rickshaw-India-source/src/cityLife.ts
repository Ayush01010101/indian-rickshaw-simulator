import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { model, pedestrian, parts, rigs } from './assets'
import {
  roads,
  type Road,
  type Pt,
  pi,
  at,
  project,
  distance,
  clamp,
  green,
  height,
  district,
  maxWidth,
} from './network'
import { type Auto, step } from './driving'

const sizes: Record<string, number[]> = {
  auto12: [1.6, 1.82, 2.76],
  cars46: [0.8, 1.66, 2.12],
  cars4: [2.55, 3.13, 10.9],
  cars55: [2.52, 2.91, 6.84],
  cars28: [1.76, 1.96, 4],
  cars10: [1.71, 1.45, 4.24],
  cars21: [1.91, 2.02, 4.87],
  sedan: [1.79, 1.49, 4.52],
  hatch: [1.69, 1.53, 3.85],
  suv: [1.92, 1.81, 4.68],
  coupe: [1.69, 1.46, 4.15],
}
const rand = Math.random,
  choose = <T>(a: T[]) => a[Math.floor(rand() * a.length)]
const lane = (r: Road, sign: number, offset: number) =>
  sign * (r.h ? -1 : 1) * (r.wide * (r.wide >= 13 ? 0.15 : 0.235) + offset)
const moving = (r: Road, sign: number) => (r.h ? (-sign * pi) / 2 : sign === 1 ? pi : 0)
const bodyHeight = (r: Road, p: Pt) => (r.bridge ? height(p.x, p.z) : 0)
// The four imported pack shells reference a shared axle mesh in their source scene.
// Fit a copy of the imported rickshaw hub and tyre to each wheel well.
let tyre: T.BufferGeometry | undefined
class Driver {
  wheels: T.Mesh[] = []
  obj: T.Group
  w: number
  d: number
  s = 0
  sign = 1
  road = roads[0]
  speed = 0
  yaw = 0
  offset = 0
  target = 0
  wait = 0
  stuck = 0
  horn = 0
  temper = rand()
  goal = 5
  body?: R.RigidBody
  active = false
  constructor(public id: string) {
    const [w, h, d] = sizes[id]
    this.w = w
    this.d = d
    const shell = ['sedan', 'hatch', 'suv', 'coupe'].includes(id)
    this.obj = model(id, w, shell ? h - 0.22 : h, d)
    if (shell) {
      this.obj.children.forEach((c) => (c.position.y = 0.22))
      const part = parts.get('auto12')!.find((p) => p.name === 'part13')!
      if (!tyre) {
        tyre = part.geometry.clone().center()
        tyre.computeBoundingBox()
        const size = tyre.boundingBox!.getSize(new T.Vector3())
        tyre.scale(0.213 / size.x, 0.62 / size.y, 0.62 / size.z)
      }
      for (const x of [-1, 1])
        for (const z of [-1, 1]) {
          const wheel = new T.Mesh(tyre, part.material)
          wheel.position.set(x * (w * 0.5 - 0.095), 0.31, z * d * 0.318)
          wheel.scale.x = -x
          this.obj.add(wheel)
          this.wheels.push(wheel)
        }
    }
    const contact = new T.Mesh(parts.get('contact')![0].geometry, parts.get('contact')![0].material)
    contact.scale.set(w * 1.67, 1, d * 1.4)
    contact.position.y = 0.035
    this.obj.add(contact)
  }
  get p() {
    return this.obj.position
  }
  start(r: Road, t: number, sign: number) {
    this.active = this.obj.visible = true
    this.road = r
    this.s = t
    this.sign = sign
    this.offset = this.target = this.wait = this.stuck = 0
    const p = at(r, t, lane(r, sign, 0))
    this.yaw = moving(r, sign)
    this.speed = 3 + rand() * 3
    this.p.set(p.x, 0.035 + bodyHeight(r, p), p.z)
    this.obj.rotation.y = this.yaw
  }
  advance() {
    const r = this.road,
      n = this.sign > 0 ? r.b : r.a
    const choices = n.links.filter(
      (o) => o !== r && (this.d < 5 || o.wide >= 12) && (!height(n.x, n.z) || o.h === r.h),
    )
    if (!choices.length) {
      this.sign *= -1
      this.s = clamp(this.s, 0, this.road.len)
      this.speed = 1
      return
    }
    const road =
      rand() < 0.66 && choices.some((o) => o.h === r.h) ? choices.find((o) => o.h === r.h)! : choose(choices)
    this.sign = road.a === n ? 1 : -1
    this.s = this.sign > 0 ? 0 : road.len
    this.road = road
    this.target = 0
  }
  update(dt: number, player: Auto) {
    for (const wheel of this.wheels) wheel.rotation.x -= (this.speed * dt) / 0.31
    this.wait -= dt
    this.horn -= dt
    this.speed += clamp((this.wait > 0 ? 0 : this.goal) - this.speed, -7.6 * dt, (1.7 + this.temper) * dt)
    this.stuck = this.speed < 0.25 ? this.stuck + dt : 0
    if (this.stuck > 9 + this.temper * 5 && this.wait < 0) {
      const junction = this.sign > 0 ? this.road.b : this.road.a
      if (!junction.signal || green(junction, this.road.h, player.time)) {
        this.target = this.road.wide >= 13 ? 2.4 : -0.92
        if (distance(player.pos, this.p) > 4) this.goal = 1.85
      }
      if (this.stuck > 23 && distance(player.pos, this.p) > 27) this.active = false
    }
    this.s += this.speed * dt * this.sign
    if (this.s < 0 || this.s > this.road.len) this.advance()
    const r = this.road
    this.offset += clamp(this.target - this.offset, -dt, dt)
    const q = at(
      r,
      this.s,
      lane(r, this.sign, this.offset + Math.sin(this.s * 0.11 + this.temper * 50) * 0.15),
    )
    const a = moving(r, this.sign) - this.yaw
    this.yaw += Math.atan2(Math.sin(a), Math.cos(a)) * Math.min(1, dt * 3.4)
    this.obj.rotation.y = this.yaw
    this.p.x += (q.x - this.p.x) * Math.min(1, dt * 5)
    this.p.z += (q.z - this.p.z) * Math.min(1, dt * 5)
    this.p.y = 0.032 + bodyHeight(r, this.p)
    const near = distance(this.p, player.pos) < 31 && Math.abs(this.p.y - player.pos.y) < 2
    if (near) {
      if (!this.body) {
        this.body = player.world.createRigidBody(
          R.RigidBodyDesc.kinematicPositionBased().setTranslation(this.p.x, 0, this.p.z),
        )
        this.body.userData = this.id
        player.world.createCollider(
          R.ColliderDesc.roundCuboid(this.w * 0.43, 0.6, this.d * 0.45, 0.07).setFriction(0.1),
          this.body,
        )
      }
      this.body.setNextKinematicTranslation({ x: this.p.x, y: 0, z: this.p.z })
      this.body.setNextKinematicRotation(this.obj.quaternion)
    } else this.release(player)
  }
  release(player: Auto) {
    if (this.body) {
      player.world.removeRigidBody(this.body)
      this.body = undefined
    }
  }
}
class Walker {
  rig: ReturnType<typeof pedestrian>
  road = roads[0]
  s = 0
  side = 1
  sign = 1
  speed = 0.81 + rand() * 0.61
  pause = 0
  cross = false
  offset = 1
  timer = 0
  active = false
  next = 2
  talk = false
  touching = false
  constructor(public id: string) {
    this.rig = pedestrian(id)
  }
  get p() {
    return this.rig.obj.position
  }
  start(r: Road, t: number) {
    this.s = t
    this.road = r
    this.active = this.rig.obj.visible = true
    this.touching = false
    this.cross = false
    this.side = choose([-1, 1])
    this.sign = choose([-1, 1])
    this.offset = this.side * (r.wide / 2 + 0.5 + rand() * 0.82)
    const q = at(r, t, this.offset)
    this.p.set(q.x, 0.15, q.z)
    this.next = rand() * 10
    this.pause = rand() < 0.27 ? 5 : 0
  }
  update(dt: number, player: Auto, traffic: Driver[], crowd: Walker[], index: number) {
    const { road: r, rig } = this,
      dist = distance(player.pos, this.p)
    this.timer += dt
    if (this.timer < (dist > 63 ? 0.15 : dist > 30 ? 0.066 : 0.03)) return
    const t = this.timer
    this.timer = 0
    this.next -= t
    this.pause -= t
    const edge = r.wide / 2
    if (this.next < 0 && !this.cross) {
      this.next = 6 + rand() * 16
      if (rand() < 0.21 && r.wide < 13) this.cross = true
      else {
        this.pause = rand() * 5
        this.talk = rand() < 0.35
      }
    }
    if (this.cross && Math.abs(this.offset) > edge - 0.15) {
      if (dist < 6 + Math.abs(player.speed) * 1.4 || traffic.some((v) => distance(v.p, this.p) < 3 + v.speed))
        this.pause = 0.36
    }
    // Test a small foot radius against the oriented chassis separately from the avoidance zone.
    const dx = this.p.x - player.pos.x,
      dz = this.p.z - player.pos.z
    const sin = Math.sin(player.yaw),
      cos = Math.cos(player.yaw)
    const across = Math.max(0, Math.abs(dx * cos - dz * sin) - 0.73)
    const along = Math.max(0, Math.abs(dx * sin + dz * cos) - 1.26)
    const sameLevel = Math.abs(player.pos.y - this.p.y) < 1.2
    const contact = sameLevel && across * across + along * along <= 0.23 ** 2
    if (contact && !this.touching && Math.abs(player.speed) >= 0.65) {
      player.reactions.react(
        'Pedestrian',
        Math.abs(player.speed),
        this.p,
        player.time,
        this.id === 'people10',
      )
      this.talk = true
      this.pause = 1.15
      this.rig.obj.rotation.y = Math.atan2(-dx, -dz)
    }
    this.touching = contact
    if (sameLevel && dist < 2.3) {
      this.pause = Math.max(this.pause, 0.18)
      this.offset = clamp(this.offset + Math.sign(this.offset || 1) * t * 2.5, -edge - 1.35, edge + 1.35)
    }
    const blocked = crowd.some((w, j) => j < index && w.road === r && distance(w.p, this.p) < 0.63)
    if (this.pause <= 0 && !blocked) {
      if (this.cross) {
        this.offset -= this.side * this.speed * t * 1.45
        if (this.offset * this.side < -edge - 0.7) {
          this.side *= -1
          this.cross = false
        }
      } else {
        this.s += this.speed * this.sign * t
        if (this.s < maxWidth(r.a, r.h) + 2) this.sign = 1
        if (this.s > r.len - maxWidth(r.b, r.h) - 2) this.sign = -1
        this.offset += (this.side * (edge + 0.79 + this.speed * 0.2) - this.offset) * t
      }
      const q = at(r, this.s, this.offset)
      this.rig.obj.rotation.y = Math.atan2(q.x - this.p.x, q.z - this.p.z)
      this.p.set(q.x, Math.abs(this.offset) > edge ? 0.16 : 0.04, q.z)
    }
    const action = blocked || this.pause > 0 ? (this.talk ? rig.talk : rig.idle) : rig.walk
    if (!action.isRunning()) {
      rig.mixer.stopAllAction()
      action.reset().play()
    }
    rig.mixer.update(t * this.speed * 0.85)
  }
}
class RoadsideCow {
  obj = new T.Group()
  mixer: T.AnimationMixer
  life = 0
  constructor(scene: T.Scene) {
    const raw = rigs.get('walk20')!
    this.mixer = new T.AnimationMixer(raw.scene)
    this.mixer.clipAction(raw.animations[0]).play()
    this.mixer.update(0.05)
    raw.scene.updateMatrixWorld(true)
    const b = new T.Box3().setFromObject(raw.scene, true),
      scale = 1.37 / (b.max.y - b.min.y)
    const root = new T.Group()
    root.add(raw.scene)
    root.scale.setScalar(scale)
    root.position.set(-(b.max.x + b.min.x) / 2, -b.min.y, -(b.max.z + b.min.z) / 2).multiplyScalar(scale)
    this.obj.add(root)
    scene.add(this.obj)
    this.obj.visible = false
  }
  place(r: Road, s: number) {
    const q = at(r, s, r.wide / 2 + 0.47)
    this.obj.position.set(q.x, r.dirt ? 0.02 : 0.16, q.z)
    this.obj.rotation.y = r.h ? pi / 2 : 0
    this.life = 25
    this.obj.visible = true
  }
  tick(p: Pt) {
    if (!this.obj.visible) return
    this.life -= step
    if (distance(this.obj.position, p) > 150 || (this.life < 0 && distance(this.obj.position, p) > 65))
      this.obj.visible = false
  }
}
// Neighbour lookup uses local cells, independent of the streamed render tiles.
class Neighbours<T> {
  bins = new Map<number, T[]>()
  reset() {
    this.bins.clear()
  }
  add(item: T, p: Pt) {
    const k = Math.floor(p.x / 24) + Math.floor(p.z / 24) * 512
    if (!this.bins.has(k)) this.bins.set(k, [])
    this.bins.get(k)!.push(item)
  }
  *around(p: Pt) {
    const k = Math.floor(p.x / 24) + Math.floor(p.z / 24) * 512
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const items = this.bins.get(k + i + j * 512)
        if (items) yield* items
      }
  }
}
export class Life {
  cow: RoadsideCow
  grid = new Neighbours<Driver>()
  cars: Driver[] = []
  people: Walker[] = []
  pool: Driver[] = []
  waiting: Walker[] = []
  timer = 0
  count = 0
  eventIn = 9
  lastEvent = ''
  events = 0
  lastHorn = -10
  honk = (p: Pt, id: string) => {}
  constructor(
    public scene: T.Scene,
    public player: Auto,
  ) {
    this.cow = new RoadsideCow(scene)
  }
  spawn(initial: boolean, quality: number) {
    const p = this.player.pos,
      area = district(p.x, p.z),
      density = [0.64, 0.84, 1, 1.13][quality]
    const local = roads.filter(
      (r) => r.a.x < p.x + 132 && r.b.x > p.x - 132 && r.a.z < p.z + 132 && r.b.z > p.z - 132,
    )
    const center = local.filter((r) => distance(at(r, clamp(project(r, p), 0, r.len)), p) < 24)
    const points = (r: Road) => {
      const a = clamp(project(r, p), 11, r.len - 11)
      return clamp(a + rand() * 184 - 92, 11, r.len - 11)
    }
    for (
      let n = 0;
      n < (initial ? 260 : 24) && this.cars.length < [32, 39, 22, 23, 29, 13][area] * density;
      n++
    ) {
      const r = choose(center.length && rand() < 0.43 ? center : local)
      if (!r) break
      const s = points(r),
        q = at(r, s),
        d = distance(q, p)
      if (d < (initial ? 13 : 59) || d > 132 || this.cars.some((v) => distance(v.p, q) < 8)) continue
      const id = choose(
        r.wide >= 13
          ? ['cars4', 'cars4', 'suv', 'sedan', 'cars55', 'cars10', 'cars28', 'auto12', 'cars46', 'cars21']
          : ['auto12', 'auto12', 'cars46', 'cars46', 'hatch', 'cars10', 'cars28', 'sedan', 'coupe', 'cars21'],
      )
      const i = this.pool.findIndex((v) => v.id === id)
      let car: Driver
      if (i >= 0) car = this.pool.splice(i, 1)[0]
      else {
        car = new Driver(id)
        this.scene.add(car.obj)
      }
      car.start(r, s, choose([-1, 1]))
      this.cars.push(car)
    }
    for (
      let n = 0;
      n < (initial ? 500 : 33) && this.people.length < [54, 38, 28, 34, 8, 9][area] * density;
      n++
    ) {
      const r = choose(center.length && rand() < 0.43 ? center : local)
      if (!r) break
      const s = points(r),
        d = distance(at(r, s), p)
      if (
        d < (initial ? 4 : 47) ||
        d > 98 ||
        r.bridge ||
        this.people.some((w) => w.road === r && Math.abs(w.s - s) < 1.2)
      )
        continue
      let person = this.waiting.pop()
      if (!person) {
        person = new Walker(choose(['people8', 'people10', 'people4', 'people8']))
        this.scene.add(person.rig.obj)
      }
      person.start(r, s)
      this.people.push(person)
    }
  }
  horn() {
    for (const w of this.people)
      if (distance(w.p, this.player.pos) < 14) {
        w.pause = 0.65
        w.rig.obj.lookAt(this.player.pos.x, w.p.y, this.player.pos.z)
      }
  }
  event() {
    const choices = this.cars.filter(
      (v) =>
        distance(v.p, this.player.pos) > 19 &&
        distance(v.p, this.player.pos) < 86 &&
        v.id !== this.lastEvent &&
        ['cars4', 'cars21', 'auto12', 'cars46'].includes(v.id),
    )
    const v = choose(choices)
    if (!v) return
    this.events++
    if (
      !this.cow.obj.visible &&
      [0, 2, 3, 5].includes(v.road.area) &&
      this.lastEvent !== 'cow' &&
      rand() < 0.34
    ) {
      this.cow.place(v.road, v.s)
      this.lastEvent = 'cow'
      return
    }
    this.lastEvent = v.id
    if (v.id === 'cars46') {
      v.target = -1.18
      v.temper = 0.98
    } else if (v.road.area !== 4) {
      v.wait = 3 + rand() * 6
      v.target = v.road.wide >= 13 ? 2 : 0.38
    }
    if (v.road.area === 0 || v.road.area === 3)
      for (const w of this.people) if (w.road === v.road && Math.abs(w.s - v.s) < 14) w.cross = true
  }
  think(v: Driver) {
    const r = v.road,
      n = v.sign > 0 ? r.b : r.a,
      remaining = (v.sign > 0 ? r.len - v.s : v.s) - v.d / 2
    const a = v.temper
    v.goal = (r.bridge ? 14 : r.wide >= 13 ? 9.8 : r.area === 3 ? 4.5 : 6.3) * (0.76 + a * 0.59)
    if (n.signal && !green(n, r.h, this.player.time) && remaining > 1 && remaining < 19)
      v.goal = Math.min(v.goal, Math.max(0, (remaining - maxWidth(n, r.h) - 2.8) * 0.85))
    const sn = Math.sin(v.yaw),
      cs = Math.cos(v.yaw)
    const avoid = (p: Pt, w: number, d: number, speed: number) => {
      const x = p.x - v.p.x,
        z = p.z - v.p.z,
        along = -sn * x - cs * z
      if (along < 0 || along > 24 || Math.abs(cs * x - sn * z) > (v.w + w) * 0.5 + 0.24) return
      const gap = along - (d + v.d) * 0.5
      if (gap < 2 + v.speed * (1.85 - a * 0.57)) {
        v.goal = Math.min(v.goal, Math.max(0, (gap - 1.35) * 0.86 + speed * 0.44))
        if (gap < 6 && a > 0.58 && remaining > 13 && (r.wide >= 13 || v.w < 1))
          v.target = r.wide >= 13 ? 2.5 : -0.92
        if (gap < 4 && v.horn <= 0 && rand() < 0.05 && this.player.time - this.lastHorn > 0.93) {
          this.honk(v.p, v.id)
          v.horn = 5 + rand() * 8
          this.lastHorn = this.player.time
        }
      }
    }
    if (Math.abs(this.player.pos.y - v.p.y) < 2) avoid(this.player.pos, 1.55, 2.8, 0)
    for (const other of this.grid.around(v.p)) {
      if (other === v || Math.abs(other.p.y - v.p.y) >= 2) continue
      if (other.road.h !== r.h && remaining < 10) {
        // Vehicles already entering a junction have priority over approaching ones.
        const before = distance(other.p, n) - distance(v.p, n)
        if (before > 0.7 || (Math.abs(before) < 0.7 && v.temper > other.temper)) continue
      }
      avoid(other.p, other.w, other.d, other.road.h === r.h ? other.speed : 0)
    }
    if (this.cow.obj.visible) avoid(this.cow.obj.position, 0.88, 1.7, 0)
    for (const w of this.people) if (w.cross) avoid(w.p, 0.5, 0.6, 0)
    if (remaining < 11 || rand() < 0.025) v.target = 0
    if (v.stuck > 3 && v.wait < 0 && remaining >= 11 && r.wide >= 13) v.target = 2.55
  }
  tick(quality: number) {
    this.timer -= step
    this.eventIn -= step
    this.count++
    if (this.eventIn < 0) {
      this.event()
      this.eventIn = 9 + rand() * 15
    }
    if (this.timer <= 0) {
      this.timer = 0.75
      this.cars = this.cars.filter((v) => {
        if (v.active && distance(this.player.pos, v.p) < 157) return true
        v.release(this.player)
        v.obj.visible = false
        this.pool.push(v)
        return false
      })
      this.people = this.people.filter((w) => {
        if (distance(this.player.pos, w.p) < 114) return true
        w.rig.obj.visible = false
        this.waiting.push(w)
        return false
      })
      this.spawn(false, quality)
    }
    this.cow.tick(this.player.pos)
    if (this.count % 3 === 0) {
      this.grid.reset()
      for (const v of this.cars) this.grid.add(v, v.p)
    }
    this.cars.forEach((v, i) => {
      if ((this.count + i) % 6 === 0) this.think(v)
      const stride = distance(v.p, this.player.pos) > 65 ? 4 : 1
      if ((this.count + i) % stride === 0) v.update(step * stride, this.player)
    })
    this.people.forEach((w, i) => w.update(step, this.player, this.cars, this.people, i))
  }
}
