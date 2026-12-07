import { expect, test } from 'claude-code/testing'

const UNDERLAY = {
  plugin: 'matrix-rain',
  component: 'Underlay',
  requestId: 'site:underlay',
  surface: 'terminal',
} as const

const props = (isWorking: boolean) => ({ columns: 40, rows: 10, isWorking, view: {} })

test('rains in the terminal while a turn runs, and is gone when idle', async ($, on) => {
  on('clock.every', () => ({ value: undefined }))
  on('ui.blit', () => ({ value: {} }))

  const working = await $.ui.mount({ ...UNDERLAY, props: props(true) })
  expect(await working.find({ type: 'Raster', key: 'rain' })).toBeTruthy()
  await working.unmount()

  const idle = await $.ui.mount({ ...UNDERLAY, props: props(false) })
  expect(await idle.find({ type: 'Raster', key: 'rain' })).toBeFalsy()
  await idle.unmount()
})
