import { atom, read } from 'claude-code'
import type { Register } from 'claude-code'

import type { RainLevel } from '../types'

// The terminal has no backdrop to draw an SVG on, so its rain is cells: a
// Raster under the fullscreen interface, repainted on a timer.

// CP437's top half, the bit that reads as DOS, plus digits. All width-1:
// katakana would take two cells each.
const GLYPHS = [...'αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°√ⁿ²■¥ƒ0123456789'].map(c => c.codePointAt(0)!)

// The VGA greens and gray, dimmed so text over it still reads. Three steps
// and no blending: DOS had sixteen colors, not gradients.
const HEAD = 0x2a7f2a // 0x55ff55 at half
const BODY = 0x005500 // 0x00aa00 at half
const TAIL = 0x1c1c1c // 0x555555 at a third
const DEFAULT = 0x01000000

const TICK_MS = 90
const SPAWN = 0.012 // chance per idle column per tick: keeps it sparse

type Drop = { y: number; speed: number }

// The same value /matrix cycles in register.tsx. Declared again because the
// engine wants an atom written in the file that reads it.
const level = atom({ plugin: 'matrix-rain', key: 'level' } as const, 'auto' as RainLevel, {
  shape: 'level-2',
})

export function terminalRain(on: Parameters<Register>[0]): void {
  let cols = 0
  let rows = 0
  let heat = new Float32Array(0) // 1 at a drop's head, fading to 0
  let glyph = new Uint32Array(0)
  let drops: (Drop | null)[] = []
  let stop: (() => void) | null = null

  const reset = (c: number, r: number) => {
    cols = c
    rows = r
    heat = new Float32Array(c * r)
    glyph = new Uint32Array(c * r)
    drops = Array.from({ length: c }, () => null)
  }

  const pick = () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)]!

  const step = () => {
    for (let i = 0; i < heat.length; i++) {
      heat[i] = heat[i]! * 0.86
    }
    for (let x = 0; x < cols; x++) {
      const drop = drops[x]
      if (!drop) {
        if (Math.random() < SPAWN) {
          drops[x] = { y: -Math.random() * rows * 0.5, speed: 0.25 + Math.random() * 0.45 }
        }
        continue
      }
      drop.y += drop.speed
      const y = Math.floor(drop.y)
      if (y >= rows) {
        drops[x] = null
      } else if (y >= 0) {
        const i = y * cols + x
        heat[i] = 1
        glyph[i] = pick()
      }
    }
  }

  const frame = () => {
    const words = new Uint32Array(cols * rows * 3)
    for (let i = 0; i < heat.length; i++) {
      const h = heat[i]!
      const color = h > 0.9 ? HEAD : h > 0.35 ? BODY : h > 0.12 ? TAIL : -1
      words[i * 3] = color < 0 ? 0x20 : glyph[i]!
      words[i * 3 + 1] = color < 0 ? DEFAULT : color
      words[i * 3 + 2] = DEFAULT
    }
    // toBase64 is in the runtime, not yet in TypeScript's default lib
    return (new Uint8Array(words.buffer) as Uint8Array & { toBase64(): string }).toBase64()
  }

  on('ui.render', { component: 'Underlay' }, async ($, e, next) => {
    const wanted = await read($, level)
    const raining = wanted === 'loud' || (wanted === 'auto' && e.props.isWorking)
    if (e.surface !== 'terminal' || !raining) {
      stop?.()
      stop = null
      return next(e)
    }

    if (e.props.columns !== cols || e.props.rows !== rows) {
      reset(e.props.columns, e.props.rows)
    }
    if (stop === null) {
      const timer = $.clock.every(TICK_MS, () => {
        step()
        void $.ui.blit({ requestId: e.requestId, key: 'rain', cells: frame() })
      })
      stop = () => timer.cancel()
    }

    const { Raster } = $.ui.resolve(e)
    return Raster({ key: 'rain', columns: cols, rows, cells: frame() })
  })
}
