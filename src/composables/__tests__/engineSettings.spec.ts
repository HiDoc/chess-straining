import { beforeEach, describe, expect, it } from 'vitest'
import { loadEngineSettings, NO_LIMIT, saveEngineSettings } from '../engineSettings'

describe('engine settings', () => {
  beforeEach(() => localStorage.clear())

  it.each([3000, NO_LIMIT])('remembers what was chosen (%i ms)', (thinkingMs) => {
    saveEngineSettings({ thinkingMs, moves: 3 })
    expect(loadEngineSettings()).toEqual({ thinkingMs, moves: 3 })
  })

  it.each(['', 'null', '{', '[]', '{"thinkingMs":999999,"moves":"3"}'])(
    'uses the defaults for a stored value of %j',
    (stored) => {
      localStorage.setItem('engineSettings', stored)
      expect(loadEngineSettings()).toEqual({ thinkingMs: 500, moves: 1 })
    },
  )
})
