import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref, type EffectScope } from 'vue'
import { NO_LIMIT } from '../engineSettings'
import { useEngine } from '../useEngine'

const WHITE_TO_MOVE = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const BLACK_TO_MOVE = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'

class FakeWorker {
  static all: FakeWorker[] = []
  onmessage: ((event: { data: string }) => void) | null = null
  onerror: (() => void) | null = null
  postMessage = vi.fn()
  terminate = vi.fn()
  constructor(public url: URL) {
    FakeWorker.all.push(this)
  }
  say(...lines: string[]) {
    lines.forEach((data) => this.onmessage?.({ data }))
  }
}

describe('useEngine', () => {
  let scope: EffectScope
  const fen = ref<string | null>(null)
  const settings = ref({ thinkingMs: 500, moves: 1 })

  beforeEach(() => {
    FakeWorker.all = []
    fen.value = null
    settings.value = { thinkingMs: 500, moves: 1 }
    vi.stubGlobal('Worker', FakeWorker)
    scope = effectScope()
  })

  afterEach(() => {
    scope.stop()
    vi.unstubAllGlobals()
  })

  async function startOn(position: string) {
    const engine = scope.run(() => useEngine(fen, settings))
    if (!engine) throw new Error('The scope is not active')
    fen.value = position
    await nextTick()
    return { ...engine, worker: FakeWorker.all[0] }
  }

  it('loads nothing until it has a position', () => {
    scope.run(() => useEngine(fen, settings))
    expect(FakeWorker.all).toHaveLength(0)
  })

  it('gives the score and the best move', async () => {
    const { advice, worker } = await startOn(WHITE_TO_MOVE)
    expect(worker.postMessage.mock.calls.flat()).toEqual([
      'setoption name MultiPV value 1',
      `position fen ${WHITE_TO_MOVE}`,
      'go movetime 500',
    ])
    worker.say('info depth 9 score cp 33 nodes 10 pv g1f3', 'bestmove g1f3 ponder d7d5')
    expect(advice.value).toEqual([{ score: '+0.33', line: ['Nf3'] }])
  })

  it("scores from White's side when Black is to move", async () => {
    const { advice, worker } = await startOn(BLACK_TO_MOVE)
    worker.say('info depth 9 score cp 40 pv e7e5', 'bestmove e7e5')
    expect(advice.value).toEqual([{ score: '-0.40', line: ['e5'] }])

    fen.value = WHITE_TO_MOVE
    await nextTick()
    worker.say('info depth 9 score mate -3 pv g1f3', 'bestmove g1f3')
    expect(advice.value?.[0].score).toBe('#-3')
  })

  it('shows how the line goes on, up to eight moves', async () => {
    const { advice, worker } = await startOn(BLACK_TO_MOVE)
    worker.say(
      'info depth 9 score cp 40 pv e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1',
      'bestmove e7e5',
    )
    expect(advice.value?.[0].line).toEqual(['e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O'])
  })

  it('ignores scores that are only a bound', async () => {
    const { advice, worker } = await startOn(WHITE_TO_MOVE)
    worker.say(
      'info depth 9 score cp 33 nodes 10 pv g1f3',
      'info depth 10 score cp 90 lowerbound nodes 20 pv g1f3',
      'bestmove g1f3',
    )
    expect(advice.value?.[0].score).toBe('+0.33')
  })

  it('drops the answer to a position that was left', async () => {
    const { advice, worker } = await startOn(WHITE_TO_MOVE)
    fen.value = BLACK_TO_MOVE
    await nextTick()
    expect(worker.postMessage).toHaveBeenLastCalledWith('stop')

    worker.say('info depth 3 score cp 10 pv g1f3', 'bestmove g1f3')
    expect(advice.value).toBe(null)
    expect(worker.postMessage).toHaveBeenCalledWith(`position fen ${BLACK_TO_MOVE}`)

    worker.say('info depth 9 score cp -20 pv c7c5', 'bestmove c7c5')
    expect(advice.value).toEqual([{ score: '+0.20', line: ['c5'] }])
  })

  it('shows every finished ranking, with its depth, while it goes on searching', async () => {
    settings.value.moves = 2
    const { advice, depth, worker } = await startOn(WHITE_TO_MOVE)
    worker.say('info depth 9 multipv 1 score cp 35 pv e2e4')
    expect(advice.value).toBe(null)
    worker.say('info depth 9 multipv 2 score cp 30 pv g1f3')
    expect(advice.value?.map(({ line }) => line[0])).toEqual(['e4', 'Nf3'])
    expect(depth.value).toBe(9)

    worker.say(
      'info depth 10 multipv 1 score cp 40 pv g1f3',
      'info depth 10 multipv 2 score cp 30 pv e2e4',
    )
    expect(advice.value?.map(({ line }) => line[0])).toEqual(['Nf3', 'e4'])
    expect(depth.value).toBe(10)
  })

  it('does not wait for more moves than are legal', async () => {
    settings.value.moves = 3
    const { advice, worker } = await startOn('k7/8/1K6/8/8/8/8/7R b - - 0 1')
    worker.say('info depth 9 multipv 1 score mate -1 pv a8b8')
    expect(advice.value).toEqual([{ score: '#1', line: ['Kb8'] }])
  })

  it('searches without a limit until the position changes', async () => {
    settings.value.thinkingMs = NO_LIMIT
    const { worker } = await startOn(WHITE_TO_MOVE)
    expect(worker.postMessage).toHaveBeenLastCalledWith('go infinite')
    fen.value = BLACK_TO_MOVE
    await nextTick()
    expect(worker.postMessage).toHaveBeenLastCalledWith('stop')
  })

  it('ranks several moves, and searches again when a setting changes', async () => {
    const { advice, worker } = await startOn(WHITE_TO_MOVE)
    worker.say('info depth 9 multipv 1 score cp 33 pv g1f3', 'bestmove g1f3')

    settings.value.moves = 2
    settings.value.thinkingMs = 1000
    await nextTick()
    expect(worker.postMessage.mock.calls.slice(-3).flat()).toEqual([
      'setoption name MultiPV value 2',
      `position fen ${WHITE_TO_MOVE}`,
      'go movetime 1000',
    ])
    worker.say(
      'info depth 8 multipv 1 score cp 20 pv d2d4',
      'info depth 9 multipv 1 score cp 35 pv e2e4',
      'info depth 9 multipv 2 score cp 30 pv g1f3',
      'bestmove e2e4',
    )
    expect(advice.value).toEqual([
      { score: '+0.35', line: ['e4'] },
      { score: '+0.30', line: ['Nf3'] },
    ])
  })

  it('keeps the last finished ranking when the search is cut short', async () => {
    settings.value.moves = 2
    const { advice, worker } = await startOn(WHITE_TO_MOVE)
    worker.say(
      'info depth 22 multipv 1 score cp 37 pv e2e4',
      'info depth 22 multipv 2 score cp 31 pv g1f3',
      'info depth 23 multipv 1 score cp 25 pv g1f3',
      'info depth 23 multipv 2 score cp 21 upperbound pv e2e4',
      'info depth 23 multipv 1 score cp 25 pv g1f3',
      'info depth 22 multipv 2 score cp 37 pv e2e4',
      'bestmove g1f3',
    )
    expect(advice.value).toEqual([
      { score: '+0.37', line: ['e4'] },
      { score: '+0.31', line: ['Nf3'] },
    ])
  })

  it('has no move to suggest in a finished game', async () => {
    const { advice, worker } = await startOn('7k/6Q1/6K1/8/8/8/8/8 b - - 0 1')
    worker.say('info depth 0 score mate 0', 'bestmove (none)')
    expect(advice.value).toEqual([])
  })

  it('frees the engine when it is switched off, and starts a new one after', async () => {
    const { worker } = await startOn(WHITE_TO_MOVE)
    fen.value = null
    await nextTick()
    expect(worker.terminate).toHaveBeenCalled()

    fen.value = WHITE_TO_MOVE
    await nextTick()
    expect(FakeWorker.all[1].postMessage).toHaveBeenCalledWith('go movetime 500')
  })

  it('reports an engine that never answers, but not one that is slow to finish', async () => {
    vi.useFakeTimers()
    const { failed, worker } = await startOn(WHITE_TO_MOVE)
    worker.say('info depth 1 score cp 10 pv g1f3')
    vi.advanceTimersByTime(60_000)
    expect(failed.value).toBe(false)

    fen.value = null
    await nextTick()
    fen.value = WHITE_TO_MOVE
    await nextTick()
    vi.advanceTimersByTime(30_000)
    expect(failed.value).toBe(true)
    vi.useRealTimers()
  })

  it('reports an engine that fails', async () => {
    const { failed, worker } = await startOn(WHITE_TO_MOVE)
    worker.onerror?.()
    expect(failed.value).toBe(true)
    expect(worker.terminate).toHaveBeenCalled()
  })
})
