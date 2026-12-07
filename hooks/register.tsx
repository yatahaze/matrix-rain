import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ThemeSetArgs, Timer } from 'claude-code'

import { RAIN_ALT, RAIN_IN, RAIN_OUT } from './scene.js'
import { terminalRain } from './terminal'
import type { RainLevel, RainMode } from '../types'

const PLUGIN = 'matrix-rain'
const SCENE = 'rain'

const mode = atom({ plugin: 'matrix-rain', key: 'mode' } as const, 'idle' as RainMode, {
  shape: 'mode-2',
})
const level = atom({ plugin: 'matrix-rain', key: 'level' } as const, 'auto' as RainLevel, {
  shape: 'level-2',
})

// No blur, and panels well short of opaque, or the glyphs wash out behind them.
const LOOK: ThemeSetArgs = {
  backdrop: { scene: SCENE, glass: { blur: 0, opacity: 0.45 } },
}

const CYCLE: Record<RainLevel, RainLevel> = { auto: 'loud', loud: 'off', off: 'auto' }

const SAYS: Record<RainLevel, string> = {
  auto: 'AUTO, rain while I think and nothing when I am done.',
  loud: 'LOUD, rain all the time.',
  off: 'OFF.',
}

// How long RAIN_OUT takes to reach nothing. The scene has to keep being drawn
// for that long, or there is nothing on screen to fade.
const FADE_MS = 800
let leaving: Timer | undefined

// Hold the scene on screen while it fades, then stop drawing it.
async function fade($: EngineInterface): Promise<void> {
  leaving?.cancel()
  await update($, mode, () => 'fading')
  leaving = $.clock.after(FADE_MS, () => {
    leaving = undefined
    void update($, mode, () => 'idle')
  })
}

export const register: Register = on => {
  terminalRain(on)

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'matrix',
      description: 'Matrix rain backdrop: cycle auto, loud, off',
    })

    if ((await read($, level)) !== 'off') {
      await $.theme.set(LOOK)
    }

    return next(e)
  })

  on('command.run', { command: 'matrix' }, async $ => {
    const wanted = CYCLE[await read($, level)]
    await update($, level, () => wanted)
    const result = wanted === 'off' ? await $.theme.clear() : await $.theme.set(LOOK)
    const trouble = wanted !== 'off' && !result.isDrawn ? ` Nothing draws it: ${result.reason}` : ''

    return { text: `Matrix rain: ${SAYS[wanted]}${trouble} Next /matrix: ${CYCLE[wanted]}.` }
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId !== undefined) {
      return next(e)
    }
    leaving?.cancel()
    leaving = undefined
    await update($, mode, () => 'busy')

    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId !== undefined) {
      return next(e)
    }
    const done = await next(e)
    await fade($)

    return done
  })

  // Stop ends the rain too, or it would keep falling with nothing behind it.
  on('session.stop', async ($, e, next) => {
    await fade($)

    return next(e)
  })

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    if (e.props.plugin !== PLUGIN || e.props.scene !== SCENE) {
      return next(e)
    }

    if (e.surface !== 'desktop' && e.surface !== 'mobile') {
      return next(e)
    }
    const loud = (await read($, level)) === 'loud'
    const now = await read($, mode)

    // Nothing at all between turns, so the rain stopping is the signal.
    if (!loud && now === 'idle') {
      return next(e)
    }
    const going = !loud && now === 'fading'
    const { Svg } = $.ui.resolve(e)

    // isInteractive draws the scene in a live frame, where its CSS animation
    // actually runs. Without it the scene is a flat image that can be frozen at
    // its first frame, which with a fade-in means an invisible backdrop.
    return <Svg source={going ? RAIN_OUT : RAIN_IN} alt={RAIN_ALT} isInteractive />
  })
}
