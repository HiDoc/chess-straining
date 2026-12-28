<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import ChessBoard from '../components/ChessBoard.vue'
import ControlsPanel from '../components/ControlsPanel.vue'
import RepertoirePanel from '../components/RepertoirePanel.vue'
import ToastNotification from '../components/ToastNotification.vue'
import { useRepertoireStore } from '../stores/repertoire'

type PracticeMode = 'replay' | 'train' | 'edit'
type PlayerColor = 'white' | 'black'
type ToastType = 'success' | 'error' | 'info'

interface BoardApi {
  setMode: (mode: PracticeMode) => void
  newSession: () => void
  trainLine: () => void
  replayLine: readonly string[]
  replayIndex: number
  seekReplay: (index: number) => void
  hint: () => void
  statusText: string
  isLineCompleted: boolean
  isThinking: boolean
  rollback: () => void
  canRollback: boolean
}

type BoardRef = InstanceType<typeof ChessBoard> & Partial<BoardApi>

const store = useRepertoireStore()
const boardRef = ref<BoardRef | null>(null)
const toastRef = ref<InstanceType<typeof ToastNotification> | null>(null)
const board = computed(() => boardRef.value)

const mode = computed<PracticeMode>(() =>
  store.mode === 'train' || store.mode === 'edit' ? store.mode : 'replay',
)
const replayLine = computed(() => Array.from(board.value?.replayLine ?? []))
const replayIndex = computed(() => Math.max(0, board.value?.replayIndex ?? 0))
const currentLine = computed(() => store.currentLine ?? [])
const displayedMoves = computed(() =>
  mode.value === 'replay' ? replayLine.value : currentLine.value,
)
const activeMoveIndex = computed(() =>
  mode.value === 'replay' ? replayIndex.value - 1 : currentLine.value.length - 1,
)
const currentColor = computed<PlayerColor>(() => store.currentColor)
const moveCount = computed(() => currentLine.value.length)
const replayLength = computed(() => replayLine.value.length)
const statusText = computed(() => {
  if (store.loadError && !store.isLoaded) return 'The repertoire could not be loaded.'
  if (store.loading) return 'Loading your repertoire…'
  return (
    board.value?.statusText ||
    (mode.value === 'replay' ? 'Choose a move to inspect the line.' : 'Your turn.')
  )
})
const isLineCompleted = computed(() => Boolean(board.value?.isLineCompleted))
const isThinking = computed(() => Boolean(board.value?.isThinking))
const canRollback = computed(() => Boolean(board.value?.canRollback))
const isEmpty = computed(() => {
  if (!store.isLoaded) return false
  const hasMoves = (node: Record<string, unknown>) =>
    Object.keys(node).some((key) => key !== 'name')
  return !hasMoves(store.repertoire.white) && !hasMoves(store.repertoire.black)
})

const openingTitle = computed(() => {
  const path =
    mode.value === 'edit'
      ? currentLine.value
      : replayLine.value.length
        ? replayLine.value
        : currentLine.value
  for (let index = path.length; index >= 0; index -= 1) {
    const name = store.getLineName(path.slice(0, index), store.currentColor)
    if (name) return name
  }
  return store.lineNames[path.join(' ')] || 'Your repertoire'
})

const openingDescription = computed(() => {
  if (mode.value === 'replay') return 'Replay the saved moves and notice the shape of the position.'
  if (mode.value === 'edit') return 'Build this line one move at a time.'
  return 'Play the moves you have prepared from memory.'
})

function moveNotation(move: string, index: number) {
  return `${Math.floor(index / 2) + 1}${index % 2 === 0 ? '. ' : '… '}${move}`
}

function setMode(nextMode: PracticeMode) {
  board.value?.setMode?.(nextMode)
}

function handleModeChange(nextMode: PracticeMode) {
  if (nextMode === 'train' && mode.value === 'replay') board.value?.trainLine?.()
  else setMode(nextMode)
}

function handleSeek(index: number) {
  if (mode.value === 'replay') board.value?.seekReplay?.(index)
}

function showToast(message: string, type: ToastType) {
  toastRef.value?.addToast(message, type)
}

function handleKeydown(event: KeyboardEvent) {
  const target = event.target as HTMLElement | null
  const tagName = target?.tagName
  if (
    target?.isContentEditable ||
    (tagName && ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(tagName))
  )
    return
  if (mode.value !== 'replay' || replayLength.value === 0) return
  if (event.key === 'ArrowLeft') {
    event.preventDefault()
    handleSeek(Math.max(0, replayIndex.value - 1))
  } else if (event.key === 'ArrowRight') {
    event.preventDefault()
    handleSeek(Math.min(replayLength.value, replayIndex.value + 1))
  } else if (event.key === 'Home') {
    event.preventDefault()
    handleSeek(0)
  } else if (event.key === 'End') {
    event.preventDefault()
    handleSeek(replayLength.value)
  }
}

onMounted(async () => {
  window.addEventListener('keydown', handleKeydown)
  if (!store.isLoaded && !store.loading) await store.loadRepertoire()
})

onUnmounted(() => window.removeEventListener('keydown', handleKeydown))
</script>

<template>
  <div class="practice-shell">
    <header class="app-header">
      <div class="brand-lockup">
        <div class="brand-mark" aria-hidden="true">O</div>
        <div>
          <p class="brand-name">Opening practice</p>
          <p class="brand-subtitle">Build recall through repetition</p>
        </div>
      </div>
      <nav class="mode-selector" aria-label="Practice mode">
        <span class="mode-label">Mode</span>
        <div class="mode-options">
          <button
            v-for="item in [
              ['replay', 'Replay'],
              ['train', 'Train'],
              ['edit', 'Edit'],
            ] as const"
            :key="item[0]"
            class="mode-option"
            :class="{ selected: mode === item[0] }"
            type="button"
            :aria-pressed="mode === item[0]"
            @click="handleModeChange(item[0])"
          >
            {{ item[1] }}
          </button>
        </div>
      </nav>
    </header>

    <main class="app-layout">
      <aside class="repertoire-slot" aria-label="Repertoire"><RepertoirePanel /></aside>

      <section class="board-region" aria-labelledby="opening-title">
        <div class="board-heading">
          <div>
            <h1 id="opening-title">{{ openingTitle }}</h1>
            <p class="opening-description">{{ openingDescription }}</p>
          </div>
          <div class="player-badge" :class="currentColor">
            <span class="player-dot" aria-hidden="true"></span>
            {{ currentColor === 'white' ? 'Playing as White' : 'Playing as Black' }}
          </div>
        </div>

        <div class="board-stage">
          <ChessBoard ref="boardRef" class="board-card" @show-toast="showToast" />
          <div v-if="store.loading" class="board-state board-overlay" role="status">
            <span class="state-spinner" aria-hidden="true"></span>
            <strong>Loading repertoire</strong>
            <span>Getting your saved lines ready…</span>
          </div>
          <div
            v-else-if="store.loadError && !store.isLoaded"
            class="board-state board-overlay error-state"
            role="alert"
          >
            <strong>Couldn’t load your repertoire</strong>
            <span>{{ store.loadError }}</span>
            <button class="state-action" type="button" @click="store.loadRepertoire">
              Try again
            </button>
          </div>
          <div v-else-if="isEmpty && mode !== 'edit'" class="board-state board-overlay empty-state">
            <strong>Your repertoire is empty</strong>
            <span>Switch to Edit mode to add your first opening line.</span>
            <button class="state-action" type="button" @click="handleModeChange('edit')">
              Open Edit mode
            </button>
          </div>
          <p v-if="store.loadError && store.isLoaded" class="load-warning" role="status">
            {{ store.loadError }} Using the bundled repertoire instead.
          </p>
        </div>

        <div class="replay-tools">
          <div class="replay-toolbar" aria-label="Move navigation">
            <button
              type="button"
              aria-label="First move"
              :disabled="mode !== 'replay' || replayLength === 0"
              @click="handleSeek(0)"
            >
              |‹
            </button>
            <button
              type="button"
              aria-label="Previous move"
              :disabled="mode !== 'replay' || replayIndex <= 0"
              @click="handleSeek(replayIndex - 1)"
            >
              ‹
            </button>
            <span class="replay-position">{{
              mode === 'replay' && replayLength ? `${replayIndex} / ${replayLength}` : 'Training'
            }}</span>
            <button
              type="button"
              aria-label="Next move"
              :disabled="mode !== 'replay' || replayIndex >= replayLength"
              @click="handleSeek(replayIndex + 1)"
            >
              ›
            </button>
            <button
              type="button"
              aria-label="Last move"
              :disabled="mode !== 'replay' || replayLength === 0"
              @click="handleSeek(replayLength)"
            >
              ›|
            </button>
          </div>
          <p class="keyboard-hint">Use <kbd>←</kbd> <kbd>→</kbd> to step through the line</p>
        </div>

        <ol v-if="displayedMoves.length" class="move-list" aria-label="Opening line moves">
          <li v-for="(move, index) in displayedMoves" :key="`${index}-${move}`">
            <button
              type="button"
              :class="{ selected: index === activeMoveIndex }"
              :aria-current="index === activeMoveIndex ? 'step' : undefined"
              :disabled="mode !== 'replay'"
              @click="handleSeek(index + 1)"
            >
              {{ moveNotation(move, index) }}
            </button>
          </li>
        </ol>
        <p v-else class="line-placeholder">Select a line from your repertoire to see its moves.</p>
      </section>

      <ControlsPanel
        class="controls-slot"
        :mode="mode"
        :current-color="currentColor"
        :status-text="statusText"
        :is-line-completed="isLineCompleted"
        :is-thinking="isThinking"
        :can-rollback="canRollback"
        :move-count="moveCount"
        :replay-index="replayIndex"
        :replay-length="replayLength"
        @new-session="board?.newSession?.()"
        @train-line="board?.trainLine?.()"
        @return-replay="setMode('replay')"
        @hint="board?.hint?.()"
        @rollback="board?.rollback?.()"
      />
    </main>

    <ToastNotification ref="toastRef" />
  </div>
</template>

<style scoped>
.practice-shell {
  min-height: 100vh;
  background: var(--bg);
}
.app-header {
  display: flex;
  min-height: 4.6rem;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-5);
  padding: 0 var(--space-6);
  background: var(--surface);
  border-bottom: 1px solid var(--border);
}
.brand-lockup,
.mode-selector,
.mode-options,
.player-badge,
.replay-toolbar {
  display: flex;
  align-items: center;
}
.brand-lockup {
  gap: var(--space-3);
}
.brand-mark {
  display: grid;
  width: 2rem;
  height: 2rem;
  place-items: center;
  color: var(--on-accent);
  background: var(--accent);
  border-radius: var(--radius-sm);
  font-weight: 800;
}
.brand-name,
.brand-subtitle,
.opening-description,
.keyboard-hint,
.line-placeholder {
  margin: 0;
}
.brand-name {
  color: var(--text);
  font-size: 0.9rem;
  font-weight: 750;
}
.brand-subtitle,
.opening-description,
.keyboard-hint,
.line-placeholder {
  color: var(--text-muted);
  font-size: 0.78rem;
}
.mode-selector {
  gap: var(--space-3);
}
.mode-label {
  color: var(--text-muted);
  font-size: 0.75rem;
  font-weight: 650;
}
.mode-options {
  gap: 0.15rem;
  padding: 0.2rem;
  background: var(--surface-muted);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}
.mode-option {
  min-width: 4.2rem;
  padding: 0.4rem 0.66rem;
  color: var(--text-muted);
  background: transparent;
  border-radius: 0.3rem;
  cursor: pointer;
  font-size: 0.78rem;
  font-weight: 680;
}
.mode-option:hover,
.mode-option.selected {
  color: var(--accent-strong);
}
.mode-option.selected {
  background: var(--surface);
  box-shadow: var(--shadow-sm);
}
.app-layout {
  display: grid;
  min-height: calc(100vh - 4.6rem);
  grid-template-columns: minmax(13rem, 18rem) minmax(0, 1fr) minmax(15rem, 18rem);
}
.repertoire-slot,
.controls-slot {
  min-width: 0;
  min-height: 0;
  background: var(--surface);
}
.repertoire-slot {
  border-right: 1px solid var(--border);
}
.repertoire-slot :deep(.repertoire-panel) {
  width: 100%;
  height: 100%;
  border: 0;
}
.board-region {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  align-items: center;
  padding: clamp(var(--space-5), 3vw, var(--space-8));
  overflow: auto;
  background: var(--bg);
}
.board-heading,
.board-stage,
.replay-tools,
.move-list,
.line-placeholder {
  width: min(100%, 42rem);
}
.board-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-4);
  margin-bottom: var(--space-5);
}
h1 {
  margin: 0;
  color: var(--text);
  font-size: clamp(1.35rem, 2vw, 1.8rem);
  font-weight: 760;
  letter-spacing: -0.035em;
  line-height: 1.15;
}
.opening-description {
  margin-top: var(--space-2);
}
.player-badge {
  flex: 0 0 auto;
  gap: var(--space-2);
  padding: 0.42rem 0.62rem;
  color: var(--text-muted);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 680;
}
.player-dot {
  width: 0.46rem;
  height: 0.46rem;
  border-radius: 50%;
  background: var(--text-muted);
}
.player-badge.white .player-dot {
  background: #fff;
  box-shadow: inset 0 0 0 1px rgb(0 0 0 / 20%);
}
.player-badge.black .player-dot {
  background: #1b2431;
}
.board-stage {
  position: relative;
  display: flex;
  justify-content: center;
}
.board-card {
  display: flex;
  width: 100%;
  justify-content: center;
  padding: var(--space-4);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-md);
}
.board-state {
  display: flex;
  min-height: 20rem;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  padding: var(--space-8);
  color: var(--text-muted);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  text-align: center;
}
.board-overlay {
  position: absolute;
  inset: 0;
  width: 100%;
  min-height: 100%;
  background: color-mix(in srgb, var(--surface) 96%, transparent);
}
.board-state strong {
  color: var(--text);
  font-size: 1rem;
}
.error-state strong {
  color: var(--danger);
}
.state-spinner {
  width: 1.4rem;
  height: 1.4rem;
  border: 2px solid var(--border);
  border-top-color: var(--accent);
  border-radius: 50%;
  animation: spin 700ms linear infinite;
}
.state-action {
  margin-top: var(--space-3);
  padding: 0.55rem 0.8rem;
  color: var(--accent-strong);
  background: var(--accent-soft);
  border: 1px solid var(--accent);
  border-radius: var(--radius-sm);
  cursor: pointer;
  font-size: 0.8rem;
  font-weight: 700;
}
.load-warning {
  position: absolute;
  right: var(--space-3);
  bottom: var(--space-3);
  left: var(--space-3);
  padding: 0.5rem 0.7rem;
  color: var(--warning);
  background: var(--warning-soft);
  border: 1px solid var(--warning);
  border-radius: var(--radius-sm);
  font-size: 0.73rem;
}
.replay-tools {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  padding: var(--space-4) 0 var(--space-3);
}
.replay-toolbar {
  gap: 0.2rem;
  padding: 0.2rem;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}
.replay-toolbar button {
  display: grid;
  width: 2rem;
  height: 2rem;
  place-items: center;
  color: var(--text);
  background: transparent;
  border-radius: 0.3rem;
  cursor: pointer;
  font-size: 1rem;
}
.replay-toolbar button:hover:not(:disabled) {
  color: var(--accent-strong);
  background: var(--accent-soft);
}
.replay-position {
  min-width: 4.6rem;
  color: var(--text-muted);
  font-size: 0.74rem;
  text-align: center;
}
kbd {
  padding: 0.08rem 0.28rem;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 0.25rem;
  font-size: 0.75rem;
}
.move-list {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  padding: 0 0 var(--space-3);
  margin: 0;
  list-style: none;
}
.move-list button {
  padding: 0.4rem 0.58rem;
  color: var(--text-muted);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  cursor: pointer;
  font-size: 0.76rem;
}
.move-list button:hover:not(:disabled),
.move-list button.selected {
  color: var(--accent-strong);
  background: var(--accent-soft);
  border-color: var(--accent);
}
.line-placeholder {
  padding: var(--space-4) 0;
  text-align: center;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
@media (max-width: 1080px) {
  .app-layout {
    grid-template-columns: minmax(13rem, 15.5rem) minmax(0, 1fr);
  }
  .controls-slot {
    grid-column: 2;
    border-top: 1px solid var(--border);
  }
}
@media (max-width: 760px) {
  .app-header {
    min-height: auto;
    align-items: flex-start;
    flex-direction: column;
    padding: var(--space-4);
  }
  .mode-selector {
    width: 100%;
    flex-wrap: wrap;
    justify-content: space-between;
  }
  .mode-options {
    flex: 1;
  }
  .mode-option {
    min-width: 0;
    flex: 1;
    padding-inline: 0.3rem;
  }
  .app-layout {
    display: flex;
    flex-direction: column;
  }
  .board-region {
    order: 1;
    padding: var(--space-4);
  }
  .controls-slot {
    order: 2;
  }
  .repertoire-slot {
    order: 3;
    min-height: 15rem;
    border-top: 1px solid var(--border);
    border-right: 0;
  }
  .board-heading {
    flex-direction: column;
  }
  .player-badge {
    align-self: flex-start;
  }
  .replay-tools {
    align-items: flex-start;
    flex-direction: column;
    gap: var(--space-2);
  }
  .replay-toolbar {
    flex-wrap: wrap;
  }
}
</style>
