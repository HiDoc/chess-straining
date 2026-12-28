import { beforeEach, describe, expect, it } from 'vitest'
import { loadEngineSettings, saveEngineSettings } from '../engineSettings'

describe('engine settings', () => {
  beforeEach(() => localStorage.clear())

  it('remembers what was chosen', () => {
    saveEngineSettings({ thinkingMs: 3000, moves: 3 })
    expect(loadEngineSettings()).toEqual({ thinkingMs: 3000, moves: 3 })
  })

  it.each(['', 'null', '{', '[]', '{"thinkingMs":999999,"moves":"3"}'])(
    'uses the defaults for a stored value of %j',
    (stored) => {
      localStorage.setItem('engineSettings', stored)
      expect(loadEngineSettings()).toEqual({ thinkingMs: 500, moves: 1 })
    },
  )
})
