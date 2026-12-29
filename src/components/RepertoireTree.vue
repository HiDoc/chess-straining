<script setup lang="ts">
import { computed, ref } from 'vue'
import RepertoireTreeNode from './RepertoireTreeNode.vue'
import { displayMove, numberedMoves } from '../composables/notation'
import { branchMatches, lineExists, moveEntries } from '../composables/repertoireLines'
import { useRepertoireStore, type RepertoireMove } from '../stores/repertoire'

const emit = defineEmits<{
  'delete-move': [path: string[]]
  'add-move': []
  navigate: [path: string[]]
  'edit-note': [path: string[]]
}>()
const repertoireStore = useRepertoireStore()
const searchQuery = ref('')
const selectedColor = computed(() => repertoireStore.currentColor)
const rootMoves = computed(() => moveEntries(repertoireStore.repertoire[selectedColor.value]))
const visibleRootMoves = computed(() => {
  const query = searchQuery.value.trim().toLocaleLowerCase()
  return rootMoves.value.filter(([move, node]) => branchMatches(move, node, query))
})
/** A move is added after the current one, which the tree highlights. */
const addLabel = computed(() => {
  const line = repertoireStore.currentLine
  if (!line.length) return 'Add first move'
  return `Add move after ${numberedMoves(line.slice(-1), line.length - 1)}`
})
const canAdd = computed(() =>
  lineExists(repertoireStore.repertoire[selectedColor.value], repertoireStore.currentLine),
)
function countLeaves(node: RepertoireMove): number {
  const entries = moveEntries(node)
  if (!entries.length) return 0
  return entries.reduce(
    (total, [, child]) => total + (moveEntries(child).length ? countLeaves(child) : 1),
    0,
  )
}
const totalLines = computed(() => countLeaves(repertoireStore.repertoire[selectedColor.value]))
</script>

<template>
  <label class="search-field"
    ><span>Search moves or notes</span
    ><input
      v-model="searchQuery"
      type="search"
      :placeholder="`e.g. Sicilian or ${displayMove('Nf3')}`"
      autocomplete="off"
  /></label>
  <section class="tree-section" aria-labelledby="tree-title">
    <div class="section-heading">
      <h3 id="tree-title">{{ selectedColor === 'white' ? 'White' : 'Black' }} lines</h3>
      <span class="tree-count">{{ totalLines }} {{ totalLines === 1 ? 'line' : 'lines' }}</span>
    </div>
    <button
      v-if="repertoireStore.mode !== 'train' && !repertoireStore.isLoading"
      type="button"
      class="add-button"
      :disabled="!canAdd"
      @click="emit('add-move')"
    >
      {{ addLabel }}
    </button>
    <div v-if="repertoireStore.isLoading" class="empty-state">Loading repertoire…</div>
    <div v-else-if="rootMoves.length === 0" class="empty-state">
      <strong>No {{ selectedColor }} lines yet</strong
      ><span>Type a first move, or play one on the board in Edit mode.</span>
    </div>
    <div v-else-if="visibleRootMoves.length === 0" class="empty-state">
      <strong>No matching lines</strong><span>Try a different move or note.</span>
    </div>
    <div
      v-else
      class="tree-container repertoire-tree"
      role="tree"
      aria-label="Repertoire move tree"
    >
      <RepertoireTreeNode
        v-for="[move, node] in visibleRootMoves"
        :key="move"
        :move="move"
        :children="node"
        :depth="0"
        :path="[move]"
        :current-line="repertoireStore.currentLine"
        :filter-query="searchQuery"
        @delete-move="emit('delete-move', $event)"
        @navigate-to-position="emit('navigate', $event)"
        @edit-note="emit('edit-note', $event)"
      />
    </div>
  </section>
</template>

<style scoped>
.search-field {
  display: grid;
  gap: 0.35rem;
  color: var(--text-muted);
  font-size: 0.75rem;
  font-weight: 700;
}
.search-field input {
  width: 100%;
  min-height: 2.45rem;
  padding: 0.5rem 0.65rem;
  border: 1px solid var(--border);
  border-radius: 0.4rem;
  background: var(--surface);
  color: var(--text);
  font: inherit;
}
.tree-section {
  margin-top: 1.25rem;
}
.section-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
  margin-bottom: 0.5rem;
}
.section-heading h3 {
  font-size: 0.8rem;
  font-weight: 750;
}
.tree-count {
  color: var(--text-muted);
  font-size: 0.75rem;
}
.tree-container {
  padding: 0.2rem 0;
  overflow-x: auto;
}
.empty-state {
  display: grid;
  gap: 0.35rem;
  padding: 1.25rem 0.5rem;
  color: var(--text-muted, #536276);
  font-size: 0.8rem;
  text-align: center;
}
.empty-state strong {
  color: var(--text, #172033);
  font-size: 0.9rem;
}
.add-button {
  width: 100%;
  min-height: 2.45rem;
  margin-bottom: 0.5rem;
  border: 1px dashed var(--border);
  border-radius: 0.45rem;
  background: transparent;
  color: var(--accent);
  cursor: pointer;
  font: inherit;
  font-size: 0.78rem;
  font-weight: 700;
}
.add-button:hover:enabled {
  background: var(--accent-soft);
}
</style>
