<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import EnginePanel from './EnginePanel.vue'
import MostPlayedPanel from './MostPlayedPanel.vue'
import SeveralRepertoiresDialog from './SeveralRepertoiresDialog.vue'
import SwitchHeading from './SwitchHeading.vue'
import { isFrenchNotation, numberedMoves, setFrenchNotation } from '../composables/notation'
import { useEngineStore } from '../stores/engine'
import { useLibraryStore } from '../stores/library'
import type { SessionMode } from '../stores/repertoire'
import { useTrainingDraw } from '../stores/trainingDraw'

interface Props {
  mode: SessionMode
  isLineCompleted: boolean
  isThinking: boolean
  canRollback: boolean
  canCancelOpponent: boolean
  canAddExplored: boolean
  /** What the hint button did last. */
  hintStep: 'none' | 'piece' | 'solution'
  replayIndex: number
  replayLength: number
}
const props = defineProps<Props>()
const emit = defineEmits<{
  'new-session': []
  'train-line': []
  'train-whole-repertoire': []
  'train-several': [repertoires: string[]]
  'end-session': []
  hint: []
  rollback: []
  'cancel-opponent-move': []
  'add-explored': []
  'return-to-start': []
}>()
const engine = useEngineStore()
const library = useLibraryStore()
const draw = useTrainingDraw()
const isChoosingSeveral = ref(false)
function trainSeveral(repertoires: string[]) {
  isChoosingSeveral.value = false
  emit('train-several', repertoires)
}
const descriptions: Record<SessionMode, string> = {
  replay: 'Step through a saved line.',
  train: 'Find the moves in your repertoire.',
  edit: 'Add moves to your repertoire.',
  explore: 'Try any move, for either side.',
}
const isMidLine = computed(() => props.replayIndex > 0 && props.replayIndex < props.replayLength)
const isDarkMode = ref(false)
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
watch(isDarkMode, applyTheme)
</script>

<template>
  <aside class="controls-panel" aria-labelledby="controls-title">
    <div class="panel-header">
      <h2 id="controls-title">Practice controls</h2>
      <p class="panel-description">
        {{ descriptions[mode] }}
      </p>
    </div>
    <div class="panel-content">
      <section class="control-section" aria-labelledby="session-actions-title">
        <h3 id="session-actions-title">Session</h3>
        <template v-if="mode === 'replay' || mode === 'train'">
          <p class="draw-count">
            {{ draw.sessionRemaining.length }} of {{ draw.sessionLines.length }} lines left in the
            draw
          </p>
          <p v-if="draw.several.length" class="draw-branch">Line from “{{ draw.openName }}”</p>
          <p v-if="draw.branch.length" class="draw-branch">
            Only lines after {{ numberedMoves(draw.branch) }}
          </p>
        </template>
        <div class="control-buttons">
          <button
            v-if="mode === 'train' && isLineCompleted"
            class="control-btn primary"
            type="button"
            @click="emit('train-line')"
          >
            Train again
          </button>
          <button
            v-if="mode !== 'explore'"
            class="control-btn secondary"
            type="button"
            @click="emit('new-session')"
          >
            Train a random line
          </button>
          <button
            v-if="mode !== 'explore' && library.entries.length > 1"
            class="control-btn quiet"
            type="button"
            @click="isChoosingSeveral = true"
          >
            Train several repertoires
          </button>
          <button
            v-if="
              (draw.branch.length || draw.several.length) && (mode === 'replay' || mode === 'train')
            "
            class="control-btn quiet"
            type="button"
            @click="emit('train-whole-repertoire')"
          >
            {{ draw.several.length ? 'Only this repertoire' : 'Whole repertoire' }}
          </button>
          <button
            v-if="mode === 'train'"
            class="control-btn quiet"
            type="button"
            :disabled="!draw.results.length"
            title="Shows the results of the lines finished so far"
            @click="emit('end-session')"
          >
            End session
          </button>
          <button
            v-if="mode === 'replay'"
            class="control-btn primary"
            type="button"
            :disabled="replayLength === 0"
            @click="emit('train-line')"
          >
            {{ isMidLine ? 'Train from here' : 'Train this line' }}
          </button>
          <template v-if="mode === 'explore'">
            <button
              class="control-btn primary"
              type="button"
              :disabled="!canAddExplored"
              @click="emit('add-explored')"
            >
              Add this line to the repertoire
            </button>
            <button class="control-btn secondary" type="button" @click="emit('return-to-start')">
              Back to the starting point
            </button>
          </template>
        </div>
      </section>

      <section
        v-if="mode === 'train' || mode === 'edit'"
        class="control-section"
        aria-labelledby="move-actions-title"
      >
        <h3 id="move-actions-title">Move actions</h3>
        <div class="control-buttons move-actions">
          <button
            v-if="mode === 'train'"
            class="control-btn quiet"
            type="button"
            :disabled="isLineCompleted || isThinking || hintStep === 'solution'"
            @click="emit('hint')"
          >
            {{ hintStep === 'none' ? 'Hint' : 'Solution' }}
          </button>
          <button
            class="control-btn quiet"
            type="button"
            :disabled="!canRollback"
            @click="emit('rollback')"
          >
            Undo last move
          </button>
          <button
            v-if="mode === 'train'"
            class="control-btn quiet"
            type="button"
            :disabled="!canCancelOpponent"
            title="The opponent plays another move from the lines left in the draw"
            @click="emit('cancel-opponent-move')"
          >
            Cancel opponent move
          </button>
        </div>
      </section>

      <section class="control-section" aria-labelledby="evaluation-title">
        <SwitchHeading
          v-model="engine.isBarOn"
          title-id="evaluation-title"
          title="Evaluation"
          label="Evaluation bar"
        />
      </section>
      <EnginePanel class="control-section" />
      <MostPlayedPanel class="control-section" />

      <section class="control-section appearance-section" aria-labelledby="appearance-title">
        <SwitchHeading
          v-model="isDarkMode"
          title-id="appearance-title"
          title="Appearance"
          label="Dark theme"
        />
        <SwitchHeading
          :model-value="isFrenchNotation"
          title-id="notation-title"
          title="Notation"
          label="French pieces: R D T F C"
          @update:model-value="setFrenchNotation"
        />
      </section>
    </div>
    <SeveralRepertoiresDialog
      v-if="isChoosingSeveral"
      @train="trainSeveral"
      @cancel="isChoosingSeveral = false"
    />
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
.draw-count {
  margin-top: var(--space-3);
}
.draw-count,
.draw-branch {
  color: var(--text-muted);
  font-size: 0.8rem;
  font-variant-numeric: tabular-nums;
}
.draw-branch {
  overflow-wrap: anywhere;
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
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr));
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
