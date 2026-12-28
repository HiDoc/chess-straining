<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Chess } from 'chess.js'
import { useEngine } from '../composables/useEngine'
import { useRepertoireStore } from '../stores/repertoire'

type PracticeMode = 'replay' | 'train' | 'edit'
interface Props {
  mode: PracticeMode
  currentColor: 'white' | 'black'
  statusText: string
  isLineCompleted: boolean
  isThinking: boolean
  canRollback: boolean
  moveCount: number
  replayIndex: number
  replayLength: number
}
const props = defineProps<Props>()
const emit = defineEmits<{
  'new-session': []
  'train-line': []
  'return-replay': []
  hint: []
  rollback: []
}>()
const isDarkMode = ref(false)
const store = useRepertoireStore()
const isEngineOn = ref(false)

/** The position to advise on: none in training, where it would give the answer away. */
const engineFen = computed(() => {
  if (!isEngineOn.value || props.mode === 'train') return null
  const game = new Chess()
  for (const move of store.currentLine) game.move(move)
  return game.fen()
})
const { advice, failed } = useEngine(engineFen)
const adviceText = computed(() => {
  if (failed.value) return 'The engine could not start.'
  if (!advice.value) return 'Thinking…'
  const { score, move } = advice.value
  return move ? `${score} · best move ${move}` : 'No legal move in this position.'
})

function applyTheme() {
  document.documentElement.classList.toggle('dark-mode', isDarkMode.value)
  try {
    localStorage.setItem('darkMode', String(isDarkMode.value))
  } catch {
    // The visual preference still applies when storage is unavailable.
  }
}

onMounted(() => {
  try {
    isDarkMode.value = localStorage.getItem('darkMode') === 'true'
  } catch {
    isDarkMode.value = document.documentElement.classList.contains('dark-mode')
  }
  applyTheme()
})
</script>

<template>
  <aside class="controls-panel" aria-labelledby="controls-title">
    <div class="panel-header">
      <h2 id="controls-title">Practice controls</h2>
      <p class="panel-description">
        {{
          mode === 'replay'
            ? 'Step through a saved line.'
            : mode === 'train'
              ? 'Find the moves in your repertoire.'
              : 'Add moves to your repertoire.'
        }}
      </p>
    </div>
    <div class="panel-content">
      <section class="control-section" aria-labelledby="session-actions-title">
        <div class="section-heading">
          <h3 id="session-actions-title">Session</h3>
          <span
            v-if="isThinking"
            class="thinking-indicator"
            aria-label="Opponent is thinking"
          ></span>
        </div>
        <p class="status-message" :class="{ completed: isLineCompleted }" role="status">
          {{ isLineCompleted ? 'Line complete. Keep the pattern fresh.' : statusText }}
        </p>
        <div class="control-buttons">
          <button
            v-if="mode === 'train' && isLineCompleted"
            class="control-btn primary"
            type="button"
            @click="emit('train-line')"
          >
            Train again
          </button>
          <button class="control-btn secondary" type="button" @click="emit('new-session')">
            Train a random line
          </button>
          <button
            v-if="mode === 'replay'"
            class="control-btn primary"
            type="button"
            :disabled="replayLength === 0"
            @click="emit('train-line')"
          >
            Train this line
          </button>
          <button
            v-if="mode === 'train' && isLineCompleted"
            class="control-btn secondary"
            type="button"
            @click="emit('return-replay')"
          >
            Return to replay
          </button>
        </div>
      </section>

      <section v-if="mode === 'train'" class="control-section" aria-labelledby="move-actions-title">
        <h3 id="move-actions-title">Move actions</h3>
        <div class="control-buttons move-actions">
          <button
            class="control-btn quiet"
            type="button"
            :disabled="isLineCompleted || isThinking"
            @click="emit('hint')"
          >
            Show a hint
          </button>
          <button
            class="control-btn quiet"
            type="button"
            :disabled="!canRollback"
            @click="emit('rollback')"
          >
            Undo last move
          </button>
        </div>
      </section>

      <section class="control-section" aria-labelledby="session-details-title">
        <h3 id="session-details-title">Session details</h3>
        <dl class="session-details">
          <div>
            <dt>Playing as</dt>
            <dd>{{ currentColor === 'white' ? 'White' : 'Black' }}</dd>
          </div>
          <div>
            <dt>Moves played</dt>
            <dd>{{ moveCount }}</dd>
          </div>
          <div v-if="mode === 'replay'">
            <dt>Replay position</dt>
            <dd>{{ replayLength ? `${replayIndex} / ${replayLength}` : '—' }}</dd>
          </div>
        </dl>
      </section>

      <section v-if="mode !== 'train'" class="control-section" aria-labelledby="engine-title">
        <h3 id="engine-title">Engine</h3>
        <label class="theme-toggle">
          <input v-model="isEngineOn" type="checkbox" role="switch" :aria-checked="isEngineOn" />
          <span class="toggle-track" aria-hidden="true"><span class="toggle-thumb"></span></span>
          <span>Stockfish advice</span>
        </label>
        <p v-if="isEngineOn" class="status-message" role="status">{{ adviceText }}</p>
      </section>

      <section class="control-section appearance-section" aria-labelledby="appearance-title">
        <h3 id="appearance-title">Appearance</h3>
        <label class="theme-toggle">
          <input
            v-model="isDarkMode"
            type="checkbox"
            role="switch"
            :aria-checked="isDarkMode"
            @change="applyTheme"
          />
          <span class="toggle-track" aria-hidden="true"><span class="toggle-thumb"></span></span>
          <span>Dark theme</span>
        </label>
      </section>
    </div>
  </aside>
</template>

<style scoped>
.controls-panel {
  display: flex;
  min-width: 0;
  min-height: 0;
  width: 100%;
  flex-direction: column;
  overflow: hidden;
  background: var(--surface);
  border-left: 1px solid var(--border);
}
.panel-header {
  padding: var(--space-6) var(--space-5) var(--space-5);
  border-bottom: 1px solid var(--border);
}
h2,
h3,
p {
  margin: 0;
}
h2 {
  color: var(--text);
  font-size: 1.18rem;
  font-weight: 720;
}
h3 {
  color: var(--text);
  font-size: 0.82rem;
  font-weight: 720;
}
.panel-description {
  max-width: 28ch;
  margin-top: var(--space-2);
  color: var(--text-muted);
  font-size: 0.8rem;
}
.panel-content {
  min-height: 0;
  padding: var(--space-5);
  overflow-y: auto;
}
.control-section {
  padding: 0 0 var(--space-5);
  margin: 0 0 var(--space-5);
  border-bottom: 1px solid var(--border);
}
.control-section:last-child {
  padding-bottom: 0;
  margin-bottom: 0;
  border-bottom: 0;
}
.section-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  margin-bottom: var(--space-3);
}
.status-message {
  min-height: 2.55rem;
  margin-bottom: var(--space-3);
  color: var(--text-muted);
  font-size: 0.82rem;
}
.status-message.completed {
  color: var(--success);
  font-weight: 650;
}
.thinking-indicator {
  width: 0.46rem;
  height: 0.46rem;
  border-radius: 50%;
  background: var(--accent);
  animation: pulse 1.4s ease-out infinite;
}
.control-buttons {
  display: grid;
  gap: var(--space-2);
  margin-top: var(--space-3);
}
.control-btn {
  min-height: 2.5rem;
  padding: 0.62rem 0.85rem;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  cursor: pointer;
  font-size: 0.83rem;
  font-weight: 680;
  transition:
    background-color 150ms ease,
    border-color 150ms ease,
    transform 150ms ease;
}
.control-btn:hover:not(:disabled) {
  transform: translateY(-1px);
}
.control-btn.primary {
  color: var(--on-accent);
  background: var(--accent);
}
.control-btn.primary:hover:not(:disabled) {
  background: var(--accent-strong);
}
.control-btn.secondary {
  color: var(--accent-strong);
  background: var(--accent-soft);
  border-color: rgb(36 99 212 / 22%);
}
.control-btn.quiet {
  color: var(--text);
  background: var(--surface-muted);
  border-color: var(--border);
}
.control-btn.quiet:hover:not(:disabled),
.control-btn.secondary:hover:not(:disabled) {
  border-color: var(--accent);
}
.session-details {
  display: grid;
  gap: var(--space-2);
  margin: var(--space-3) 0 0;
}
.session-details div {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-3);
}
dt {
  color: var(--text-muted);
  font-size: 0.77rem;
}
dd {
  margin: 0;
  color: var(--text);
  font-size: 0.8rem;
  font-weight: 700;
  text-align: right;
}
.theme-toggle {
  position: relative;
  display: inline-flex;
  min-height: 2rem;
  align-items: center;
  gap: var(--space-3);
  margin-top: var(--space-2);
  color: var(--text-muted);
  cursor: pointer;
  font-size: 0.82rem;
}
.theme-toggle input {
  position: absolute;
  top: 0;
  left: 0;
  z-index: 1;
  width: 2.35rem;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}
.toggle-track {
  display: flex;
  width: 2.35rem;
  height: 1.35rem;
  align-items: center;
  padding: 0.18rem;
  border-radius: 999px;
  background: var(--border);
  pointer-events: none;
  transition: background-color 150ms ease;
}
.toggle-thumb {
  width: 0.98rem;
  height: 0.98rem;
  border-radius: 50%;
  background: var(--surface);
  box-shadow: var(--shadow-sm);
  transition: transform 150ms ease;
}
.theme-toggle input:checked + .toggle-track {
  background: var(--accent);
}
.theme-toggle input:checked + .toggle-track .toggle-thumb {
  transform: translateX(1rem);
}
.theme-toggle input:focus-visible + .toggle-track {
  outline: 3px solid var(--accent);
  outline-offset: 1px;
}
@keyframes pulse {
  70% {
    box-shadow: 0 0 0 0.42rem rgb(36 99 212 / 0);
  }
}
@media (max-width: 760px) {
  .controls-panel {
    border-top: 1px solid var(--border);
    border-left: 0;
  }
  .panel-header {
    padding: var(--space-5) var(--space-4) var(--space-4);
  }
  .panel-content {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-4);
    padding: var(--space-4);
  }
  .control-section {
    margin: 0;
  }
  .appearance-section {
    grid-column: 1 / -1;
  }
}
</style>
