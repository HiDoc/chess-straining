import { computed, ref, watch } from 'vue'
import { Chess } from 'chess.js'
import { useRepertoireStore } from '../stores/repertoire'
import { useLibraryStore } from '../stores/library'
import { lineKey, useTrainingDraw, type DrawnLine } from '../stores/trainingDraw'
import { displayMove } from './notation'
import { lineExists, startsWith } from './repertoireLines'
import type { BoardHint, UseBoardConfig } from './useBoardConfig'
import type { UseChessGame } from './useChessGame'
import { useOpponentEngine } from './useOpponentEngine'
import type { UseTrainingSession } from './useTrainingSession'

const REPLY_DELAY_MS = 300
const PIECES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }

/** The line being trained. It is kept when training is left, to go on from the same move. */
interface Run extends DrawnLine {
  /** How many moves were already on the board when the line started. */
  start: number
  /** How many moves are on the board. */
  played: number
  /** Wrong moves and solutions shown. */
  mistakes: number
  /** Whether the line was finished and counted in the results. */
  isRecorded: boolean
}

/** Plays the drawn lines one after the other. */
export function useTraining(
  chessGame: UseChessGame,
  session: UseTrainingSession,
  boardConfig: UseBoardConfig,
  showPath: (path: string[]) => void,
  toast: (message: string, type: 'info') => void,
) {
  const store = useRepertoireStore()
  const library = useLibraryStore()
  const draw = useTrainingDraw()
  const run = ref<Run | null>(null)
  const isThinking = ref(false)
  const hint = ref<BoardHint | null>(null)
  /** Opponent moves the learner did not want, as the path that leads to each. */
  const cancelled = ref<string[]>([])
  const isPopupClosed = ref(false)
  const isSessionComplete = ref(false)

  const opponent = useOpponentEngine(
    chessGame,
    store,
    (move) => {
      isThinking.value = false
      boardConfig.updatePosition()
      toast(`Opponent played: ${displayMove(move)}`, 'info')
    },
    () => {
      isThinking.value = false
      boardConfig.updatePosition()
      toast('No repertoire response is available for this position.', 'info')
    },
  )

  const isPlayerTurn = computed(() => chessGame.currentTurn.value === store.currentColor)
  const isCompleted = computed(
    () => session.isTrainingMode.value && session.shouldShowLineComplete(),
  )
  const popup = computed(() => {
    if (isPopupClosed.value) return null
    if (isSessionComplete.value) return 'session'
    return isCompleted.value ? 'line' : null
  })
  const canRollback = computed(() => {
    const undone = isPlayerTurn.value ? 2 : 1
    return store.currentLine.length - undone >= (run.value?.start ?? 0)
  })
  /** Lines left in the draw where the opponent answers the learner's last move differently. */
  const otherReplies = computed(() => {
    const path = store.currentLine
    const isReplyShown = isPlayerTurn.value && path.length > (run.value?.start ?? 0)
    if (!session.isTrainingMode.value || !isReplyShown) return []
    const before = path.slice(0, -1)
    return draw.remaining.filter((line) => startsWith(line, before) && !startsWith(line, path))
  })
  const canCancelOpponent = computed(() => otherReplies.value.length > 0)

  watch(
    () => store.currentLine.length,
    (length) => {
      if (run.value && session.isTrainingMode.value) run.value.played = length
    },
    { flush: 'sync' },
  )

  watch(isCompleted, (isDone) => {
    if (!isDone || !run.value || run.value.isRecorded) return
    run.value.isRecorded = true
    draw.record(run.value, run.value.mistakes)
  })

  function setHint(next: BoardHint | null): void {
    hint.value = next
    boardConfig.setHint(next)
  }

  function stop(): void {
    opponent.clearAll()
    isThinking.value = false
    setHint(null)
    isSessionComplete.value = false
    isPopupClosed.value = false
  }

  function scheduleReply(): void {
    const expected = session.expectedMove()
    if (!expected || isPlayerTurn.value) return
    isThinking.value = true
    opponent.schedule(REPLY_DELAY_MS, expected)
  }

  function play(next: Run): void {
    stop()
    cancelled.value = []
    draw.show(next)
    session.setMode('train')
    session.setTrainingLine(next.line)
    run.value = next
    showPath(next.line.slice(0, next.played))
    scheduleReply()
  }

  function playNew({ repertoire, color, line }: DrawnLine, start: number): void {
    play({ repertoire, color, line, start, played: start, mistakes: 0, isRecorded: false })
  }

  /** Train one line from its first move. */
  function playLine(line: string[]): void {
    draw.branch = []
    playNew({ repertoire: library.openId, color: store.currentColor, line }, 0)
  }

  /** Train a random line that is left in the draw. */
  function next(): void {
    const drawn = draw.pick(run.value ?? undefined)
    if (drawn) return playNew(drawn, draw.branch.length)
    stop()
    run.value = null
    if (draw.sessionLines.length) return endSession()
    session.setTrainingLine([])
    showPath([])
    toast('No repertoire lines are available.', 'info')
  }

  /** Keep to the lines that go on from a position. */
  function playFrom(path: string[]): void {
    const previous = draw.branch
    draw.branch = [...path]
    if (draw.lines.length) {
      draw.several = []
      return next()
    }
    draw.branch = previous
    toast('This line ends here. Choose an earlier move.', 'info')
  }

  function playWholeRepertoire(): void {
    draw.branch = []
    draw.several = []
    next()
  }

  function playSeveral(repertoires: string[]): void {
    draw.startSession(repertoires)
    next()
  }

  /** Show the results. The line on the board can still be finished. */
  function endSession(): void {
    draw.isEnded = true
    isPopupClosed.value = false
    isSessionComplete.value = true
  }

  function again(): boolean {
    if (!run.value) return false
    playNew(run.value, run.value.start)
    return true
  }

  /** Go back to the line that was left, when it is still there. */
  function resume(): boolean {
    const left = run.value
    if (left?.repertoire !== library.openId || left.color !== store.currentColor) return false
    if (!lineExists(store.repertoire[left.color], left.line)) return false
    play(left)
    return true
  }

  /** The answer to "exclude this line from the draw?". */
  function finishLine(exclude: boolean): void {
    if (exclude && run.value) draw.exclude(run.value.line)
    next()
  }

  function restartSession(): void {
    draw.restart()
    next()
  }

  function closePopup(): void {
    // A line that goes on still has its own popup to show at its end.
    isPopupClosed.value = isCompleted.value || !run.value
    isSessionComplete.value = false
  }

  function countMistake(): void {
    if (run.value) run.value.mistakes += 1
  }

  function acceptMove(): void {
    setHint(null)
    scheduleReply()
  }

  /** First the piece, then the move. */
  function showHint(): void {
    const expected = session.expectedMove()
    if (!expected || !isPlayerTurn.value || hint.value?.dest) return
    const move = new Chess(chessGame.getFen()).move(expected)
    if (hint.value) {
      setHint({ orig: move.from, dest: move.to })
      countMistake()
      toast(`Solution: ${displayMove(move.san)}`, 'info')
    } else {
      setHint({ orig: move.from })
      toast(`Hint: move the ${PIECES[move.piece]} on ${move.from}.`, 'info')
    }
  }

  function rollback(): void {
    if (!canRollback.value) return
    stop()
    session.rollback()
    boardConfig.updatePosition()
  }

  function cancelOpponentMove(): void {
    const others = otherReplies.value
    if (!others.length || !run.value) return
    const replyKey = (line: string[]) => lineKey(line.slice(0, store.currentLine.length))
    let lines = others.filter((line) => !cancelled.value.includes(replyKey(line)))
    if (!lines.length) {
      // Every reply was cancelled: they all come back, except the one on the board.
      const keys = others.map(replyKey)
      cancelled.value = cancelled.value.filter((key) => !keys.includes(key))
      lines = others
    }
    const line = lines[Math.floor(Math.random() * lines.length)]
    stop()
    cancelled.value.push(lineKey(store.currentLine))
    chessGame.undo()
    store.rollbackMove()
    session.setTrainingLine(line)
    run.value.line = line
    boardConfig.updatePosition()
    scheduleReply()
  }

  return {
    run,
    hint,
    popup,
    isThinking,
    isCompleted,
    canRollback,
    canCancelOpponent,
    stop,
    next,
    playLine,
    playFrom,
    playWholeRepertoire,
    playSeveral,
    endSession,
    again,
    resume,
    finishLine,
    restartSession,
    closePopup,
    countMistake,
    acceptMove,
    showHint,
    rollback,
    cancelOpponentMove,
  }
}
