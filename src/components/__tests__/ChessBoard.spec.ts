import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import ChessBoard from '../ChessBoard.vue'
import { useRepertoireStore, type RepertoireMove } from '../../stores/repertoire'

vi.mock('vue3-chessboard', () => ({
  TheChessboard: {
    name: 'TheChessboard',
    template: '<div class="mock-chessboard"></div>',
    props: ['boardConfig', 'reactiveConfig'],
    emits: ['board-created', 'move'],
  },
}))

describe('ChessBoard mode and session behavior', () => {
  let wrapper: VueWrapper<InstanceType<typeof ChessBoard>>
  let store: ReturnType<typeof useRepertoireStore>

  beforeEach(async () => {
    vi.useFakeTimers()
    setActivePinia(createPinia())
    store = useRepertoireStore()
    store.repertoire.white = {
      e4: { e5: { Nf3: { Nc6: {} } }, c5: {} },
      d4: {},
    }
    store.repertoire.black = { e4: { e5: {} } }
    store.loadRepertoire = vi.fn().mockResolvedValue(true)
    wrapper = mount(ChessBoard, {
      global: { stubs: { LineCompletePopup: true, TranspositionPopup: true } },
    })
    await flushPromises()
  })

  afterEach(() => {
    wrapper.unmount()
    vi.useRealTimers()
  })

  function board() {
    return wrapper.findComponent({ name: 'TheChessboard' })
  }

  it('starts in read-only replay with a deterministic complete line', () => {
    expect(wrapper.vm.mode).toBe('replay')
    expect(wrapper.vm.replayLine).toEqual(['e4', 'e5', 'Nf3', 'Nc6'])
    expect(wrapper.vm.replayIndex).toBe(0)
    expect(store.currentLine).toEqual([])
    expect(board().props('boardConfig').viewOnly).toBe(true)
    expect(board().props('reactiveConfig')).toBe(true)
  })

  it('preserves a selected non-first branch while rewinding replay', async () => {
    store.navigateToPosition(['e4', 'c5'], 'white')
    await wrapper.vm.$nextTick()

    expect(wrapper.vm.replayLine).toEqual(['e4', 'c5'])
    expect(wrapper.vm.replayIndex).toBe(2)

    wrapper.vm.seekReplay(1)
    expect(store.currentLine).toEqual(['e4'])
    expect(wrapper.vm.replayLine).toEqual(['e4', 'c5'])
    expect(wrapper.vm.replayIndex).toBe(1)

    wrapper.vm.seekReplay(0)
    expect(wrapper.vm.replayLine).toEqual(['e4', 'c5'])
    expect(store.currentLine).toEqual([])
  })

  it('trains and replays the same selected line', async () => {
    store.navigateToPosition(['e4', 'c5'], 'white')
    await wrapper.vm.$nextTick()
    wrapper.vm.trainLine()

    expect(wrapper.vm.mode).toBe('train')
    expect(wrapper.vm.replayLine).toEqual(['e4', 'c5'])
    expect(store.currentLine).toEqual([])

    board().vm.$emit('move', { from: 'e2', to: 'e4' })
    vi.advanceTimersByTime(300)
    expect(store.currentLine).toEqual(['e4', 'c5'])

    wrapper.vm.setMode('replay')
    expect(wrapper.vm.replayLine).toEqual(['e4', 'c5'])
    expect(wrapper.vm.replayIndex).toBe(2)
  })

  it('cancels pending replies when switching modes', async () => {
    store.currentColor = 'black'
    wrapper.vm.newSession()
    expect(wrapper.vm.mode).toBe('train')
    expect(wrapper.vm.isThinking).toBe(true)

    wrapper.vm.setMode('edit')
    vi.advanceTimersByTime(1000)

    expect(wrapper.vm.mode).toBe('edit')
    expect(store.currentLine).toEqual([])
    expect(wrapper.vm.isThinking).toBe(false)
  })

  it('synchronizes an external color session and cancels the old reply', async () => {
    store.currentColor = 'white'
    wrapper.vm.trainLine()
    board().vm.$emit('move', { from: 'e2', to: 'e4' })
    expect(wrapper.vm.isThinking).toBe(true)

    store.startNewSession('black')
    await wrapper.vm.$nextTick()
    expect(store.currentColor).toBe('black')
    expect(store.currentLine).toEqual([])
    expect(wrapper.vm.mode).toBe('train')

    vi.advanceTimersByTime(300)
    expect(store.currentLine).toEqual(['e4'])
  })

  it('keeps replay and edit moves separate', () => {
    board().vm.$emit('move', { from: 'e2', to: 'e4' })
    expect(store.currentLine).toEqual([])

    wrapper.vm.setMode('edit')
    board().vm.$emit('move', { from: 'd2', to: 'd4' })
    expect(store.currentLine).toEqual(['d4'])
  })

  it('rebuilds replay from an edited path instead of stale cached replay', () => {
    wrapper.vm.setMode('edit')
    board().vm.$emit('move', { from: 'd2', to: 'd4' })
    expect(store.currentLine).toEqual(['d4'])

    wrapper.vm.setMode('replay')
    expect(wrapper.vm.replayLine).toEqual(['d4'])
    expect(wrapper.vm.replayIndex).toBe(1)
  })

  it('validates learner moves against the selected line', () => {
    wrapper.vm.trainLine()
    board().vm.$emit('move', { from: 'd2', to: 'd4' })

    expect(store.currentLine).toEqual([])
    const events = wrapper.emitted('showToast') ?? []
    expect(events.at(-1)?.[0]).toContain('Not in your repertoire')
  })

  it('keeps the piece chosen for a promotion', async () => {
    const line = ['a4', 'b5', 'axb5', 'a6', 'bxa6', 'Bb7', 'axb7', 'Nc6']
    store.repertoire.white = line.reduceRight<RepertoireMove>((node, move) => ({ [move]: node }), {})
    store.navigateToPosition(line, 'white')
    await flushPromises()
    wrapper.vm.setMode('edit')
    board().vm.$emit('move', { from: 'b7', to: 'a8', promotion: 'n' })
    expect(store.currentLine.at(-1)).toBe('bxa8=N')
  })

  it('undoes the completed player and opponent exchange', () => {
    wrapper.vm.trainLine()
    board().vm.$emit('move', { from: 'e2', to: 'e4' })
    vi.advanceTimersByTime(300)
    expect(store.currentLine).toHaveLength(2)

    wrapper.vm.rollback()
    expect(store.currentLine).toEqual([])
    expect(wrapper.vm.canRollback).toBe(false)
  })
})
