import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useLibraryStore } from '../library'
import { useRepertoireStore } from '../repertoire'
import { useTrainingDraw } from '../trainingDraw'

const OLD = { white: { e4: { e5: {} }, d4: {} }, black: { e4: { c5: {} } } }
const BUNDLED = { white: { c4: {} }, black: {} }
const ONE = { white: { e4: {} }, black: {} }
const TWO = { white: {}, black: { d4: {} } }

describe('library', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => BUNDLED }))
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  /** What a user sees after opening the app again. */
  async function start() {
    setActivePinia(createPinia())
    const store = useRepertoireStore()
    await store.loadRepertoire()
    return { store, library: useLibraryStore() }
  }
  const names = (library: ReturnType<typeof useLibraryStore>) =>
    library.entries.map(({ name }) => name)
  function fillStorage() {
    return vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded')
    })
  }

  describe('from the version with one repertoire', () => {
    it.each(['chess-repertoire', 'chess-training-repertoire'])('takes over %s', async (key) => {
      localStorage.setItem(key, JSON.stringify(OLD))
      localStorage.setItem('training-excluded-lines', '{"white":["d4"],"black":[]}')
      const { store, library } = await start()
      expect(store.repertoire).toEqual(OLD)
      expect(names(library)).toEqual(['My repertoire'])
      expect(useTrainingDraw().remaining).toEqual([['e4', 'e5']])
      expect(localStorage.getItem(key)).toBe(JSON.stringify(OLD))
    })

    it('does so only once', async () => {
      localStorage.setItem('chess-repertoire', JSON.stringify(OLD))
      const { store } = await start()
      store.addMoveToRepertoire([], 'c4')
      const again = await start()
      expect(names(again.library)).toEqual(['My repertoire'])
      expect(Object.keys(again.store.repertoire.white)).toEqual(['e4', 'd4', 'c4'])
    })

    it('shows it even when there is no room to copy it, and tries again later', async () => {
      localStorage.setItem('chess-repertoire', JSON.stringify(OLD))
      const full = fillStorage()
      expect((await start()).store.repertoire).toEqual(OLD)
      full.mockRestore()
      const { store, library } = await start()
      expect(store.repertoire).toEqual(OLD)
      expect(names(library)).toEqual(['My repertoire'])
    })
  })

  it('starts a new user with the bundled repertoire', async () => {
    const { store, library } = await start()
    expect(store.repertoire).toEqual(BUNDLED)
    expect(names(library)).toEqual(['Starter repertoire'])
    expect(library.openId).not.toBe('')
  })

  it('saves only the open repertoire, and opens it again at the next start', async () => {
    const { store, library } = await start()
    const [one, two] = [library.add('One', ONE), library.add('Two', TWO)]
    store.openRepertoire(two)
    store.addMoveToRepertoire(['d4'], 'd5')
    expect(library.read(one)).toEqual(ONE)

    const again = await start()
    expect(again.library.openId).toBe(two)
    expect(again.store.repertoire).toEqual({ white: {}, black: { d4: { d5: {} } } })
  })

  it('opens at the first position, on the side that has lines', async () => {
    const { store, library } = await start()
    store.navigateToPosition(['c4'], 'white')
    store.openRepertoire(library.add('Two', TWO))
    expect(store.currentLine).toEqual([])
    expect(store.currentColor).toBe('black')
    expect((await start()).store.currentColor).toBe('black')
  })

  it('opens on the side of White when both sides have lines', async () => {
    const { store, library } = await start()
    store.openRepertoire(library.add('Two', TWO))
    store.openRepertoire(library.add('Both', { white: { e4: {} }, black: { d4: {} } }))
    expect(store.currentColor).toBe('white')
  })

  it('changes nothing when a repertoire cannot be read', async () => {
    localStorage.setItem('repertoire:broken', '{"name":"Broken","white":{"e5":{}},"black":{}}')
    const { store, library } = await start()
    const id = library.add('One', ONE)
    store.openRepertoire(id)
    expect(() => store.openRepertoire('broken')).toThrow('not legal SAN')
    expect(library.openId).toBe(id)
    expect(store.repertoire).toEqual(ONE)
  })

  it('keeps what another tab saved', async () => {
    const { store, library } = await start()
    const id = library.add('One', ONE)
    localStorage.setItem('repertoire:other', JSON.stringify({ name: 'Other', ...TWO }))
    localStorage.setItem(`repertoire:${id}`, JSON.stringify({ name: 'Renamed', ...ONE }))
    library.setOpen(id)
    store.importRepertoire(ONE)
    store.addMoveToRepertoire([], 'd4')
    expect(names(library)).toEqual(['Other', 'Renamed', 'Starter repertoire'])
  })
})
