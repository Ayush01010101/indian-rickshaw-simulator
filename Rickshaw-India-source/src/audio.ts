import { district, distance, type Pt, clamp } from './network'
import type { Game } from './game'
import type { Reaction } from './reactions'

type Channel = 'master' | 'engine' | 'effects' | 'ambience'
const random = Math.random
export class Sound {
  context = new AudioContext()
  output = this.context.createGain()
  settings = { master: 72, engine: 65, effects: 65, ambience: 55 }
  motor = this.context.createGain()
  rolling = this.context.createGain()
  air = this.context.createGain()
  crowd = this.context.createGain()
  oscillators: OscillatorNode[] = []
  passing: { osc: OscillatorNode; amp: GainNode; pan: StereoPannerNode }[] = []
  active = 0
  lastGear = 1
  lastHorn = -1
  chirp = 0
  ind = 0
  muted = false
  sample?: AudioBuffer
  private speech?: AudioBufferSourceNode
  private clips = new Map<string, AudioBuffer>()
  constructor(public game: Game) {
    const ctx = this.context
    this.output.connect(ctx.destination)
    for (const group of [this.motor, this.rolling, this.air, this.crowd]) {
      group.gain.value = 0
      group.connect(this.output)
    }
    // Uneven four-stroke pulses, exhaust harmonics and a quieter mechanical whine.
    const shape = ctx.createPeriodicWave(
      new Float32Array(13),
      new Float32Array([0, 1, 0.66, 0.42, 0.8, 0.14, 0.22, 0.46, 0.09, 0.17, 0.26, 0.15, 0.04]),
    )
    for (const k of [1, 2.004, 4.015]) {
      const osc = ctx.createOscillator(),
        vol = ctx.createGain()
      osc.setPeriodicWave(shape)
      vol.gain.value = 0.66 / k
      osc.connect(vol).connect(this.motor)
      osc.start()
      this.oscillators.push(osc)
    }
    const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = random() * 2 - 1
    for (const [group, hz] of [
      [this.rolling, 940],
      [this.air, 340],
      [this.motor, 1250],
    ] as const) {
      const source = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter(),
        level = ctx.createGain()
      source.buffer = noise
      source.loop = true
      filter.type = 'lowpass'
      filter.frequency.value = hz
      level.gain.value = group === this.motor ? 0.18 : 1
      source.connect(filter).connect(level).connect(group)
      source.start()
    }
    for (let i = 0; i < 6; i++) {
      const osc = ctx.createOscillator(),
        amp = ctx.createGain(),
        pan = ctx.createStereoPanner()
      osc.type = 'triangle'
      amp.gain.value = 0
      osc.connect(amp).connect(pan).connect(this.output)
      osc.start()
      this.passing.push({ osc, amp, pan })
    }
    this.load('horn.wav').then((a) => (this.sample = a))
    this.load('market.ogg').then((a) => {
      if (!a) return
      const loop = ctx.createBufferSource()
      loop.buffer = a
      loop.loop = true
      loop.connect(this.crowd)
      loop.start()
    })
    game.life.honk = (p, id) => this.horn(p, id)
    game.player.reactions.onSpeak = (line) => void this.speak(line)
  }
  private async speak(line: Reaction) {
    const player = this.game.player
    const level = this.settings.effects / 100
    if (this.muted || !level || !this.settings.master) return
    const buffer = this.clips.get(line.clip) ?? (await this.load('voices/' + line.clip + '.ogg'))
    if (!buffer) return
    this.clips.set(line.clip, buffer)
    if (!this.game.running || player.reactions.current !== line || player.time > line.until - 2) return
    const ctx = this.context,
      src = ctx.createBufferSource()
    const gain = ctx.createGain(),
      pan = ctx.createStereoPanner()
    pan.pan.value = this.spatial(line.at).pan * 0.78
    gain.gain.value = level * 1.65
    src.buffer = buffer
    src.playbackRate.value = 0.98 + random() * 0.07
    src.connect(gain).connect(pan).connect(this.output)
    this.speech?.stop()
    this.speech = src
    src.onended = () => {
      if (this.speech === src) this.speech = undefined
    }
    src.start()
  }
  async load(path: string) {
    try {
      return await this.context.decodeAudioData(await (await fetch('/assets/' + path)).arrayBuffer())
    } catch {
      console.warn('Audio unavailable', path)
    }
  }
  set(key: Channel, n: number) {
    this.settings[key] = n
  }
  play() {
    void this.context.resume()
  }
  pause() {
    this.speech?.stop()
    void this.context.suspend()
  }
  spatial(p: Pt) {
    const v = this.game.player,
      dx = p.x - v.pos.x,
      dz = p.z - v.pos.z
    const d = Math.hypot(dx, dz)
    return {
      pan: clamp((dx * Math.cos(v.yaw) - dz * Math.sin(v.yaw)) / (d + 2), -1, 1),
      amp: 1 / (1 + (d / 11) ** 1.7),
    }
  }
  tone(hz: number, to: number, length: number, volume: number, side = 0, type: OscillatorType = 'sine') {
    if (this.active >= 15) return
    this.active++
    const ctx = this.context,
      t = ctx.currentTime,
      osc = ctx.createOscillator(),
      gain = ctx.createGain(),
      pan = ctx.createStereoPanner()
    osc.type = type
    osc.frequency.setValueAtTime(hz, t)
    osc.frequency.exponentialRampToValueAtTime(to, t + length)
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(volume, t + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length)
    pan.pan.value = side
    osc.connect(gain).connect(pan).connect(this.output)
    osc.start()
    osc.stop(t + length)
    osc.onended = () => this.active--
  }
  horn(p?: Pt, id = '') {
    const ctx = this.context
    if (this.active >= 12 || (!p && ctx.currentTime - this.lastHorn < 0.18)) return
    if (!p) this.lastHorn = ctx.currentTime
    const { amp, pan } = p ? this.spatial(p) : { amp: 1, pan: 0 }
    const gain = (amp * this.settings.effects) / 100
    if (this.sample && p) {
      const src = ctx.createBufferSource(),
        vol = ctx.createGain(),
        side = ctx.createStereoPanner()
      vol.gain.value = 0.87 * gain
      side.pan.value = pan
      src.buffer = this.sample
      src.playbackRate.value = (id === 'cars4' ? 0.64 : id === 'cars46' ? 1.39 : 0.95) + random() * 0.12
      src.connect(vol).connect(side).connect(this.output)
      src.start(0, random() < 0.5 ? 0.48 : 1.85, 0.5)
      this.active++
      src.onended = () => this.active--
    } else {
      const hz = 418 + random() * 9
      for (const k of [1, 1.24]) this.tone(hz * k, hz * k * 0.99, 0.48, gain * 0.17, pan, 'sawtooth')
    }
  }
  update() {
    const { player: p, life: l } = this.game,
      ctx = this.context,
      t = ctx.currentTime
    const { master, engine, ambience, effects } = this.settings
    const area = district(p.pos.x, p.pos.z),
      speed = Math.abs(p.speed)
    const change = (param: AudioParam, v: number) => param.setTargetAtTime(v, t, 0.055)
    change(this.output.gain, this.muted ? 0 : master / 100)
    change(this.motor.gain, ((0.21 + 0.14 * p.throttle + 0.014 * speed) * engine) / 100)
    this.oscillators.forEach((osc, i) =>
      change(osc.frequency, (p.rpm / 120) * [1, 2.004, 4.015][i] * (1 + 0.012 * Math.sin(t * 25))),
    )
    change(this.rolling.gain, ((0.008 * speed + (p.brake && speed > 1 ? 0.17 : 0)) * engine) / 100)
    change(this.air.gain, ((0.15 + 0.008 * speed) * ambience) / 100)
    change(this.crowd.gain, ([0.45, 0.14, 0.08, 0.28, 0, 0.02][area] * ambience) / 100)
    if (this.lastGear !== p.gear) {
      this.tone(145, 45, 0.13, engine * 0.0018, 0, 'triangle')
      this.lastGear = p.gear
    }
    if (p.signal && Math.floor(t * 2) !== this.ind) {
      this.ind = Math.floor(t * 2)
      this.tone(this.ind % 2 ? 950 : 780, 210, 0.052, 0.0006 * effects)
    }
    if (t > this.chirp) {
      this.chirp = t + 1.8 + random() * 7
      if (area === 4) this.tone(140, 70, 0.26, ambience * 0.0006, -0.5, 'square')
      if (area === 2 || area === 5 || area === 0)
        this.tone(2200 + random() * 800, 3800, 0.18 + random() * 0.14, ambience * 0.00032, random() * 2 - 1)
    }
    const cars = l.cars.slice().sort((a, b) => distance(a.p, p.pos) - distance(b.p, p.pos))
    this.passing.forEach(({ osc, amp, pan }, i) => {
      const v = cars[i]
      if (!v) {
        change(amp.gain, 0)
        return
      }
      const a = this.spatial(v.p)
      change(amp.gain, 0.00086 * a.amp * effects)
      change(pan.pan, a.pan)
      change(osc.frequency, (v.id === 'cars46' ? 125 : v.id === 'cars4' ? 49 : 74) + v.speed * 6)
    })
  }
}
