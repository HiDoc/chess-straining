<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import AppHeader from '../components/AppHeader.vue'
import ChessBoard from '../components/ChessBoard.vue'
import ControlsPanel from '../components/ControlsPanel.vue'
import MoveList from '../components/MoveList.vue'
import PanelResizer from '../components/PanelResizer.vue'
import RepertoirePanel from '../components/RepertoirePanel.vue'
import ToastNotification from '../components/ToastNotification.vue'
import { useRepertoireStore, type SessionMode } from '../stores/repertoire'

type PlayerColor = 'white' | 'black'
type ToastType = 'success' | 'error' | 'info'

const store = useRepertoireStore()
const boardRef = ref<InstanceType<typeof ChessBoard> | null>(null)
const toastRef = ref<InstanceType<typeof ToastNotification> | null>(null)
const board = computed(() => boardRef.value)
const panelWidth = ref<number | null>(null)
const panelColumn = computed(() =>
  panelWidth.value === null
    ? undefined
    : `clamp(13rem, ${panelWidth.value}px, var(--widest-panel))`,
)

const mode = computed(() => store.mode)
/** Replay and Explore have a line to step through. */
const canSeek = computed(() => mode.value === 'replay' || mode.value === 'explore')
const replayLine = computed(() => Array.from(board.value?.replayLine ?? []))
const replayIndex = computed(() => Math.max(0, board.value?.replayIndex ?? 0))
const currentLine = computed(() => store.currentLine ?? [])
const displayedMoves = computed(() => (canSeek.value ? replayLine.value : currentLine.value))
const activeMoveIndex = computed(() => currentLine.value.length - 1)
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
const hintStep = computed(() => {
  const hint = board.value?.hintShown
  if (!hint) return 'none'
  return hint.dest ? 'solution' : 'piece'
})
const isEmpty = computed(() => {
  if (!store.isLoaded) return false
  const hasMoves = (node: Record<string, unknown>) =>
    Object.keys(node).some((key) => key !== 'name')
  return !hasMoves(store.repertoire.white) && !hasMoves(store.repertoire.black)
})

const openingTitle = computed(() => {
  // In training, a note further on in the line could give a move away.
  const path = canSeek.value && replayLine.value.length ? replayLine.value : currentLine.value
  for (let index = path.length; index >= 0; index -= 1) {
    const name = store.getLineName(path.slice(0, index), store.currentColor)
    if (name) return name
  }
  return store.lineNames[path.join(' ')] || 'Your repertoire'
})

const replaySteps = computed(() => {
  const [index, length] = [replayIndex.value, replayLength.value]
  return [
    { label: 'First move', icon: '|‹', to: 0, disabled: length === 0 },
    { label: 'Previous move', icon: '‹', to: index - 1, disabled: index <= 0 },
    { label: 'Next move', icon: '›', to: index + 1, disabled: index >= length },
    { label: 'Last move', icon: '›|', to: length, disabled: length === 0 },
  ]
})

function setMode(nextMode: SessionMode) {
  board.value?.setMode(nextMode)
}

function handleSeek(index: number) {
  if (canSeek.value) board.value?.seekReplay(index)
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
  if (!canSeek.value || replayLength.value === 0) return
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
    <AppHeader
      :mode="mode"
      :title="openingTitle"
      :current-color="currentColor"
      @change-mode="setMode"
    />

    <main class="app-layout" :style="{ '--panel-column': panelColumn }">
      <aside class="repertoire-slot" aria-label="Repertoire">
        <RepertoirePanel @train-from="board?.trainFrom($event)" />
        <PanelResizer v-model="panelWidth" />
      </aside>

      <section class="board-region" aria-labelledby="opening-title">
        <div class="board-layout">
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
            <div
              v-else-if="isEmpty && mode !== 'edit'"
              class="board-state board-overlay empty-state"
            >
              <strong>Your repertoire is empty</strong>
              <span>Switch to Edit mode to add your first opening line.</span>
              <button class="state-action" type="button" @click="setMode('edit')">
                Open Edit mode
              </button>
            </div>
            <p v-if="store.loadError && store.isLoaded" class="load-warning" role="status">
              {{ store.loadError }} Using the bundled repertoire instead.
            </p>
          </div>

          <div class="replay-tools">
            <div class="replay-toolbar" aria-label="Move navigation">
              <template v-for="step in replaySteps" :key="step.label">
                <span v-if="step.label === 'Next move'" class="replay-position">{{
                  canSeek && replayLength
                    ? `${replayIndex} / ${replayLength}`
                    : mode === 'edit'
                      ? 'Editing'
                      : 'Training'
                }}</span>
                <button
                  type="button"
                  :aria-label="step.label"
                  :disabled="!canSeek || step.disabled"
                  @click="handleSeek(step.to)"
                >
                  {{ step.icon }}
                </button>
              </template>
            </div>
            <p v-if="canSeek" class="keyboard-hint">
              Use <kbd>←</kbd> <kbd>→</kbd> to step through the line
            </p>
          </div>

          <div class="moves">
            <MoveList
              v-if="displayedMoves.length"
              :moves="displayedMoves"
              :active-index="activeMoveIndex"
              :can-seek="canSeek"
              @seek="handleSeek"
            />
            <p v-else class="line-placeholder">
              {{
                mode === 'replay'
                  ? 'Select a line from your repertoire to see its moves.'
                  : 'The moves appear here as they are played.'
              }}
            </p>
          </div>
        </div>
      </section>

      <ControlsPanel
        class="controls-slot"
        :mode="mode"
        :current-color="currentColor"
        :status-text="statusText"
        :is-line-completed="isLineCompleted"
        :is-thinking="isThinking"
        :can-rollback="canRollback"
        :can-cancel-opponent="Boolean(board?.canCancelOpponent)"
        :can-add-explored="Boolean(board?.canAddExplored)"
        :hint-step="hintStep"
        :move-count="moveCount"
        :replay-index="replayIndex"
        :replay-length="replayLength"
        @new-session="board?.newSession()"
        @train-line="board?.trainLine()"
        @train-whole-repertoire="board?.trainWholeRepertoire()"
        @return-replay="setMode('replay')"
        @hint="board?.hint()"
        @rollback="board?.rollback()"
        @cancel-opponent-move="board?.cancelOpponentMove()"
        @add-explored="board?.addExplored()"
        @return-to-start="board?.returnToStart()"
      />
    </main>

    <ToastNotification ref="toastRef" />
  </div>
</template>

<style scoped>
.practice-shell {
  --header-height: 4.6rem;
  min-height: 100vh;
  background: var(--bg);
}
.replay-toolbar {
  display: flex;
  align-items: center;
}
.keyboard-hint,
.line-placeholder {
  margin: 0;
  color: var(--text-muted);
  font-size: 0.78rem;
}
.app-layout {
  /* Leaves 24rem for the board, and 18rem for the controls beside it. */
  --widest-panel: calc(100vw - 42rem);
  display: grid;
  min-height: calc(100vh - var(--header-height));
  grid-template-columns:
    var(--panel-column, minmax(13rem, 18rem)) minmax(0, 1fr)
    minmax(15rem, 18rem);
}
.repertoire-slot,
.controls-slot {
  min-width: 0;
  min-height: 0;
  background: var(--surface);
}
.repertoire-slot {
  position: relative;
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
  padding: var(--space-4);
  overflow: auto;
  background: var(--bg);
  container: board / inline-size;
}
.board-layout {
  /* As large as the window allows with the replay buttons still in view: 11rem is what surrounds
     the board below the header. */
  --board-width: min(42rem, max(18rem, 100dvh - var(--header-height) - 11rem));
  display: grid;
  width: 100%;
  grid-template-columns: minmax(0, var(--board-width));
  justify-content: center;
}
/* The moves go beside the board where there is room, and scroll there on their own. */
@container board (min-width: 48rem) {
  .board-layout {
    grid-template-columns: minmax(0, var(--board-width)) 13rem;
    column-gap: var(--space-4);
  }
  .moves {
    position: relative;
    grid-row: 1;
    grid-column: 2;
  }
  .moves > * {
    position: absolute;
    inset: 0;
  }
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
  padding: var(--space-3);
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
  padding: var(--space-3) 0;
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
.line-placeholder {
  padding: var(--space-4) 0;
  text-align: center;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
/* Beside each other, the three columns scroll on their own, so the board stays in place. */
@media (min-width: 1081px) {
  .practice-shell {
    display: flex;
    height: 100dvh;
    flex-direction: column;
  }
  .app-layout {
    min-height: 0;
    flex: 1;
    grid-template-rows: minmax(0, 1fr);
  }
}
@media (max-width: 1080px) {
  .app-layout {
    --widest-panel: calc(100vw - 24rem);
    grid-template-columns: var(--panel-column, minmax(13rem, 15.5rem)) minmax(0, 1fr);
  }
  .controls-slot {
    grid-column: 2;
    border-top: 1px solid var(--border);
  }
}
@media (max-width: 760px) {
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
