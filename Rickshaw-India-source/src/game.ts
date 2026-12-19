import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { assets } from './assets'
import { Auto, keys, step } from './driving'
import { Streets } from './world'
import { signage } from './signs'
import { Life } from './cityLife'
import { clamp, pi, district } from './network'
export class Game {
  scene = new T.Scene()
  camera = new T.PerspectiveCamera(62, 1, 0.045, 640)
  renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  sun = new T.DirectionalLight(0xffdfb2, 3.25)
  player!: Auto
  world!: Streets
  life!: Life
  look = 0
  pitch = 0
  zoom = 5.45
  cam = 0
  quality = 2
  resolution = 1
  heading = 0
  raf = 0
  running = false
  fps = 0
  frame = 0
  acc = 0
  time = 0
  frames = 0
  last = 0
  frameMS = 0
  onFrame = (_: Game) => {}
  async init(progress: (x: number) => void) {
    const r = this.renderer,
      s = this.scene
    r.domElement.id = 'game'
    document.body.prepend(r.domElement)
    r.toneMapping = T.ACESFilmicToneMapping
    r.toneMappingExposure = 1
    r.shadowMap.type = T.PCFSoftShadowMap
    await Promise.all([assets(progress), R.init(), signage()])
    const hdr = await new HDRLoader().loadAsync('/assets/sky.hdr')
    hdr.mapping = T.EquirectangularReflectionMapping
    s.environment = hdr
    s.environmentIntensity = 0.37
    s.background = hdr
    s.backgroundIntensity = 1.22
    s.backgroundRotation.y = -1.2
    s.fog = new T.FogExp2(0xf9dfbc, 0.009)
    s.add(this.camera)
    s.add(new T.HemisphereLight(0xfffcf4, 0xedbea0, 1.55), this.sun, this.sun.target)
    this.sun.castShadow = true
    this.sun.shadow.bias = -0.00024
    this.sun.shadow.normalBias = 0.03
    Object.assign(this.sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 140 })
    this.player = new Auto(s)
    this.world = new Streets(s)
    this.life = new Life(s, this.player)
    this.preset(this.quality)
    this.life.spawn(true, this.quality)
    window.addEventListener('resize', this.resize)
    this.player.draw(1)
    this.cameraUpdate(0.01, true)
    this.world.update(this.player, this.camera, this.quality, true)
    r.render(s, this.camera)
  }
  preset(q: number) {
    this.quality = q
    this.renderer.shadowMap.enabled = q !== 0
    const size = [0, 1024, 2048, 4096][q]
    const shadow = this.sun.shadow
    if (shadow.map) {
      shadow.map.dispose()
      shadow.map = null
    }
    shadow.mapSize.set(size, size)
    ;(this.scene.fog as T.FogExp2).density = [0.015, 0.0105, 0.008, 0.0065][q]
    this.resolution = [0.68, 0.85, 1, 1.2][q]
    this.resize()
  }
  resize = () => {
    this.camera.aspect = innerWidth / innerHeight
    this.camera.updateProjectionMatrix()
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5) * this.resolution)
    this.renderer.setSize(innerWidth, innerHeight)
  }
  cameraUpdate(dt: number, snap = false) {
    const cam = this.camera,
      p = this.player,
      pos = p.obj.position
    const a = p.obj.rotation.y - this.heading
    this.heading +=
      Math.atan2(Math.sin(a), Math.cos(a)) * (snap || this.cam === 1 ? 1 : 1 - Math.exp(-dt * 6.8))
    p.driver.visible = this.cam !== 1
    const fov = this.cam === 1 ? 78 : 62
    if (cam.fov !== fov) {
      cam.fov = fov
      cam.updateProjectionMatrix()
    }
    const yaw = this.heading + this.look + (this.cam === 2 ? 0.58 : 0),
      d = this.cam === 2 ? this.zoom * 1.62 : this.zoom
    const f = new T.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw))
    if (this.cam === 1) {
      cam.position.set(0, 1.355, 0.025).applyMatrix4(p.chassis.matrixWorld)
      cam.position.y += Math.sin(p.time * 57) * 0.0015
      cam.rotation.set(this.pitch - 0.205 + p.pitch * 0.67, yaw, p.roll * 0.68, 'YXZ')
    } else {
      const target = pos.clone()
      target.y += 1.18
      let length = d
      for (const b of this.world.nearby) {
        if ((b as { h?: number }).h! < 1.35) continue
        const x = b.x - pos.x,
          z = b.z - pos.z,
          c = Math.cos(b.yaw),
          s = Math.sin(b.yaw)
        const u = x * c - z * s,
          v = x * s + z * c,
          dx = -f.x * c + f.z * s,
          dz = -f.x * s - f.z * c
        const ax = (u - b.w * 0.5) / (dx || 1e-7),
          bx = (u + b.w * 0.5) / (dx || 1e-7),
          az = (v - b.d * 0.5) / (dz || 1e-7),
          bz = (v + b.d * 0.5) / (dz || 1e-7)
        const entry = Math.max(Math.min(ax, bx), Math.min(az, bz))
        if (entry > 0 && entry < Math.min(Math.max(ax, bx), Math.max(az, bz)))
          length = Math.min(length, Math.max(1.72, entry - 0.28))
      }
      const vert = clamp(0.26 - this.pitch + (this.cam === 2 ? 0.06 : 0), 0.035, 1.02)
      cam.position.copy(target).addScaledVector(f, -length * Math.cos(vert))
      cam.position.y += length * Math.sin(vert)
      cam.lookAt(target.addScaledVector(f, this.cam === 2 ? 1.5 : 2.65))
    }
    cam.updateMatrixWorld()
    this.sun.target.position.copy(pos)
    this.sun.position.copy(pos).add(new T.Vector3(-32, 54, -39))
  }
  start() {
    if (this.running) return
    this.running = true
    this.last = performance.now()
    this.time = this.last
    this.frames = 0
    this.raf = requestAnimationFrame(this.loop)
  }
  stop() {
    cancelAnimationFrame(this.raf)
    this.running = false
    keys.clear()
  }
  loop = (now: number) => {
    if (!this.running) return
    const dt = clamp((now - this.last) / 1000, 0, 0.15)
    this.last = now
    this.acc += dt
    while (this.acc >= step) {
      this.life.tick(this.quality)
      this.player.tick()
      this.acc -= step
    }
    this.player.draw(this.acc / step)
    this.player.obj.updateMatrixWorld(true)
    this.cameraUpdate(dt)
    this.world.update(this.player, this.camera, this.quality)
    this.renderer.render(this.scene, this.camera)
    this.frames++
    this.frame++
    if (now - this.time >= 1000) {
      this.frameMS = (now - this.time) / this.frames
      this.fps = Math.round(1000 / this.frameMS)
      this.time = now
      this.frames = 0
      if (this.frame > 80 && this.fps < 36 && this.resolution > 0.61) {
        this.resolution -= 0.07
        this.resize()
      }
      if (this.fps >= 57 && this.resolution < [0.68, 0.85, 1, 1.2][this.quality] - 0.05) {
        this.resolution += 0.04
        this.resize()
      }
    }
    this.onFrame(this)
    this.raf = requestAnimationFrame(this.loop)
  }
  status() {
    const { renderer: r, player: p, world: w, life: l } = this
    return {
      fps: this.fps,
      ms: +this.frameMS.toFixed(2),
      calls: r.info.render.calls,
      triangles: r.info.render.triangles,
      chunks: w.live.size,
      loads: w.loaded,
      unloads: w.unloaded,
      vehicles: l.cars.length,
      peds: l.people.length,
      bodies: p.world.bodies.len(),
      colliders: p.world.colliders.len(),
      geometries: r.info.memory.geometries,
      textures: r.info.memory.textures,
      resolution: this.resolution,
      x: p.pos.x,
      z: p.pos.z,
      kmh: p.speed * 3.6,
      travel: p.travel,
      district: district(p.pos.x, p.pos.z),
      events: l.events,
      simTime: p.time,
    }
  }
}
