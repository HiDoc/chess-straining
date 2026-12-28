import { onScopeDispose, ref, watch, type Ref } from 'vue'

const EXPLORER_URL = 'https://explorer.lichess.org'
const SPEEDS = 'blitz,rapid,classical'
export const MOVES_ASKED = 12
/** Stepping quickly through a line asks only for the position it stops on. */
const PAUSE_MS = 250

/** Games of masters over the board, or of all players on Lichess. */
export type GameDatabase = 'masters' | 'lichess'

export interface PlayedMove {
  san: string
  games: number
  /** Part of all games from this position, from 0 to 1. */
  share: number
}

export interface PlayedMoves {
  games: number
  moves: PlayedMove[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function countGames(value: Record<string, unknown>): number {
  const games = Number(value.white) + Number(value.draws) + Number(value.black)
  if (!Number.isFinite(games)) throw new Error('Unexpected answer from the game database')
  return games
}

function readMoves(answer: unknown): PlayedMoves {
  if (!isRecord(answer) || !Array.isArray(answer.moves)) {
    throw new Error('Unexpected answer from the game database')
  }
  const total = countGames(answer)
  const moves = answer.moves.map((move: unknown) => {
    if (!isRecord(move) || typeof move.san !== 'string') {
      throw new Error('Unexpected answer from the game database')
    }
    const games = countGames(move)
    return { san: move.san, games, share: games / total }
  })
  return { games: total, moves }
}

/**
 * The moves played most in a position, from Lichess; null until known.
 * Positions are sent only while `fen` is not null, and the token only when there is one.
 */
export function useGameDatabase(
  database: GameDatabase,
  fen: Ref<string | null>,
  token: Ref<string> = ref(''),
) {
  const played = ref<PlayedMoves | null>(null)
  const failure = ref<'refused' | 'unreachable' | null>(null)
  const known = new Map<string, PlayedMoves>()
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
        moves: String(MOVES_ASKED),
        topGames: '0',
      })
      if (database === 'lichess') {
        query.set('recentGames', '0')
        query.set('speeds', SPEEDS)
      }
      const headers = token.value ? { Authorization: `Bearer ${token.value}` } : undefined
      const response = await fetch(`${EXPLORER_URL}/${database}?${query}`, { signal, headers })
      if (response.status === 401) {
        if (!signal.aborted) failure.value = 'refused'
        return
      }
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const answer = readMoves(await response.json())
      known.set(position, answer)
      if (!signal.aborted) played.value = answer
    } catch {
      // Offline or unreadable: the panel says so, and the next position asks again.
      if (!signal.aborted) failure.value = 'unreachable'
    }
  }

  watch(
    [fen, token],
    ([position]) => {
      cancel()
      failure.value = null
      played.value = (position && known.get(position)) || null
      if (position && !played.value) pause = setTimeout(() => void ask(position), PAUSE_MS)
    },
    { immediate: true },
  )
  onScopeDispose(cancel)

  return { played, failure }
}

export interface ComparedMove {
  san: string
  /** Part of the games, from 0 to 1; null when the database did not say. */
  masters: number | null
  players: number | null
}

/** Both databases in one list, the players' favorites first. */
export function compareMoves(
  masters: PlayedMoves | null,
  players: PlayedMoves | null,
): ComparedMove[] {
  const share = (played: PlayedMoves | null, san: string) => {
    if (!played) return null
    const move = played.moves.find((candidate) => candidate.san === san)
    // A full answer can have left rare moves out.
    return move?.share ?? (played.moves.length < MOVES_ASKED ? 0 : null)
  }
  const sans = new Set(
    [players, masters].flatMap((played) => played?.moves ?? []).map((m) => m.san),
  )
  return [...sans]
    .map((san) => ({ san, masters: share(masters, san), players: share(players, san) }))
    .sort((a, b) => (b.players ?? 0) - (a.players ?? 0) || (b.masters ?? 0) - (a.masters ?? 0))
}
