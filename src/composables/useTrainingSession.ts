import { computed, ref } from 'vue'
import type { UseChessGame } from './useChessGame'
import type { useRepertoireStore } from '../stores/repertoire'

export type TrainingMode = 'replay' | 'train' | 'edit'

export interface TrainingMoveResult {
  success: boolean
  message: string
  undoRequired?: boolean
  checkTransposition?: boolean
  continueTraining?: boolean
}

type StoreWithMode = ReturnType<typeof useRepertoireStore> & { mode?: TrainingMode }

/** State and rules for a single board session. */
export function useTrainingSession(
  chessGame: UseChessGame,
  repertoireStore: ReturnType<typeof useRepertoireStore>,
) {
  const store = repertoireStore as StoreWithMode
  // Keep old direct callers in training mode when they use a store without mode.
  const localMode = ref<TrainingMode>('train')
  const trainingLine = ref<string[] | null>(null)

  const mode = computed<TrainingMode>({
    get: () => store.mode ?? localMode.value,
    set: (value) => {
      if (store.mode !== undefined) store.mode = value
      else localMode.value = value
    },
  })
  const isEditMode = computed(() => mode.value === 'edit')
  const isReplayMode = computed(() => mode.value === 'replay')
  const isTrainingMode = computed(() => mode.value === 'train')
  const currentColor = computed(() => repertoireStore.currentColor)

  function setMode(nextMode: TrainingMode): void {
    mode.value = nextMode
  }

  function setTrainingLine(line: string[] | null): void {
    trainingLine.value = line ? [...line] : null
  }

  function expectedMove(): string | null {
    const line = trainingLine.value
    if (!line || repertoireStore.currentLine.length >= line.length) return null
    return line[repertoireStore.currentLine.length] ?? null
  }

  function handlePlayerMove(move: string, _fen: string): TrainingMoveResult {
    if (isReplayMode.value) {
      return {
        success: false,
        message: 'Replay mode is read-only. Start training to play this line.',
        undoRequired: true,
      }
    }
    if (isEditMode.value) return handleEditModeMove(move)
    return handleTrainingModeMove(move)
  }

  function handleEditModeMove(move: string): TrainingMoveResult {
    repertoireStore.addMoveToRepertoire([...repertoireStore.currentLine], move)
    repertoireStore.makeMove(move)
    return {
      success: true,
      message: `Added move ${move} to repertoire`,
      checkTransposition: true,
    }
  }

  function handleTrainingModeMove(move: string): TrainingMoveResult {
    const expected = expectedMove()
    const valid = expected !== null ? move === expected : repertoireStore.isValidMove(move)
    if (!valid) {
      return {
        success: false,
        message: 'Not in your repertoire! Try again.',
        undoRequired: true,
      }
    }
    repertoireStore.makeMove(move)
    return {
      success: true,
      message: 'Correct move!',
      checkTransposition: true,
      continueTraining: true,
    }
  }

  function shouldShowLineComplete(): boolean {
    const line = trainingLine.value
    if (line) return line.length > 0 && repertoireStore.currentLine.length >= line.length
    const nextMoves = Object.keys(repertoireStore.currentRepertoire).filter((key) => key !== 'name')
    return nextMoves.length === 0 && repertoireStore.currentLine.length > 0
  }

  function getAvailableMoves(): string[] {
    const next = expectedMove()
    if (next) return [next]
    return Object.keys(repertoireStore.currentRepertoire).filter((key) => key !== 'name')
  }

  function toggleEditMode(): boolean {
    setMode(isEditMode.value ? 'train' : 'edit')
    return isEditMode.value
  }

  function startSession(color: 'white' | 'black'): void {
    chessGame.reset()
    trainingLine.value = null
    repertoireStore.startNewSession(color)
  }

  /** Undo one completed player attempt and leave the game on a player turn. */
  function rollback(): void {
    const lineLength = repertoireStore.currentLine.length
    if (lineLength < 1) return

    // Edit mode is a free-form board: undo exactly the last ply.
    if (isEditMode.value) {
      chessGame.undo()
      repertoireStore.rollbackMove()
      return
    }

    const onPlayerTurn = chessGame.currentTurn.value === currentColor.value
    // A black session starts with the opponent's white move. There is no
    // learner attempt to undo until black has played a move.
    if (isTrainingMode.value && onPlayerTurn && lineLength === 1) return
    const count = Math.min(onPlayerTurn ? 2 : 1, lineLength)
    for (let index = 0; index < count; index += 1) {
      chessGame.undo()
      repertoireStore.rollbackMove()
    }
  }

  function requestNewWhiteMove(): void {
    chessGame.reset()
    repertoireStore.currentLine = []
    repertoireStore.gameHistory = []
  }

  return {
    mode,
    isEditMode,
    isReplayMode,
    isTrainingMode,
    currentColor,
    trainingLine,
    expectedMove,
    setMode,
    setTrainingLine,
    handlePlayerMove,
    shouldShowLineComplete,
    getAvailableMoves,
    toggleEditMode,
    startSession,
    rollback,
    requestNewWhiteMove,
  }
}

export type UseTrainingSession = ReturnType<typeof useTrainingSession>
