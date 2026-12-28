import { reactive, ref, type ComputedRef } from 'vue'
import type { Square } from 'chess.js'
import type { BoardApi } from 'vue3-chessboard'
import type { UseChessGame } from './useChessGame'
import type { TrainingMode } from './useTrainingSession'

/** A circle around a piece, or an arrow when it also has a destination. */
export interface BoardHint {
  orig: Square
  dest?: Square
}

export function useBoardConfig(
  chessGame: UseChessGame,
  currentColor: ComputedRef<'white' | 'black'>,
  mode?: ComputedRef<TrainingMode>,
) {
  const boardApi = ref<BoardApi | null>(null)
  const pendingFen = ref<string | null>(null)
  const config = reactive({
    coordinates: true,
    autoCastle: true,
    orientation: 'white' as 'white' | 'black',
    viewOnly: mode?.value === 'replay',
    movable: {
      free: false,
      color: 'white' as 'white' | 'black' | 'both',
      showDests: true,
    },
    drawable: { enabled: false, shapes: [] as (BoardHint & { brush: string })[] },
    lastMove: undefined as [Square, Square] | undefined,
    highlight: { lastMove: true, check: true },
    animation: { enabled: true, duration: 200 },
    addPieceZIndex: true,
  })

  function setBoardApi(api: BoardApi | null): void {
    boardApi.value = api
    if (api && pendingFen.value) {
      api.setPosition(pendingFen.value)
      pendingFen.value = null
    }
    applyConfig()
  }

  function redraw(): void {
    // setConfig is the public redraw path and refreshes cached bounds after
    // the responsive frame receives its final dimensions.
    applyConfig()
  }

  function applyConfig(): void {
    const api = boardApi.value as (BoardApi & { setConfig?: BoardApi['setConfig'] }) | null
    api?.setConfig?.(config)
  }

  function setOrientation(orientation: 'white' | 'black'): void {
    config.orientation = orientation
  }

  function setReadOnly(readOnly: boolean): void {
    config.viewOnly = readOnly
    // vue3-chessboard uses viewOnly for the board-level guard. Keeping the
    // movable color in sync also prevents stale destinations after mode changes.
    config.movable.color = readOnly ? 'white' : chessGame.currentTurn.value
    applyConfig()
  }

  function setHint(hint: BoardHint | null): void {
    config.drawable.shapes = hint ? [{ ...hint, brush: 'green' }] : []
    applyConfig()
  }

  /** Apply the latest game state, or queue it until board-created fires. */
  function updatePosition(): void {
    const fen = chessGame.currentFen.value
    if (boardApi.value) boardApi.value.setPosition(fen)
    else pendingFen.value = fen
    config.lastMove = chessGame.lastMoveSquares()
    if (mode) {
      if (mode.value === 'edit' || mode.value === 'explore') {
        config.movable.color = 'both'
        config.viewOnly = false
      } else if (mode.value === 'train') {
        // Only the learner's pieces should be draggable. viewOnly also blocks
        // the board while an exact repertoire reply is pending.
        config.movable.color = currentColor.value
        config.viewOnly = chessGame.currentTurn.value !== currentColor.value
      } else {
        config.movable.color = currentColor.value
        config.viewOnly = true
      }
    } else {
      config.movable.color = chessGame.currentTurn.value
    }
    config.orientation = currentColor.value
    applyConfig()
  }

  function toggleOrientation(): void {
    boardApi.value?.toggleOrientation()
  }

  function initializeOrientation(color: 'white' | 'black'): void {
    config.orientation = color
  }

  return {
    boardApi,
    config,
    setBoardApi,
    redraw,
    setOrientation,
    setReadOnly,
    setHint,
    updatePosition,
    toggleOrientation,
    initializeOrientation,
  }
}

export type UseBoardConfig = ReturnType<typeof useBoardConfig>
