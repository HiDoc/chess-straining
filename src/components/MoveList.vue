<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { displayMove, numberedMoves } from '../composables/notation'

const props = defineProps<{ moves: string[]; activeIndex: number; canSeek: boolean }>()
const emit = defineEmits<{ seek: [index: number] }>()

const list = ref<HTMLElement | null>(null)
const pairs = computed(() =>
  Array.from({ length: Math.ceil(props.moves.length / 2) }, (_, row) =>
    props.moves.slice(row * 2, row * 2 + 2),
  ),
)

watch(
  () => props.activeIndex,
  async () => {
    await nextTick()
    const active = list.value?.querySelector<HTMLElement>('.selected')
    // Scrolls the list alone: scrollIntoView would also move the page on a phone.
    if (list.value && active) list.value.scrollTop = active.offsetTop - list.value.clientHeight / 2
  },
)
</script>

<template>
  <ol ref="list" class="move-list" aria-label="Opening line moves">
    <li v-for="(pair, row) in pairs" :key="row">
      <span class="move-number" aria-hidden="true">{{ row + 1 }}.</span>
      <button
        v-for="(move, side) in pair"
        :key="side"
        type="button"
        :aria-label="numberedMoves([move], row * 2 + side)"
        :class="[
          side === 0 ? 'light-move' : 'dark-move',
          { selected: row * 2 + side === activeIndex },
        ]"
        :aria-current="row * 2 + side === activeIndex ? 'step' : undefined"
        :disabled="!canSeek"
        @click="emit('seek', row * 2 + side + 1)"
      >
        {{ displayMove(move) }}
      </button>
    </li>
  </ol>
</template>

<style scoped>
.move-list {
  position: relative;
  /* Room for the ring around the selected move. */
  padding: 3px;
  margin: 0;
  overflow-y: auto;
  list-style: none;
}
li {
  display: grid;
  grid-template-columns: 2.2rem minmax(0, 1fr) minmax(0, 1fr);
  align-items: center;
  gap: var(--space-2);
  margin-bottom: var(--space-1);
}
.move-number {
  color: var(--text-muted);
  font-size: 0.8rem;
  font-variant-numeric: tabular-nums;
  text-align: right;
  padding-right: var(--space-1);
}
button {
  min-height: 2rem;
  padding: 0 var(--space-2);
  border-radius: 0.3rem;
  cursor: pointer;
  font-size: 0.86rem;
  font-weight: 600;
  text-align: left;
}
/* The moves played in training are there to be read, not to be pressed. */
button:disabled {
  cursor: default;
  opacity: 1;
}
button:hover:not(:disabled),
button.selected {
  border-color: var(--accent);
  box-shadow: 0 0 0 2px var(--accent);
}
</style>
