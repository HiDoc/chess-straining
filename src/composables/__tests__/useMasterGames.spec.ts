import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, ref, type EffectScope } from 'vue'
import { useMasterGames } from '../useMasterGames'

const ANSWER = {
  white: 50,
  draws: 30,
  black: 20,
  moves: [
    { san: 'e4', white: 40, draws: 20, black: 15 },
    { san: 'Nf3', white: 10, draws: 10, black: 5 },
  ],
}
const PLAYED = [
  { san: 'e4', games: 75, share: 0.75 },
  { san: 'Nf3', games: 25, share: 0.25 },
]

describe('useMasterGames', () => {
  let scope: EffectScope
  const fen = ref<string | null>(null)
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.useFakeTimers()
    fen.value = null
    fetchMock.mockReset().mockImplementation(async () => Response.json(ANSWER))
    vi.stubGlobal('fetch', fetchMock)
    scope = effectScope()
  })

  afterEach(() => {
    scope.stop()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  function start() {
    const games = scope.run(() => useMasterGames(fen))
    if (!games) throw new Error('The scope is not active')
    return games
  }

  async function goTo(position: string | null, ms = 1000) {
    fen.value = position
    await vi.advanceTimersByTimeAsync(ms)
  }

  it('sends nothing until it has a position', async () => {
    start()
    await vi.advanceTimersByTimeAsync(1000)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('gives the games and share of each move', async () => {
    const { moves } = start()
    await goTo('first w')
    expect(String(fetchMock.mock.calls[0][0])).toContain('/masters?fen=first+w&')
    expect(moves.value).toEqual(PLAYED)
  })

  it('asks only for the position it stops on, and once for each', async () => {
    const { moves } = start()
    await goTo('first', 50)
    await goTo('second')
    await goTo('third')
    await goTo('second')
    expect(moves.value).toEqual(PLAYED)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('drops a late answer to a position that was left', async () => {
    const { moves } = start()
    let answer = (_: Response) => {}
    fetchMock.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)))
    await goTo('first')
    await goTo('second', 0)
    answer(Response.json(ANSWER))
    await vi.advanceTimersByTimeAsync(0)
    expect(moves.value).toBe(null)
  })

  it.each([
    ['no connection', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['a refusal', async () => new Response('', { status: 401 })],
    ['an unexpected answer', async () => Response.json({ moves: [{ san: 'e4' }] })],
  ])('reports %s, then tries the next position', async (_, answer) => {
    const { moves, failed } = start()
    fetchMock.mockImplementationOnce(answer)
    await goTo('first')
    expect([moves.value, failed.value]).toEqual([null, true])
    await goTo('second')
    expect([moves.value, failed.value]).toEqual([PLAYED, false])
  })
})
