<script setup lang="ts">
import { onMounted, ref } from 'vue'
import SessionResults from './SessionResults.vue'
import { useTrainingDraw, type DrawnLine } from '../stores/trainingDraw'

const props = defineProps<{ isSessionComplete: boolean; mistakes: number }>()
const emit = defineEmits<{
  answer: [exclude: boolean]
  restart: []
  review: [line: DrawnLine]
  close: []
}>()

const draw = useTrainingDraw()
const suggested = ref<HTMLElement | null>(null)

// A line with a mistake is worth seeing again, so "No" is then the button Enter presses.
function suggest(isSuggested: boolean) {
  return (element: unknown) => {
    if (isSuggested && element instanceof HTMLElement) suggested.value = element
  }
}
onMounted(() => suggested.value?.focus({ preventScroll: true }))
</script>

<template>
  <div class="popup" role="dialog" aria-labelledby="popup-title" @keydown.esc="emit('close')">
    <template v-if="props.isSessionComplete">
      <h2 id="popup-title">
        {{ draw.sessionRemaining.length ? 'Session results' : 'Session complete!' }}
      </h2>
      <SessionResults @review="emit('review', $event)" />
      <div class="actions">
        <button :ref="suggest(true)" class="primary" type="button" @click="emit('restart')">
          Start again
        </button>
      </div>
    </template>
    <template v-else>
      <h2 id="popup-title">Line complete!</h2>
      <p>
        {{ mistakes ? `${mistakes} ${mistakes === 1 ? 'mistake' : 'mistakes'}.` : 'No mistakes.' }}
        Exclude it from the draw?
      </p>
      <div class="actions">
        <button
          :ref="suggest(!mistakes)"
          :class="{ primary: !mistakes }"
          type="button"
          @click="emit('answer', true)"
        >
          Yes
        </button>
        <button
          :ref="suggest(mistakes > 0)"
          :class="{ primary: mistakes > 0 }"
          type="button"
          @click="emit('answer', false)"
        >
          No
        </button>
      </div>
    </template>
    <button class="close" type="button" @click="emit('close')">Look at the board</button>
  </div>
</template>

<style scoped>
.popup {
  position: absolute;
  z-index: 5;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: safe center;
  gap: var(--space-4);
  padding: var(--space-4);
  overflow-y: auto;
  background: color-mix(in srgb, var(--surface) 88%, transparent);
  border-radius: var(--radius-lg);
  text-align: center;
}
h2,
p {
  margin: 0;
}
h2 {
  color: var(--success);
  font-size: clamp(1.8rem, 6vw, 2.8rem);
  font-weight: 780;
  letter-spacing: -0.03em;
  line-height: 1.1;
}
p {
  color: var(--text);
  font-size: 1.05rem;
}
.actions {
  display: flex;
  gap: var(--space-3);
}
button {
  min-height: 2.95rem;
  color: var(--text);
  cursor: pointer;
  font-weight: 700;
}
.actions button {
  min-width: 7rem;
  padding: 0 var(--space-5);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}
.actions .primary {
  color: var(--on-accent);
  background: var(--accent);
  border-color: var(--accent);
}
.close {
  padding: 0 var(--space-3);
  color: var(--accent-strong);
  background: transparent;
}
</style>
