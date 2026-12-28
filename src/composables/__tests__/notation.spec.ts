import { describe, expect, it } from 'vitest'
import { numberedMoves } from '../notation'

describe('numberedMoves', () => {
  it.each([
    [['e4', 'e5', 'Nf3'], 0, '1. e4 e5 2. Nf3'],
    [['e5', 'Nf3'], 1, '1… e5 2. Nf3'],
    [[], 0, ''],
  ])('numbers %j from ply %i', (moves, firstPly, text) => {
    expect(numberedMoves(moves, firstPly)).toBe(text)
  })
})
