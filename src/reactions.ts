import lines from './lines.json'
import type { Pt } from './network'

export type Speaker = 'Driver' | 'Rider' | 'Pedestrian' | 'Owner'
export type Reaction = { speaker: Speaker; clip: string; caption: string; until: number; at: Pt }

export class CrashReactions {
  enabled = true
  current?: Reaction
  onSpeak = (_line: Reaction) => {}
  private next = 0
  private last = new Map<string, string>()

  react(speaker: Speaker, speed: number, at: Pt, time: number, female = false) {
    if (!this.enabled || time < this.next || speed < 0.65) return
    const category = speaker === 'Pedestrian' ? 'p' : 'v'
    const hard = speed >= 5
    const key = category + Number(hard)
    const pool = lines.filter(
      (l) => l.id.startsWith(category) && l.hard === hard && l.id !== this.last.get(key),
    )
    const line = pool[Math.floor(Math.random() * pool.length)]
    this.last.set(key, line.id)
    this.next = time + 4.5
    this.current = {
      speaker,
      clip: line.id + (female ? '-f' : '-m'),
      caption: line.caption,
      until: time + 3.65,
      at: { x: at.x, z: at.z },
    }
    this.onSpeak(this.current)
  }

  clear(time: number) {
    this.current = undefined
    this.next = time + 0.35
  }
}
