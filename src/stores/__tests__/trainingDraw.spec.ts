import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useRepertoireStore } from '../repertoire'
import { excludedLinesKey, useLibraryStore } from '../library'
import { useTrainingDraw } from '../trainingDraw'

const WHITE = { e4: { e5: { Nf3: {} }, c5: {} }, d4: {} }

describe('useTrainingDraw', () => {
  beforeEach(() => {
    localStorage.clear()
    open()
  })

  function open() {
    setActivePinia(createPinia())
    useRepertoireStore().importRepertoire({ white: WHITE, black: { d4: { d5: {} } } })
  }

  const left = () => useTrainingDraw().remaining.map((line) => line.join(' '))

  it('draws every line that is left, and nothing else', () => {
    const draw = useTrainingDraw()
    draw.exclude(['e4', 'c5'])
    const drawn = new Set(Array.from({ length: 200 }, () => draw.pick()?.line.join(' ')))
    expect([...drawn].sort()).toEqual(['d4', 'e4 e5 Nf3'])
  })

  it('does not draw the same line twice in a row when there is another', () => {
    const draw = useTrainingDraw()
    draw.exclude(['d4'])
    const previous = { repertoire: '', color: 'white', line: ['e4', 'c5'] } as const
    const pick = () => draw.pick({ ...previous, line: [...previous.line] })?.line
    for (let time = 0; time < 50; time += 1) expect(pick()).toEqual(['e4', 'e5', 'Nf3'])
    draw.exclude(['e4', 'e5', 'Nf3'])
    expect(pick()).toEqual(['e4', 'c5'])
    draw.exclude(['e4', 'c5'])
    expect(draw.pick()).toBe(null)
  })

  it('remembers excluded lines per color, and leaves the repertoire alone', () => {
    useTrainingDraw().exclude(['d4'])
    open()
    expect(left()).toEqual(['e4 e5 Nf3', 'e4 c5'])
    useRepertoireStore().startNewSession('black')
    expect(left()).toEqual(['d4 d5'])
    expect(useRepertoireStore().repertoire.white).toEqual(WHITE)
  })

  it('remembers excluded lines for each repertoire', () => {
    const library = useLibraryStore()
    const store = useRepertoireStore()
    const data = { white: WHITE, black: {} }
    const [first, second] = [library.add('First', data), library.add('Second', data)]
    store.openRepertoire(first)
    useTrainingDraw().exclude(['d4'])
    store.openRepertoire(second)
    expect(left()).toContain('d4')
    store.openRepertoire(first)
    expect(left()).not.toContain('d4')
    useTrainingDraw().forget(first)
    expect(left()).toContain('d4')
  })

  it('keeps to a branch, and restarts only that branch', () => {
    const draw = useTrainingDraw()
    draw.exclude(['d4'])
    draw.branch = ['e4']
    draw.exclude(['e4', 'c5'])
    expect(left()).toEqual(['e4 e5 Nf3'])
    draw.restart()
    expect(left()).toEqual(['e4 e5 Nf3', 'e4 c5'])
    draw.branch = []
    expect(left()).not.toContain('d4')
  })

  it.each(['{', '[]', '{"white":3}', '{"white":[1,null]}'])('survives stored %s', (stored) => {
    localStorage.setItem(excludedLinesKey(''), stored)
    open()
    expect(left()).toHaveLength(3)
  })
})
