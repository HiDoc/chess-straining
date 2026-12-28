import { onScopeDispose, ref, watch, type Ref } from 'vue'

const DATABASE_URL = 'https://explorer.lichess.org/masters'
const MOVES_SHOWN = 5
/** Stepping quickly through a line asks only for the position it stops on. */
const PAUSE_MS = 250

export interface PlayedMove {
  san: string
  games: number
  /** Part of all games from this position, from 0 to 1. */
  share: number
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function countGames(value: Record<string, unknown>): number {
  const games = Number(value.white) + Number(value.draws) + Number(value.black)
  if (!Number.isFinite(games)) throw new Error('Unexpected answer from the game database')
  return games
}

function readMoves(answer: unknown): PlayedMove[] {
  if (!isRecord(answer) || !Array.isArray(answer.moves)) {
    throw new Error('Unexpected answer from the game database')
  }
  const total = countGames(answer)
  return answer.moves.map((move: unknown) => {
    if (!isRecord(move) || typeof move.san !== 'string') {
      throw new Error('Unexpected answer from the game database')
    }
    const games = countGames(move)
    return { san: move.san, games, share: games / total }
  })
}

/**
 * The moves masters played most in a position, from Lichess; null until known.
 * Positions are sent only while `fen` is not null.
 */
export function useMasterGames(fen: Ref<string | null>) {
  const moves = ref<PlayedMove[] | null>(null)
  const failed = ref(false)
  const known = new Map<string, PlayedMove[]>()
  let request: AbortController | undefined
  let pause: ReturnType<typeof setTimeout> | undefined

  function cancel(): void {
    clearTimeout(pause)
    request?.abort()
  }

  async function ask(position: string): Promise<void> {
    const { signal } = (request = new AbortController())
    try {
      const query = new URLSearchParams({
        fen: position,
        moves: String(MOVES_SHOWN),
        topGames: '0',
      })
      const response = await fetch(`${DATABASE_URL}?${query}`, { signal })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const played = readMoves(await response.json())
      known.set(position, played)
      if (!signal.aborted) moves.value = played
    } catch {
      // Offline, refused or unreadable: the panel says so, and the next position asks again.
      if (!signal.aborted) failed.value = true
    }
  }

  watch(
    fen,
    (position) => {
      cancel()
      failed.value = false
      moves.value = (position && known.get(position)) || null
      if (position && !moves.value) pause = setTimeout(() => void ask(position), PAUSE_MS)
    },
    { immediate: true },
  )
  onScopeDispose(cancel)

  return { moves, failed }
}
