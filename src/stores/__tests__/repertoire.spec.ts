import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { Chess } from 'chess.js'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  getMoveKeys,
  REPERTOIRE_STORAGE_KEY,
  useRepertoireStore,
} from '../repertoire'

const starter = {
  white: { e4: { e5: { Nf3: {} } } },
  black: { e4: { c5: { Nf3: {} } } },
}

describe('repertoire store integrity', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    vi.restoreAllMocks()
  })

  it('round-trips valid data through localStorage before fetching defaults', async () => {
    const store = useRepertoireStore()
    expect(store.importRepertoire(starter)).toBe(true)
    expect(store.saveRepertoire()).toBe(true)

    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    setActivePinia(createPinia())
    const loaded = useRepertoireStore()
    await expect(loaded.loadRepertoire()).resolves.toBe(true)

    expect(fetchMock).not.toHaveBeenCalled()
    expect(loaded.repertoire.white.e4).toEqual({ e5: { Nf3: {} } })
    expect(loaded.isLoaded).toBe(true)
    expect(loaded.loading).toBe(false)
    expect(localStorage.getItem(REPERTOIRE_STORAGE_KEY)).toContain('"white"')
  })

  it('preserves an intentionally saved empty repertoire over bundled defaults', async () => {
    const store = useRepertoireStore()
    expect(store.importRepertoire({ white: {}, black: {} })).toBe(true)
    expect(store.saveRepertoire()).toBe(true)

    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    setActivePinia(createPinia())
    const loaded = useRepertoireStore()
    await expect(loaded.loadRepertoire()).resolves.toBe(true)

    expect(loaded.repertoire).toEqual({ white: {}, black: {} })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('accepts every move in the bundled starter repertoire', () => {
    const store = useRepertoireStore()
    const bundled = JSON.parse(readFileSync(resolve(process.cwd(), 'public/repertoire.json'), 'utf8'))
    expect(store.importRepertoire(bundled)).toBe(true)
    expect(store.importError).toBe(null)
  })

  it('rejects corrupt imports without overwriting an existing repertoire', () => {
    const store = useRepertoireStore()
    expect(store.importRepertoire(starter)).toBe(true)
    const before = JSON.stringify(store.repertoire)

    expect(store.importRepertoire({ white: { e4: { definitelyNotSan: {} } }, black: {} })).toBe(false)
    expect(JSON.stringify(store.repertoire)).toBe(before)
    expect(store.importError).toContain('legal SAN')
  })

  it('treats name as metadata rather than a playable move', () => {
    const store = useRepertoireStore()
    expect(store.importRepertoire({
      white: { e4: { name: 'Italian Game' } },
      black: {},
    })).toBe(true)

    expect(getMoveKeys(store.repertoire.white)).toEqual(['e4'])
    store.currentLine = ['e4']
    expect(getMoveKeys(store.currentRepertoire)).toEqual([])
    expect(store.isValidMove('name')).toBe(false)
    expect(store.getRandomOpponentMove()).toBe(null)
  })

  it('keeps transposition indexes separate for each repertoire color', () => {
    const store = useRepertoireStore()
    expect(store.importRepertoire({
      white: {
        Nf3: { Nf6: { g3: { g6: { Bg2: { Bg7: {} } } } } },
        g3: { g6: { Bg2: { Bg7: { Nf3: { Nf6: {} } } } } },
      },
      // This reaches the same board position, but belongs to black's repertoire.
      black: { Nf3: { Nf6: { g3: { g6: { Bg2: { Bg7: {} } } } } } },
    })).toBe(true)

    const game = new Chess()
    for (const move of ['Nf3', 'Nf6', 'g3', 'g6', 'Bg2', 'Bg7']) game.move(move)
    const transposedFen = game.fen()

    store.currentColor = 'white'
    store.currentLine = ['g3', 'g6', 'Bg2', 'Bg7', 'Nf3', 'Nf6']
    expect(store.findTransposition(transposedFen)).toEqual({
      color: 'white',
      path: ['Nf3', 'Nf6', 'g3', 'g6', 'Bg2', 'Bg7'],
    })

    store.currentColor = 'black'
    store.currentLine = []
    expect(store.findTransposition(transposedFen)).toEqual({
      color: 'black',
      path: ['Nf3', 'Nf6', 'g3', 'g6', 'Bg2', 'Bg7'],
    })
  })

  it('keeps a copy of a stored repertoire that it cannot read', async () => {
    localStorage.setItem(REPERTOIRE_STORAGE_KEY, '{"white": {"e4": ')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => starter }))
    const store = useRepertoireStore()
    await store.loadRepertoire()
    store.addMoveToRepertoire([], 'd4')
    expect(localStorage.getItem(`${REPERTOIRE_STORAGE_KEY}-unreadable`)).toBe('{"white": {"e4": ')
  })

  it('reports storage failures without throwing', () => {
    const store = useRepertoireStore()
    expect(store.importRepertoire(starter)).toBe(true)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded')
    })

    expect(store.saveRepertoire()).toBe(false)
    expect(store.saveError).toContain('quota exceeded')
  })
})
