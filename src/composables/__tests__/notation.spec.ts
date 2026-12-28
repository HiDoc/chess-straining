import { afterEach, describe, expect, it } from 'vitest'
import { displayMove, numberedMoves, readMove, setFrenchNotation } from '../notation'

afterEach(() => setFrenchNotation(false))

describe('numberedMoves', () => {
  it.each([
    [['e4', 'e5', 'Nf3'], 0, '1. e4 e5 2. Nf3'],
    [['e5', 'Nf3'], 1, '1… e5 2. Nf3'],
    [[], 0, ''],
  ])('numbers %j from ply %i', (moves, firstPly, text) => {
    expect(numberedMoves(moves, firstPly)).toBe(text)
  })
})

describe('French notation', () => {
  it.each([
    ['Nf3', 'Cf3'],
    ['Bxb5+', 'Fxb5+'],
    ['Rad1', 'Tad1'],
    ['Qh4#', 'Dh4#'],
    ['Kf1', 'Rf1'],
    ['bxa8=Q', 'bxa8=D'],
    ['O-O-O', 'O-O-O'],
    ['b4', 'b4'],
  ])('shows %s as %s, and reads it back', (english, french) => {
    expect(displayMove(english)).toBe(english)
    expect(readMove(english)).toBe(english)
    setFrenchNotation(true)
    expect(displayMove(english)).toBe(french)
    expect(readMove(french)).toBe(english)
  })

  it('is used in numbered moves, and remembered', () => {
    setFrenchNotation(true)
    expect(numberedMoves(['Nf3', 'Nc6'])).toBe('1. Cf3 Cc6')
    expect(localStorage.getItem('notation')).toBe('french')
  })
})
