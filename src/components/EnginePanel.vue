<script setup lang="ts">
import { ref } from 'vue'
import SwitchHeading from './SwitchHeading.vue'
import { MOVE_COUNTS, NO_LIMIT, THINKING_TIMES } from '../composables/engineSettings'
import { displayMove, numberedMoves } from '../composables/notation'
import { useEngineStore } from '../stores/engine'
import { useRepertoireStore } from '../stores/repertoire'

const store = useRepertoireStore()
const engine = useEngineStore()
const isConfiguring = ref(false)
</script>

<template>
  <section v-if="store.mode !== 'train'" aria-labelledby="engine-title">
    <SwitchHeading
      v-model="engine.isAdviceOn"
      title-id="engine-title"
      title="Engine"
      label="Stockfish advice"
    >
      <button
        class="settings-button"
        type="button"
        aria-label="Engine settings"
        title="Engine settings"
        aria-controls="engine-settings"
        :aria-expanded="isConfiguring"
        @click="isConfiguring = !isConfiguring"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <circle cx="12" cy="12" r="3.2" />
          <path
            d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M5.5 18.5l2.1-2.1M16.4 7.6l2.1-2.1"
          />
          <circle cx="12" cy="12" r="6.4" />
        </svg>
      </button>
    </SwitchHeading>

    <div v-if="isConfiguring" id="engine-settings" class="settings">
      <label>
        Thinking time
        <select v-model="engine.settings.thinkingMs">
          <option v-for="time in THINKING_TIMES" :key="time" :value="time">
            {{ time === NO_LIMIT ? 'No limit' : `${time / 1000} s` }}
          </option>
        </select>
      </label>
      <label>
        Moves suggested
        <select v-model="engine.settings.moves">
          <option v-for="count in MOVE_COUNTS" :key="count" :value="count">{{ count }}</option>
        </select>
      </label>
    </div>

    <div v-if="engine.isAdviceOn" class="advice">
      <p v-if="engine.failed" role="status">The engine could not start.</p>
      <p v-else-if="!engine.advice" role="status">Thinking…</p>
      <p v-else-if="!engine.advice.length" role="status">No legal move in this position.</p>
      <template v-else>
        <p>Depth {{ engine.depth }}</p>
        <ol>
          <li v-for="{ line, score } in engine.advice" :key="line[0]">
            <strong>{{ displayMove(line[0]) }}</strong> <span>{{ score }}</span>
            <p v-if="line.length > 1" class="continuation">
              {{ numberedMoves(line, store.currentLine.length) }}
            </p>
          </li>
        </ol>
      </template>
    </div>
  </section>
</template>

<style scoped>
.settings-button {
  display: grid;
  width: 2rem;
  height: 2rem;
  place-items: center;
  color: var(--text-muted);
  background: transparent;
  border-radius: var(--radius-sm);
  cursor: pointer;
}
.settings-button:hover,
.settings-button[aria-expanded='true'] {
  color: var(--accent-strong);
  background: var(--accent-soft);
}
.settings-button svg {
  width: 1.2rem;
  height: 1.2rem;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-width: 1.7;
}
.settings {
  display: grid;
  gap: var(--space-2);
  padding: var(--space-3);
  margin-top: var(--space-3);
  background: var(--surface-muted);
  border-radius: var(--radius-sm);
}
.settings label,
li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0 var(--space-3);
}
.settings label {
  color: var(--text);
  font-size: 0.8rem;
}
select {
  min-height: 2rem;
  padding: 0 var(--space-2);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}
.advice {
  margin-top: var(--space-3);
  color: var(--text-muted);
  font-size: 0.82rem;
  font-variant-numeric: tabular-nums;
}
.advice p,
ol {
  padding: 0;
  margin: 0;
}
ol {
  display: grid;
  gap: var(--space-1);
  list-style: none;
}
strong {
  color: var(--text);
}
.continuation {
  width: 100%;
}
</style>
