import { ref } from 'vue'
import type { UseChessGame } from './useChessGame'
import type { useRepertoireStore } from '../stores/repertoire'

/** Schedules repertoire responses and prevents stale replies from old sessions. */
export function useOpponentEngine(
  chessGame: UseChessGame,
  repertoireStore: ReturnType<typeof useRepertoireStore>,
  onMove: (move: string) => void,
  onNoMovesAvailable: () => void,
) {
  type Timer = ReturnType<typeof setTimeout>
  const activeTimers = ref<Set<Timer>>(new Set())
  let generation = 0

  function schedule(delay: number, move?: string): void {
    const sessionId = repertoireStore.sessionId
    const scheduledGeneration = generation
    const timerId = setTimeout(
      () => {
        activeTimers.value.delete(timerId)
        // A session transition may happen without the caller remembering to clear
        // timers. Generation also covers clearAll() when sessionId is unchanged.
        if (repertoireStore.sessionId !== sessionId || scheduledGeneration !== generation) return
        makeMove(move)
      },
      Math.max(0, delay),
    )
    activeTimers.value.add(timerId)
  }

  function makeMove(requestedMove?: string): string | null {
    const opponentMove = requestedMove ?? repertoireStore.getRandomOpponentMove()
    if (!opponentMove || !repertoireStore.isValidMove(opponentMove)) {
      onNoMovesAvailable()
      return null
    }
    const result = chessGame.makeMoveByNotation(opponentMove)
    if (!result) {
      onNoMovesAvailable()
      return null
    }
    repertoireStore.makeMove(opponentMove)
    onMove(opponentMove)
    return opponentMove
  }

  function clearAll(): void {
    generation += 1
    activeTimers.value.forEach((timerId) => clearTimeout(timerId))
    activeTimers.value.clear()
  }

  function getPendingCount(): number {
    return activeTimers.value.size
  }

  return { schedule, makeMove, clearAll, getPendingCount }
}

export type UseOpponentEngine = ReturnType<typeof useOpponentEngine>
