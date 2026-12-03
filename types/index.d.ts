export type RainMode = 'idle' | 'busy' | 'fading'
export type RainLevel = 'auto' | 'loud' | 'off'

declare module 'claude-code' {
  interface PluginState {
    'matrix-rain': {
      mode: Shaped<RainMode>
      level: Shaped<RainLevel>
    }
  }
}
