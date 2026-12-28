import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { TheChessboard, type BoardApi } from 'vue3-chessboard'
import ChessBoard from '../ChessBoard.vue'
import { useRepertoireStore, type RepertoireMove } from '../../stores/repertoire'

// With the real board library, which draws a move only after telling the app about it.
describe('ChessBoard with the real board', () => {
  let wrapper: VueWrapper<InstanceType<typeof ChessBoard>>

  beforeEach(() => {
    vi.useFakeTimers()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    wrapper.unmount()
    vi.useRealTimers()
  })

  /** Train a line up to its last move. */
  async function trainToLastMove(line: string[]): Promise<BoardApi> {
    const store = useRepertoireStore()
    store.repertoire.white = line.reduceRight<RepertoireMove>(
      (node, move) => ({ [move]: node }),
      {},
    )
    store.loadRepertoire = vi.fn().mockResolvedValue(true)
    wrapper = mount(ChessBoard)
    await flushPromises()
    const [[api]] = wrapper.findComponent(TheChessboard).emitted('boardCreated') as [[BoardApi]]
    wrapper.vm.trainLine()
    for (let index = 0; index < line.length - 1; index += 2) {
      api.move(line[index])
      await vi.advanceTimersByTimeAsync(1000)
    }
    return api
  }

  it.each([
    ['a plain move', ['d4', 'd5', 'Qd3'], 'Qd2'],
    ['a capture in passing', ['e4', 'a6', 'e5', 'd5', 'Nf3'], 'exd6'],
    ['a promotion', ['a4', 'b5', 'axb5', 'a6', 'bxa6', 'Bb7', 'axb7', 'Nc6', 'bxa8=Q'], 'bxa8=N'],
  ])('puts the pieces back after %s that is wrong', async (_kind, line, wrong) => {
    const api = await trainToLastMove(line)
    const before = api['board'].getFen()

    expect(api.move(wrong)).toBe(true)
    await vi.advanceTimersByTimeAsync(1000)

    expect(api['board'].getFen()).toBe(before)
    api.move(line[line.length - 1])
    expect(wrapper.vm.isLineCompleted).toBe(true)
  })
})
