<template>
  <div class="chess-board-container" :data-mode="mode">
    <div ref="boardFrame" class="board-frame">
      <TheChessboard
        :board-config="boardConfig.config"
        :reactive-config="true"
        @board-created="handleBoardCreated"
        @move="handleMove"
      />
    </div>
    <!-- Kept mounted for compatibility with integrations that provide these
         components. Replay/training state never opens them automatically. -->
    <LineCompletePopup ref="lineCompletePopup" />
    <TranspositionPopup ref="transpositionPopup" />
    <p v-if="statusText" class="board-status" aria-live="polite">{{ statusText }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Chess } from 'chess.js'
import { TheChessboard } from 'vue3-chessboard'
import 'vue3-chessboard/style.css'
import { useRepertoireStore, type RepertoireMove } from '../stores/repertoire'
import { useChessGame } from '../composables/useChessGame'
import { useTrainingSession, type TrainingMode } from '../composables/useTrainingSession'
import { useOpponentEngine } from '../composables/useOpponentEngine'
import { useBoardConfig } from '../composables/useBoardConfig'
import LineCompletePopup from './LineCompletePopup.vue'
import TranspositionPopup from './TranspositionPopup.vue'

const emit = defineEmits<{
  showToast: [message: string, type: 'success' | 'error' | 'info']
}>()

const repertoireStore = useRepertoireStore()
const chessGame = useChessGame()
const trainingSession = useTrainingSession(chessGame, repertoireStore)
const boardConfig = useBoardConfig(chessGame, trainingSession.currentColor, trainingSession.mode)
const replayLineState = ref<string[]>([])
const replayIndexState = ref(0)
const isThinking = ref(false)
const isMounted = ref(false)
const syncingPath = ref(false)
const ignoredSessionIds = new Set<number>()
const boardFrame = ref<HTMLElement | null>(null)
let boardResizeObserver: ResizeObserver | null = null
let redrawTimer: ReturnType<typeof setTimeout> | null = null

const lineCompletePopup = ref<{ show: () => void } | null>(null)
const transpositionPopup = ref<unknown>(null)

const opponentEngine = useOpponentEngine(
  chessGame,
  repertoireStore,
  (move) => {
    if (!isMounted.value) return
    isThinking.value = false
    boardConfig.updatePosition()
    emit('showToast', `Opponent played: ${move}`, 'info')
  },
  () => {
    isThinking.value = false
    boardConfig.updatePosition()
    emit('showToast', 'No repertoire response is available for this position.', 'info')
  },
)

const mode = computed(() => trainingSession.mode.value)
const replayLine = computed(() => replayLineState.value.slice())
const replayIndex = computed(() => replayIndexState.value)
const currentTurn = computed(() => chessGame.currentTurn.value)
const isLineCompleted = computed(() => trainingSession.shouldShowLineComplete())
const canRollback = computed(() => {
  if (mode.value === 'replay' || repertoireStore.currentLine.length === 0) return false
  if (
    mode.value === 'train' &&
    currentTurn.value === trainingSession.currentColor.value &&
    repertoireStore.currentLine.length === 1
  ) {
    return false
  }
  return true
})
const canCancelOpponent = computed(
  () => mode.value === 'train' && isThinking.value && repertoireStore.currentLine.length > 0,
)
const statusText = computed(() => {
  if (mode.value === 'replay') {
    return replayLineState.value.length
      ? `Replay · ${replayIndexState.value}/${replayLineState.value.length}`
      : 'Replay · start position'
  }
  if (mode.value === 'edit') return 'Edit mode · play either side to extend the repertoire'
  if (isLineCompleted.value) return 'Line complete · train this line again or choose another line'
  if (isThinking.value) return 'Opponent is thinking…'
  return currentTurn.value === trainingSession.currentColor.value ? 'Your turn' : "Opponent's turn"
})

function childKeys(node: RepertoireMove): string[] {
  return Object.keys(node).filter((key) => key !== 'name')
}

/** Complete a selected prefix by taking the first legal child at every node. */
function completeLine(prefix: string[]): string[] {
  const color = repertoireStore.currentColor
  let node = repertoireStore.repertoire[color]
  const line = [...prefix]
  const probe = new Chess()

  for (const move of prefix) {
    const next = node[move]
    if (!next || typeof next !== 'object') return line
    try {
      probe.move(move)
    } catch {
      return line
    }
    node = next as RepertoireMove
  }

  while (true) {
    const nextMove = childKeys(node).find((move) => {
      try {
        probe.move(move)
        probe.undo()
        return true
      } catch {
        return false
      }
    })
    if (!nextMove) return line
    try {
      probe.move(nextMove)
    } catch {
      return line
    }
    line.push(nextMove)
    node = node[nextMove] as RepertoireMove
  }
}

function allCompleteLines(node: RepertoireMove, prefix: string[] = []): string[][] {
  const keys = childKeys(node)
  if (!keys.length) return prefix.length ? [prefix] : []
  return keys.flatMap((move) => allCompleteLines(node[move] as RepertoireMove, [...prefix, move]))
}

function randomCompleteLine(): string[] {
  const lines = allCompleteLines(repertoireStore.repertoire[repertoireStore.currentColor])
  if (!lines.length) return []
  return lines[Math.floor(Math.random() * lines.length)] ?? []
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

function setDisplayedPath(path: string[]): void {
  syncingPath.value = true
  const samePath =
    repertoireStore.currentLine.length === path.length &&
    repertoireStore.currentLine.every((move, index) => move === path[index]) &&
    repertoireStore.gameHistory.length === path.length &&
    repertoireStore.gameHistory.every((move, index) => move === path[index])
  if (!samePath) {
    repertoireStore.currentLine = [...path]
    repertoireStore.gameHistory = [...path]
  }
  chessGame.reset()
  chessGame.rebuildFromHistory(path)
  boardConfig.updatePosition()
  syncingPath.value = false
}

function startStoreSession(color: 'white' | 'black'): void {
  repertoireStore.startNewSession(color)
  // Board initiated resets are already synchronized by their caller. The
  // session watcher should only handle external store navigation.
  ignoredSessionIds.add(repertoireStore.sessionId)
}

function syncReplayFromPath(path: string[]): void {
  opponentEngine.clearAll()
  isThinking.value = false
  replayLineState.value = completeLine(path)
  replayIndexState.value = Math.min(path.length, replayLineState.value.length)
  setDisplayedPath(replayLineState.value.slice(0, replayIndexState.value))
}

function startTrainingLine(line: string[]): void {
  opponentEngine.clearAll()
  isThinking.value = false
  trainingSession.setMode('train')
  trainingSession.setTrainingLine(line)
  replayLineState.value = [...line]
  replayIndexState.value = 0
  startStoreSession(trainingSession.currentColor.value)
  chessGame.reset()
  boardConfig.updatePosition()
  scheduleExpectedReply()
}

function scheduleExpectedReply(): void {
  if (mode.value !== 'train' || currentTurn.value === trainingSession.currentColor.value) return
  const expected = trainingSession.expectedMove()
  if (!expected) {
    isThinking.value = false
    return
  }
  isThinking.value = true
  opponentEngine.schedule(300, expected)
}

function setMode(nextMode: TrainingMode): void {
  opponentEngine.clearAll()
  isThinking.value = false

  if (nextMode === 'replay') {
    const selected =
      mode.value === 'edit'
        ? completeLine(repertoireStore.currentLine)
        : replayLineState.value.length
          ? replayLineState.value
          : (trainingSession.trainingLine.value ?? completeLine(repertoireStore.currentLine))
    replayLineState.value = [...selected]
    replayIndexState.value = Math.min(repertoireStore.currentLine.length, selected.length)
    trainingSession.setTrainingLine(null)
    trainingSession.setMode('replay')
    setDisplayedPath(selected.slice(0, replayIndexState.value))
    return
  }

  if (nextMode === 'train') {
    const selected = replayLineState.value.length
      ? replayLineState.value
      : (trainingSession.trainingLine.value ?? completeLine(repertoireStore.currentLine))
    startTrainingLine(selected)
    return
  }

  trainingSession.setMode('edit')
  trainingSession.setTrainingLine(null)
  boardConfig.setReadOnly(false)
  boardConfig.updatePosition()
}

function newSession(): void {
  const line = randomCompleteLine()
  startTrainingLine(line)
  emit(
    'showToast',
    line.length ? 'New training line selected.' : 'No repertoire lines are available.',
    'info',
  )
}

function trainLine(): void {
  const line = replayLineState.value.length
    ? replayLineState.value
    : completeLine(repertoireStore.currentLine)
  startTrainingLine(line)
}

function seekReplay(index: number): void {
  if (mode.value !== 'replay') setMode('replay')
  const nextIndex = Math.max(0, Math.min(Math.trunc(index), replayLineState.value.length))
  replayIndexState.value = nextIndex
  setDisplayedPath(replayLineState.value.slice(0, nextIndex))
}

function firstReplay(): void {
  seekReplay(0)
}

function previousReplay(): void {
  seekReplay(replayIndexState.value - 1)
}

function nextReplay(): void {
  seekReplay(replayIndexState.value + 1)
}

function lastReplay(): void {
  seekReplay(replayLineState.value.length)
}

function hint(): string | null {
  const next =
    mode.value === 'replay'
      ? replayLineState.value[replayIndexState.value]
      : trainingSession.expectedMove()
  if (!next) {
    emit('showToast', 'There is no next move in this line.', 'info')
    return null
  }
  emit('showToast', `Hint: ${next}`, 'info')
  return next
}

function handleMove({ from, to }: { from: string; to: string }): void {
  if (mode.value === 'replay') {
    emit('showToast', 'Replay mode is read-only. Start training to play this line.', 'info')
    boardConfig.updatePosition()
    return
  }
  if (mode.value !== 'edit' && currentTurn.value !== trainingSession.currentColor.value) {
    emit('showToast', `Wait for opponent's move! It's ${currentTurn.value}'s turn.`, 'error')
    boardConfig.updatePosition()
    return
  }

  const moveResult = chessGame.makeMove(from, to)
  if (!moveResult) {
    emit('showToast', 'Invalid chess move!', 'error')
    boardConfig.updatePosition()
    return
  }

  const result = trainingSession.handlePlayerMove(moveResult.san, chessGame.currentFen.value)
  if (!result.success) {
    if (result.undoRequired) chessGame.undo()
    emit('showToast', result.message, 'error')
    boardConfig.updatePosition()
    return
  }

  emit('showToast', result.message, 'success')
  boardConfig.updatePosition()
  if (mode.value === 'train') {
    if (isLineCompleted.value) {
      isThinking.value = false
    } else {
      scheduleExpectedReply()
    }
  }
}

function rollback(): void {
  opponentEngine.clearAll()
  isThinking.value = false
  if (!canRollback.value) return
  trainingSession.rollback()
  boardConfig.updatePosition()
  emit('showToast', 'Position reset for retry.', 'info')
}

function cancelOpponentMove(): void {
  if (!canCancelOpponent.value) return
  opponentEngine.clearAll()
  isThinking.value = false
  // The pending response has not been played yet, so simply leave the board
  // at the player's move and let a fresh exact response be requested.
  scheduleExpectedReply()
  emit('showToast', 'Opponent response canceled.', 'info')
}

function switchColor(orientation?: 'white' | 'black'): void {
  opponentEngine.clearAll()
  isThinking.value = false
  const color = orientation ?? (trainingSession.currentColor.value === 'white' ? 'black' : 'white')
  startStoreSession(color)
  trainingSession.setTrainingLine(null)
  trainingSession.setMode('replay')
  replayLineState.value = completeLine([])
  replayIndexState.value = 0
  setDisplayedPath([])
}

function requestNewWhiteMove(): void {
  const line = randomCompleteLine()
  if (line.length && trainingSession.currentColor.value === 'black') {
    startTrainingLine(line)
  } else {
    opponentEngine.clearAll()
    trainingSession.requestNewWhiteMove()
    isThinking.value = false
    boardConfig.updatePosition()
  }
}

watch(
  () => repertoireStore.sessionId,
  (sessionId) => {
    if (ignoredSessionIds.delete(sessionId)) return
    opponentEngine.clearAll()
    isThinking.value = false

    // Repertoire navigation changes the store to replay. A color/session
    // change during training starts a fresh line for the newly selected color.
    if (mode.value === 'replay') {
      syncReplayFromPath([...repertoireStore.gameHistory])
      return
    }
    if (mode.value === 'train') {
      const line = randomCompleteLine()
      trainingSession.setTrainingLine(line)
      replayLineState.value = [...line]
      replayIndexState.value = 0
      chessGame.reset()
      boardConfig.updatePosition()
      scheduleExpectedReply()
      return
    }
    trainingSession.setTrainingLine(null)
    chessGame.reset()
    boardConfig.updatePosition()
  },
)

watch(
  () => trainingSession.mode.value,
  (nextMode) => {
    boardConfig.setReadOnly(nextMode === 'replay')
    boardConfig.updatePosition()
  },
)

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
  opponentEngine.clearAll()
})

defineExpose({
  mode,
  setMode,
  newSession,
  trainLine,
  replayLine,
  replayIndex,
  seekReplay,
  firstReplay,
  previousReplay,
  nextReplay,
  lastReplay,
  first: firstReplay,
  previous: previousReplay,
  next: nextReplay,
  last: lastReplay,
  hint,
  statusText,
  isLineCompleted,
  isThinking,
  rollback,
  canRollback,
  currentColor: trainingSession.currentColor,
  currentTurn,
  isEditMode: trainingSession.isEditMode,
  switchColor,
  cancelOpponentMove,
  toggleEditMode: () => setMode(mode.value === 'edit' ? 'train' : 'edit'),
  requestNewWhiteMove,
  canCancelOpponent,
  canRequestNewWhiteMove: computed(
    () => trainingSession.currentColor.value === 'black' && repertoireStore.currentLine.length <= 1,
  ),
})
</script>

<style scoped>
.chess-board-container {
  --board-accent: var(--accent, #2563eb);
  width: min(100%, 72vh, 680px);
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  justify-content: center;
  gap: 0.7rem;
  padding: clamp(0.5rem, 2vw, 1.25rem);
  box-sizing: border-box;
}

.board-frame {
  width: 100%;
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

@media (max-width: 700px) {
  .chess-board-container {
    width: min(100%, 94vw);
  }
}
</style>
