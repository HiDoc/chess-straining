import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, ref, type EffectScope } from 'vue'
import { compareMoves, useGameDatabase, type PlayedMoves } from '../useGameDatabase'

const ANSWER = {
  white: 50,
  draws: 30,
  black: 20,
  moves: [
    { san: 'e4', white: 40, draws: 20, black: 15 },
    { san: 'Nf3', white: 10, draws: 10, black: 5 },
  ],
}
const PLAYED = {
  games: 100,
  moves: [
    { san: 'e4', games: 75, share: 0.75 },
    { san: 'Nf3', games: 25, share: 0.25 },
  ],
}

describe('useGameDatabase', () => {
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
    const games = scope.run(() => useGameDatabase('masters', fen))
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
    const { played } = start()
    await goTo('first w')
    expect(String(fetchMock.mock.calls[0][0])).toContain('/masters?fen=first+w&')
    expect(played.value).toEqual(PLAYED)
  })

  it('asks only for the position it stops on, and once for each', async () => {
    const { played } = start()
    await goTo('first', 50)
    await goTo('second')
    await goTo('third')
    await goTo('second')
    expect(played.value).toEqual(PLAYED)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('drops a late answer to a position that was left', async () => {
    const { played } = start()
    let answer = (_: Response) => {}
    fetchMock.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)))
    await goTo('first')
    await goTo('second', 0)
    answer(Response.json(ANSWER))
    await vi.advanceTimersByTimeAsync(0)
    expect(played.value).toBe(null)
  })

  it.each([
    ['no connection', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['a refusal', async () => new Response('', { status: 429 })],
    ['an unexpected answer', async () => Response.json({ moves: [{ san: 'e4' }] })],
  ])('reports %s, then tries the next position', async (_, answer) => {
    const { played, failure } = start()
    fetchMock.mockImplementationOnce(answer)
    await goTo('first')
    expect([played.value, failure.value]).toEqual([null, 'unreachable'])
    await goTo('second')
    expect([played.value, failure.value]).toEqual([PLAYED, null])
  })

  it('sends the token for the players only, and says when it is refused', async () => {
    const token = ref('lip_old')
    const games = scope.run(() => useGameDatabase('lichess', fen, token))
    fetchMock.mockImplementationOnce(async () => new Response('', { status: 401 }))
    await goTo('first')
    expect(String(fetchMock.mock.calls[0][0])).toContain('/lichess?fen=first&')
    expect(fetchMock.mock.calls[0][1]?.headers).toEqual({ Authorization: 'Bearer lip_old' })
    expect(games?.failure.value).toBe('refused')

    token.value = 'lip_new'
    await vi.advanceTimersByTimeAsync(1000)
    expect(games?.played.value).toEqual(PLAYED)

    scope.run(() => useGameDatabase('masters', fen))
    await vi.advanceTimersByTimeAsync(1000)
    expect(fetchMock.mock.lastCall?.[1]?.headers).toBeUndefined()
  })
})

describe('compareMoves', () => {
  const played = (...shares: [string, number][]): PlayedMoves => ({
    games: 100,
    moves: shares.map(([san, share]) => ({ san, share, games: share * 100 })),
  })

  it("puts the players' favorites first, with both shares", () => {
    expect(
      compareMoves(played(['Nxe5', 0.67], ['d3', 0.06]), played(['d3', 0.39], ['a3', 0.1])),
    ).toEqual([
      { san: 'd3', masters: 0.06, players: 0.39 },
      { san: 'a3', masters: 0, players: 0.1 },
      { san: 'Nxe5', masters: 0.67, players: 0 },
    ])
  })

  it('does not call a move unplayed when the answer was cut short', () => {
    const full = played(...Array.from({ length: 12 }, (_, i): [string, number] => [`m${i}`, 0.08]))
    const rare = compareMoves(full, played(['h4', 0.2])).find(({ san }) => san === 'h4')
    expect(rare?.masters).toBe(null)
  })

  it('works with the masters alone', () => {
    expect(compareMoves(played(['d3', 0.06]), null)).toEqual([
      { san: 'd3', masters: 0.06, players: null },
    ])
  })
})
