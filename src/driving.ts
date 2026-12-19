import R from '@dimforge/rapier3d-compat'
import * as T from 'three'
import { seatDriver, livery } from './driver'
import { CrashReactions } from './reactions'
import { model, parts } from './assets'
import { clamp, nearest, project, height, pi, type Pt } from './network'
export const step = 1 / 60
import { keys } from './input'
export { keys }
export type Obstacle = Pt & { w: number; d: number; yaw: number; id?: string }
const decay = (v: number, target: number, k: number, dt: number) => target + (v - target) * Math.exp(-k * dt)
export class Auto {
  world = new R.World({ x: 0, y: 0, z: 0 })
  body: R.RigidBody
  reactions = new CrashReactions()
  private events = new R.EventQueue(true)
  fixed = new Map<Obstacle, R.Collider>()
  obj = new T.Group()
  chassis = model('auto12', 1.61, 1.83, 2.78)
  wheels: T.Group[] = []
  driver = seatDriver()
  fork = new T.Group()
  handle = new T.Group()
  speed = 0
  rpm = 1100
  gear = 1
  manual = false
  steer = 0
  roll = 0
  pitch = 0
  bounce = 0
  yaw = 0
  travel = 0
  throttle = 0
  lights = false
  signal = 0
  brake = false
  wheelAngle = 0
  lamp = new T.SpotLight(0xffe7ad, 0, 34, 0.48, 0.5, 1.35)
  lamps: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>[] = []
  pos = new T.Vector3(-2, 0, 71)
  prev = this.pos.clone()
  prevYaw = 0
  onBridge = false
  prevSpeed = 0
  time = 0
  constructor(scene: T.Scene) {
    this.world.timestep = step
    this.body = this.world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(-2, 0, 71)
        .enabledTranslations(true, false, true)
        .enabledRotations(false, true, false)
        .setCcdEnabled(true)
        .setAngularDamping(6),
    )
    this.world.createCollider(
      R.ColliderDesc.roundCuboid(0.64, 0.62, 1.17, 0.09)
        .setMass(385)
        .setFriction(0.35)
        .setRestitution(0.09)
        .setActiveEvents(R.ActiveEvents.COLLISION_EVENTS),
      this.body,
    )
    this.chassis.add(this.driver)
    livery(this.chassis)
    this.obj.add(this.chassis)
    scene.add(this.obj)
    for (const [i, id] of [13, 14, 15].entries()) {
      const tire = this.chassis.getObjectByName('part' + id)!
      const pivot = new T.Group()
      pivot.position.copy(new T.Box3().setFromObject(tire).getCenter(new T.Vector3()))
      this.chassis.add(pivot)
      pivot.attach(tire)
      if (i === 2) {
        this.fork.position.copy(pivot.position)
        this.chassis.add(this.fork)
        this.fork.attach(pivot)
        this.fork.attach(this.chassis.getObjectByName('part10')!)
      }
      this.wheels.push(pivot)
    }
    this.handle.position.set(0, 0.91, -0.45)
    this.chassis.add(this.handle)
    this.handle.attach(this.chassis.getObjectByName('part2')!)
    const plate = document.createElement('canvas')
    plate.width = 512
    plate.height = 120
    const c = plate.getContext('2d')!
    c.fillStyle = '#ffb619'
    c.fillRect(0, 0, 512, 120)
    c.lineWidth = 6
    c.strokeRect(5, 5, 502, 110)
    c.textAlign = 'center'
    c.font = '900 76px Arial'
    c.fillStyle = '#151515'
    c.fillText('MH 01 CV 4729', 256, 87, 475)
    const map = new T.CanvasTexture(plate)
    map.colorSpace = T.SRGBColorSpace
    const tag = new T.Mesh(new T.PlaneGeometry(0.444, 0.185), new T.MeshStandardMaterial({ map }))
    tag.position.set(-0.021, 0.594, 1.361)
    this.chassis.add(tag)
    for (const side of [-1, 1])
      for (const y of [0.49, 0.595]) {
        const m = new T.Mesh(new T.PlaneGeometry(0.125, 0.078), new T.MeshBasicMaterial())
        m.rotation.y = side * 0.5
        m.position.set(side * 0.56, y, 1.18)
        this.chassis.add(m)
        this.lamps.push(m)
      }
    this.lamp.position.set(0, 0.68, -1.26)
    this.lamp.target.position.set(0, -0.5, -10)
    this.chassis.add(this.lamp, this.lamp.target)
    const contact = new T.Mesh(parts.get('contact')![0].geometry, parts.get('contact')![0].material)
    contact.scale.set(2.6, 1, 4.5)
    contact.position.y = 0.045
    this.obj.add(contact)
  }
  sync(items: Obstacle[]) {
    const active = new Set(items)
    for (const [item, c] of this.fixed)
      if (!active.has(item)) {
        this.world.removeCollider(c, true)
        this.fixed.delete(item)
      }
    for (const i of items)
      if (!this.fixed.has(i))
        this.fixed.set(
          i,
          this.world.createCollider(
            R.ColliderDesc.cuboid(i.w / 2, 1, i.d / 2)
              .setTranslation(i.x, 0, i.z)
              .setRotation({ x: 0, y: Math.sin(i.yaw / 2), z: 0, w: Math.cos(i.yaw / 2) }),
          ),
        )
  }
  reset() {
    this.reactions.clear(this.time)
    const { road: r, point: p } = nearest(this.pos)
    const dir = (r.h ? Math.sin(this.yaw) : Math.cos(this.yaw)) >= 0 ? -1 : 1
    p.x += r.h ? 0 : dir * r.wide * 0.22
    p.z += r.h ? -dir * r.wide * 0.22 : 0
    this.yaw = r.h ? (-dir * pi) / 2 : dir < 0 ? 0 : pi
    this.prevYaw = this.yaw
    this.body.setTranslation({ ...p, y: 0 }, true)
    this.body.setRotation({ x: 0, y: Math.sin(this.yaw / 2), z: 0, w: Math.cos(this.yaw / 2) }, true)
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true)
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true)
    this.speed = this.prevSpeed = this.roll = this.pitch = this.steer = 0
    this.gear = 1
    this.pos.set(p.x, 0, p.z)
    this.prev.copy(this.pos)
  }
  tick() {
    this.time += step
    const { road: r, dist } = nearest(this.pos),
      dirt = r.dirt || dist > r.wide / 2,
      hand = keys.has('Space')
    const grip = dirt ? 0.56 : r.broken ? 0.78 : 1
    const v = this.body.linvel(),
      sn = Math.sin(this.yaw),
      cs = Math.cos(this.yaw)
    const speed = -sn * v.x - cs * v.z,
      abs = Math.abs(speed)
    let lat = cs * v.x - sn * v.z
    const gas = keys.has('KeyW'),
      back = keys.has('KeyS'),
      clutch = this.manual && keys.has('KeyC')
    if (!this.manual) {
      if (back && !gas && speed < 0.22) this.gear = -1
      else if (gas && speed > -0.25 && this.gear < 1) this.gear = 1
      else if (this.gear > 0) {
        if (abs > [0, 4.6, 8.4, 12.7, 99][this.gear]) this.gear++
        if (abs < [0, 0, 3.7, 7.3, 11][this.gear]) this.gear--
      }
    }
    const ratio = [0, 1, 0.61, 0.4, 0.29][Math.abs(this.gear)]
    this.throttle = +(this.manual ? gas : this.gear < 0 ? back : gas)
    this.brake =
      hand || keys.has('KeyF') || (this.manual ? back : (back && this.gear > 0) || (gas && this.gear < 0))
    this.rpm = decay(
      this.rpm,
      clutch || !ratio
        ? 1050 + this.throttle * 4100
        : clamp(940 + abs * ratio * 965 + this.throttle * 190, 980, 6400),
      12,
      step,
    )
    const torque = 1 - 0.33 * ((this.rpm - 3400) / 3000) ** 2
    const accel =
      clutch || this.rpm > 6180 ? 0 : this.throttle * Math.sign(this.gear) * ratio * 4.1 * torque * grip
    let u = speed + accel * step
    const drag =
      0.14 +
      0.00295 * abs * abs +
      (dirt ? 0.42 : 0) +
      (this.brake ? (hand ? 8.6 : 6.5) * grip : 0) +
      (!clutch && !this.throttle ? 0.28 : 0)
    u = Math.sign(u) * Math.max(0, Math.abs(u) - drag * step)
    u = clamp(u, -4.6, 17.45)
    this.steer = decay(
      this.steer,
      (+keys.has('KeyA') - +keys.has('KeyD')) * (0.66 / (1 + 0.011 * abs * abs)),
      8,
      step,
    )
    const desired = (Math.tan(this.steer) * u) / 2.01
    const yawRate = clamp(desired, -1.44, 1.44) * (hand ? 1.21 : 1)
    const slip = Math.max(0, Math.abs(desired * u) - 6.9 * grip)
    lat = decay(
      lat,
      clamp(yawRate * abs * (hand ? 0.24 : 0.014 + slip * 0.009), -4, 4),
      grip * (hand ? 3 : 10),
      step,
    )
    this.body.setLinvel({ x: -sn * u + cs * lat, y: 0, z: -cs * u - sn * lat }, true)
    this.body.setAngvel({ x: 0, y: yawRate + (this.body.angvel().y - yawRate) * 0.66, z: 0 }, true)
    const playerHandle = this.body.collider(0).handle
    this.world.step(this.events)
    this.events.drainCollisionEvents((a, b, started) => {
      if (!started || (a !== playerHandle && b !== playerHandle)) return
      const other = this.world.getCollider(a === playerHandle ? b : a)
      const driver = other?.parent()
      if (driver?.isKinematic()) {
        const vel = driver.linvel()
        const impact = Math.hypot(-sn * u + cs * lat - vel.x, -cs * u - sn * lat - vel.z)
        const bike = driver.userData === 'cars46'
        this.reactions.react(bike ? 'Rider' : 'Driver', impact, other.translation(), this.time, bike)
      } else {
        for (const [item, collider] of this.fixed) {
          if (
            collider.handle === other?.handle &&
            ['auto12', 'auto18', 'cars32', 'cars72'].includes(item.id || '')
          ) {
            this.reactions.react('Owner', abs, item, this.time)
            break
          }
        }
      }
    })
    this.prev.copy(this.pos)
    this.prevYaw = this.yaw
    const q = this.body.rotation(),
      angle = 2 * Math.atan2(q.y, q.w)
    this.yaw += Math.atan2(Math.sin(angle - this.yaw), Math.cos(angle - this.yaw))
    const p = this.body.translation()
    if (Math.abs(p.x) > 1980 || Math.abs(p.z) > 1980) {
      this.reset()
      return
    }
    if (Math.abs(p.z + 820) > 12) this.onBridge = false
    else if (Math.abs(p.x) > 568) this.onBridge = true
    else if (r.bridge && Math.abs(p.x) > 540) this.onBridge = true
    const y = this.onBridge ? height(p.x, p.z) : 0
    if (this.pos.y > 1 && !this.onBridge) {
      this.reset()
      return
    }
    this.pos.set(p.x, y, p.z)
    this.travel += Math.abs(u) * step
    this.wheelAngle -= (u * step) / 0.206
    this.roll = decay(
      this.roll,
      -clamp(yawRate * u * 0.014 + Math.sign(yawRate * u) * slip * 0.009, -0.33, 0.33),
      6,
      step,
    )
    const slope = this.onBridge ? (height(p.x - sn, p.z) - height(p.x + sn, p.z)) * 0.5 : 0
    this.pitch = decay(this.pitch, clamp((u - this.prevSpeed) * 0.42, -0.12, 0.08) + slope, 8, step)
    const s = project(r, p)
    const hump = r.area === 2 && Math.abs(s - 18) < 0.9 ? 0.085 * Math.cos((s - 18) * 1.74) : 0
    this.bounce = decay(
      this.bounce,
      hump + Math.sin(this.travel * 4) * (dirt ? 0.026 : r.broken ? 0.016 : 0.003),
      16,
      step,
    )
    this.speed = u
    this.prevSpeed = u
  }
  draw(t: number) {
    this.obj.position.lerpVectors(this.prev, this.pos, t)
    this.obj.rotation.y = this.prevYaw + (this.yaw - this.prevYaw) * t
    this.chassis.rotation.set(this.pitch, 0, this.roll)
    // Three independent contact points compensate suspension heave, pitch and roll.
    for (let i = 0; i < 2; i++) {
      const w = this.wheels[i]
      w.userData.hub ??= w.position.y
      w.position.y =
        w.userData.hub -
        0.021 -
        this.bounce * 0.67 -
        w.position.x * Math.sin(this.roll) * 0.76 +
        w.position.z * Math.sin(this.pitch) * 0.82
    }
    this.fork.userData.hub ??= this.fork.position.y
    this.fork.position.y =
      this.fork.userData.hub - this.bounce * 0.64 + this.fork.position.z * Math.sin(this.pitch) * 0.83
    this.chassis.position.y = this.bounce + 0.012 + Math.sin(this.time * 44) * 0.0016
    for (let i = 0; i < 3; i++) this.wheels[i].rotation.x = this.wheelAngle * (i < 2 ? 1.24 : 1)
    this.handle.rotation.y = this.fork.rotation.y = this.steer
    this.lamp.intensity = this.lights ? 116 : 0
    this.lamps.forEach((m, i) =>
      m.material.color.set(
        i % 2
          ? this.signal === (i > 1 ? 1 : -1) && this.time % 1 < 0.5
            ? 0xffb000
            : 0x7d3c09
          : this.brake
            ? 0xff2211
            : this.lights
              ? 0xd82210
              : 0x720f08,
      ),
    )
  }
}
