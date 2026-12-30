<script setup lang="ts">
import { computed } from 'vue'
import type { SessionMode } from '../stores/repertoire'

const props = defineProps<{
  mode: SessionMode
  canSeek: boolean
  index: number
  length: number
}>()
const emit = defineEmits<{ seek: [index: number] }>()

const steps = computed(() => {
  const { index, length } = props
  return [
    { label: 'First move', icon: '|‹', to: 0, disabled: length === 0 },
    { label: 'Previous move', icon: '‹', to: index - 1, disabled: index <= 0 },
    { label: 'Next move', icon: '›', to: index + 1, disabled: index >= length },
    { label: 'Last move', icon: '›|', to: length, disabled: length === 0 },
  ]
})
</script>

<template>
  <div class="replay-tools">
    <div class="replay-toolbar" aria-label="Move navigation">
      <template v-for="step in steps" :key="step.label">
        <span v-if="step.label === 'Next move'" class="replay-position">{{
          canSeek && length ? `${index} / ${length}` : mode === 'edit' ? 'Editing' : 'Training'
        }}</span>
        <button
          type="button"
          :aria-label="step.label"
          :disabled="!canSeek || step.disabled"
          @click="emit('seek', step.to)"
        >
          {{ step.icon }}
        </button>
      </template>
    </div>
    <p v-if="canSeek" class="keyboard-hint">
      Use <kbd>←</kbd> <kbd>→</kbd> to step through the line
    </p>
  </div>
</template>

<style scoped>
.keyboard-hint {
  margin: 0;
  color: var(--text-muted);
  font-size: 0.78rem;
}
.replay-tools {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  padding: var(--space-3) 0;
}
.replay-toolbar {
  display: flex;
  align-items: center;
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
@media (max-width: 760px) {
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
