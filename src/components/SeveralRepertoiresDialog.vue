<script setup lang="ts">
import { ref } from 'vue'
import AppDialog from './AppDialog.vue'
import { useLibraryStore } from '../stores/library'
import { useTrainingDraw } from '../stores/trainingDraw'

const emit = defineEmits<{ train: [repertoires: string[]]; cancel: [] }>()
const draw = useTrainingDraw()
const choices = useLibraryStore().entries.map(({ id, name }) => ({
  id,
  name,
  count: draw.linesIn(id).length,
}))
const chosen = ref(
  draw.several.length
    ? [...draw.several]
    : choices.filter(({ count }) => count).map(({ id }) => id),
)
const error = ref('')

function confirm() {
  if (chosen.value.length) emit('train', chosen.value)
  else error.value = 'Choose at least one repertoire.'
}
</script>

<template>
  <AppDialog
    title="Train several repertoires"
    help="Lines are drawn from all of them. The board turns to the side of each line."
    :error="error"
    confirm-label="Start session"
    @confirm="confirm"
    @cancel="emit('cancel')"
  >
    <ul class="choices">
      <li v-for="{ id, name, count } in choices" :key="id">
        <label>
          <input v-model="chosen" type="checkbox" :value="id" :disabled="!count" />
          <span class="name">{{ name }}</span>
          <span class="count">{{ count }} {{ count === 1 ? 'line' : 'lines' }}</span>
        </label>
      </li>
    </ul>
  </AppDialog>
</template>

<style scoped>
.choices {
  max-height: 50vh;
  padding: 0;
  margin: 0 0 var(--space-4);
  overflow-y: auto;
  list-style: none;
}
label {
  display: flex;
  min-height: 2.75rem;
  align-items: center;
  gap: var(--space-3);
  cursor: pointer;
  font-size: 0.86rem;
}
label:has(:disabled) {
  color: var(--text-muted);
  cursor: default;
}
input {
  width: 1.1rem;
  height: 1.1rem;
  flex: none;
  accent-color: var(--accent);
}
.name {
  min-width: 0;
  flex: 1;
  overflow-wrap: anywhere;
}
.count {
  color: var(--text-muted);
  font-size: 0.78rem;
  font-variant-numeric: tabular-nums;
}
</style>
