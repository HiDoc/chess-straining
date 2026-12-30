<template>
  <div class="chess-board-container" :data-mode="mode">
    <div class="board-row">
      <EvaluationBar v-if="engine.isBarOn" :orientation="repertoireStore.currentColor" />
      <div ref="boardFrame" class="board-frame">
        <TheChessboard
          :board-config="boardConfig.config"
          :reactive-config="true"
          @board-created="handleBoardCreated"
          @move="handleMove"
        />
      </div>
    </div>
    <Transition name="popup">
      <LineCompletePopup
        v-if="training.popup.value"
        :key="training.popup.value"
        :is-session-complete="training.popup.value === 'session'"
        :mistakes="training.run.value?.mistakes ?? 0"
        @answer="training.finishLine"
        @restart="training.restartSession"
        @review="review"
        @close="training.closePopup"
      />
    </Transition>
    <p v-if="statusText" class="board-status" aria-live="polite">{{ statusText }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { TheChessboard } from 'vue3-chessboard'
import 'vue3-chessboard/style.css'
import { useEngineStore } from '../stores/engine'
import { useRepertoireStore } from '../stores/repertoire'
import { useTrainingDraw, type DrawnLine } from '../stores/trainingDraw'
import { errorMessage } from '../composables/repertoireFormat'
import { completeLine, existingPart, lineExists, startsWith } from '../composables/repertoireLines'
import { useChessGame } from '../composables/useChessGame'
import { useTraining } from '../composables/useTraining'
import { useTrainingSession, type TrainingMode } from '../composables/useTrainingSession'
import { useBoardConfig } from '../composables/useBoardConfig'
import EvaluationBar from './EvaluationBar.vue'
import LineCompletePopup from './LineCompletePopup.vue'

const emit = defineEmits<{
  showToast: [message: string, type: 'success' | 'error' | 'info']
}>()

const engine = useEngineStore()
const repertoireStore = useRepertoireStore()
const draw = useTrainingDraw()
const chessGame = useChessGame()
const trainingSession = useTrainingSession(chessGame, repertoireStore)
const boardConfig = useBoardConfig(chessGame, trainingSession.currentColor, trainingSession.mode)
const training = useTraining(chessGame, trainingSession, boardConfig, showPath, (message, type) => {
  if (isMounted.value) emit('showToast', message, type)
})
/** The line to step through in Replay and Explore. */
const replayLineState = ref<string[]>([])
const replayIndex = ref(0)
/** Where Explore was opened. */
const exploreStart = ref<string[]>([])
const isMounted = ref(false)
const boardFrame = ref<HTMLElement | null>(null)
let boardResizeObserver: ResizeObserver | null = null
let redrawTimer: ReturnType<typeof setTimeout> | null = null

const mode = computed(() => trainingSession.mode.value)
const isExploring = computed(() => mode.value === 'explore')
const replayLine = computed(() => [
  ...(trainingSession.trainingLine.value ?? replayLineState.value),
])
const currentTurn = computed(() => chessGame.currentTurn.value)
const repertoireRoot = computed(() => repertoireStore.repertoire[repertoireStore.currentColor])
const canRollback = computed(() => {
  if (mode.value === 'train') return training.canRollback.value
  return mode.value === 'edit' && repertoireStore.currentLine.length > 0
})
const canAddExplored = computed(
  () => isExploring.value && !lineExists(repertoireRoot.value, repertoireStore.currentLine),
)
const statusText = computed(() => {
  if (mode.value === 'replay') {
    return replayLineState.value.length
      ? `Replay · ${replayIndex.value}/${replayLineState.value.length}`
      : 'Replay · start position'
  }
  if (mode.value === 'edit') return 'Edit mode · play either side to extend the repertoire'
  if (isExploring.value) return 'Explore · play any move, nothing is saved'
  if (training.isCompleted.value) return 'Line complete'
  if (training.isThinking.value) return 'Opponent is thinking…'
  return currentTurn.value === trainingSession.currentColor.value ? 'Your turn' : "Opponent's turn"
})

/** The line on the board: the selected one, unless editing has left it or a move was deleted. */
function selectedLine(): string[] {
  const played = repertoireStore.currentLine
  const line = replayLine.value
  return line.length && startsWith(line, played) && lineExists(repertoireRoot.value, line)
    ? line
    : completeLine(repertoireRoot.value, played)
}

function handleBoardCreated(api: Parameters<NonNullable<typeof boardConfig.setBoardApi>>[0]) {
  boardConfig.setBoardApi(api)
  boardConfig.updatePosition()
  // The chessground instance can be created before the flex layout has its
  // final size. Refresh once after the first layout pass as a fallback for
  // environments without ResizeObserver.
  redrawTimer = setTimeout(() => {
    redrawTimer = null
    if (isMounted.value) boardConfig.redraw()
  }, 0)
}

function showPath(path: string[]): void {
  repertoireStore.currentLine = [...path]
  repertoireStore.gameHistory = [...path]
  chessGame.rebuildFromHistory(path)
  boardConfig.updatePosition()
}

function showReplay(line: string[], index: number): void {
  replayLineState.value = [...line]
  replayIndex.value = Math.max(0, Math.min(Math.trunc(index), line.length))
  showPath(line.slice(0, replayIndex.value))
}

function syncReplayFromPath(path: string[]): void {
  training.stop()
  trainingSession.setTrainingLine(null)
  showReplay(completeLine(repertoireRoot.value, path), path.length)
}

/** From the middle of a line, train what can follow; otherwise train the whole line. */
function trainFromBoard(): void {
  const line = selectedLine()
  const played = repertoireStore.currentLine
  if (played.length > 0 && played.length < line.length) training.playFrom(played)
  else training.playLine(line)
}

function setMode(nextMode: TrainingMode): void {
  if (nextMode === mode.value) return
  if (isExploring.value && canAddExplored.value) returnToStart()
  const wasTraining = mode.value === 'train'
  const line = selectedLine()
  const played = [...repertoireStore.currentLine]

  if (nextMode === 'train') {
    if (!training.resume()) trainFromBoard()
    return
  }

  training.stop()
  trainingSession.setMode(nextMode)
  trainingSession.setTrainingLine(null)
  if (nextMode === 'explore') exploreStart.value = played
  // The rest of the line in training is not for the learner to see.
  showReplay(nextMode === 'explore' && wasTraining ? played : line, played.length)
}

function trainLine(): void {
  if (mode.value !== 'train' || !training.again()) trainFromBoard()
}

function seekReplay(index: number): void {
  if (!isExploring.value) setMode('replay')
  showReplay(replayLineState.value, index)
}

/** Open a line of the session in Replay. */
function review(drawn: DrawnLine): void {
  try {
    draw.show(drawn)
  } catch (error) {
    emit('showToast', `Could not open this line: ${errorMessage(error)}`, 'error')
    return
  }
  setMode('replay')
  showReplay(existingPart(repertoireRoot.value, drawn.line), 0)
}

function returnToStart(): void {
  const start = existingPart(repertoireRoot.value, exploreStart.value)
  showReplay(start, start.length)
}

function addExplored(): void {
  const line = repertoireStore.currentLine
  repertoireStore.addMoveToRepertoire(line.slice(0, -1), line[line.length - 1])
  if (repertoireStore.saveError) emit('showToast', repertoireStore.saveError, 'error')
  else emit('showToast', 'Line added to the repertoire.', 'success')
}

function showGamePosition(): void {
  if (isMounted.value) boardConfig.updatePosition()
}

/**
 * Refuse a move and put its piece back. The board draws a move only after reporting it, and draws
 * a promotion or a capture in passing once more after its animation, so the position is restored
 * after each of these.
 */
function rejectMove(message: string, type: 'error' | 'info', drawnTwice = false): void {
  emit('showToast', message, type)
  void nextTick(() => {
    showGamePosition()
    if (drawnTwice) setTimeout(showGamePosition, boardConfig.config.animation.duration)
  })
}

function explore(move: string): void {
  const played = [...repertoireStore.currentLine, move]
  if (!startsWith(replayLineState.value, played)) replayLineState.value = played
  replayIndex.value = played.length
  repertoireStore.currentLine = played
  repertoireStore.gameHistory = [...played]
  boardConfig.updatePosition()
}

function handleMove(move: { from: string; to: string; promotion?: string }): void {
  if (mode.value === 'replay') {
    rejectMove('Replay mode is read-only. Use Explore to try moves.', 'info')
    return
  }
  if (mode.value === 'train' && currentTurn.value !== trainingSession.currentColor.value) {
    rejectMove(`Wait for opponent's move! It's ${currentTurn.value}'s turn.`, 'error')
    return
  }

  const moveResult = chessGame.makeMove(move.from, move.to, move.promotion)
  if (!moveResult) {
    rejectMove('Invalid chess move!', 'error')
    return
  }
  if (isExploring.value) {
    explore(moveResult.san)
    return
  }

  const result = trainingSession.handlePlayerMove(moveResult.san, chessGame.currentFen.value)
  if (!result.success) {
    if (result.undoRequired) chessGame.undo()
    training.countMistake()
    rejectMove(result.message, 'error', moveResult.isPromotion() || moveResult.isEnPassant())
    return
  }

  emit('showToast', result.message, 'success')
  boardConfig.updatePosition()
  if (mode.value === 'train') training.acceptMove()
}

function rollback(): void {
  if (!canRollback.value) return
  if (mode.value === 'train') training.rollback()
  else {
    trainingSession.rollback()
    boardConfig.updatePosition()
  }
  emit('showToast', 'Position reset for retry.', 'info')
}

// The repertoire panel moved to another position or color.
watch(
  () => repertoireStore.sessionId,
  () => {
    if (mode.value === 'replay') syncReplayFromPath([...repertoireStore.gameHistory])
    else if (mode.value === 'train') training.next()
    else {
      exploreStart.value = []
      showReplay([], 0)
    }
  },
)

// Deleting a move in the repertoire panel can remove part of the line on the board.
watch(
  () => lineExists(repertoireRoot.value, replayLine.value),
  (exists) => {
    if (exists) return
    if (mode.value === 'replay') syncReplayFromPath(repertoireStore.currentLine)
    else if (mode.value === 'train') training.next()
  },
)

watch(mode, () => boardConfig.updatePosition())

onMounted(async () => {
  isMounted.value = true
  if (typeof ResizeObserver !== 'undefined' && boardFrame.value) {
    boardResizeObserver = new ResizeObserver(() => boardConfig.redraw())
    boardResizeObserver.observe(boardFrame.value)
  }
  await repertoireStore.loadRepertoire()
  boardConfig.initializeOrientation(trainingSession.currentColor.value)
  if (mode.value === 'replay') syncReplayFromPath(repertoireStore.gameHistory)
  else boardConfig.updatePosition()
})

onBeforeUnmount(() => {
  isMounted.value = false
  boardResizeObserver?.disconnect()
  boardResizeObserver = null
  if (redrawTimer) clearTimeout(redrawTimer)
  training.stop()
})

defineExpose({
  mode,
  setMode,
  newSession: training.next,
  trainLine,
  trainFrom: training.playFrom,
  trainWholeRepertoire: training.playWholeRepertoire,
  trainSeveral: training.playSeveral,
  endSession: training.endSession,
  replayLine,
  replayIndex,
  seekReplay,
  hint: training.showHint,
  hintShown: training.hint,
  statusText,
  isLineCompleted: training.isCompleted,
  isThinking: training.isThinking,
  rollback,
  canRollback,
  cancelOpponentMove: training.cancelOpponentMove,
  canCancelOpponent: training.canCancelOpponent,
  addExplored,
  canAddExplored,
  returnToStart,
})
</script>

<style scoped>
.chess-board-container {
  position: relative;
  --board-accent: var(--accent, #2563eb);
  width: 100%;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  justify-content: center;
  gap: 0.7rem;
}

.board-row {
  display: flex;
  gap: var(--space-2);
}

.board-frame {
  /* The library stacks the pieces with z-index: keep that inside the board. */
  isolation: isolate;
  min-width: 0;
  flex: 1;
  aspect-ratio: 1;
  border-radius: 0.45rem;
  overflow: hidden;
  outline: 1px solid color-mix(in srgb, var(--board-accent) 22%, transparent);
}

.board-frame :deep(.chess-board),
.board-frame :deep(.cg-wrap) {
  width: 100%;
  height: 100%;
}

/* vue3-chessboard's landscape breakpoint gives `.main-wrap` a 90vh width;
   the board is already sized by this responsive frame, so that rule must not
   escape the frame on desktop. */
.board-frame :deep(.main-wrap) {
  width: 100%;
  max-width: 100%;
  margin-inline: 0;
}

.board-status {
  margin: 0;
  color: var(--board-accent);
  font-size: 0.9rem;
  text-align: center;
}

.popup-enter-active {
  transition: opacity 200ms ease 250ms;
}

.popup-enter-from {
  opacity: 0;
}
</style>
