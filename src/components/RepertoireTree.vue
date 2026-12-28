<script setup lang="ts">
import { computed, ref } from 'vue'
import RepertoireTreeNode from './RepertoireTreeNode.vue'
import { moveEntries } from '../composables/repertoireLines'
import { useRepertoireStore, type RepertoireMove } from '../stores/repertoire'

const emit = defineEmits<{
  'delete-move': [path: string[]]
  'add-response': [path: string[]]
  navigate: [path: string[]]
  'name-line': [path: string[]]
}>()
const repertoireStore = useRepertoireStore()
const searchQuery = ref('')
const selectedColor = computed(() => repertoireStore.currentColor)
const rootMoves = computed(() => moveEntries(repertoireStore.repertoire[selectedColor.value]))
function branchMatches(move: string, node: RepertoireMove, query: string): boolean {
  if (move.toLocaleLowerCase().includes(query) || node.name?.toLocaleLowerCase().includes(query))
    return true
  return moveEntries(node).some(([childMove, childNode]) =>
    branchMatches(childMove, childNode, query),
  )
}
const visibleRootMoves = computed(() => {
  const query = searchQuery.value.trim().toLocaleLowerCase()
  return rootMoves.value.filter(([move, node]) => !query || branchMatches(move, node, query))
})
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
    ><span>Search moves or line names</span
    ><input
      v-model="searchQuery"
      type="search"
      placeholder="e.g. Sicilian or Nf3"
      autocomplete="off"
  /></label>
  <section class="tree-section" aria-labelledby="tree-title">
    <div class="section-heading">
      <h3 id="tree-title">{{ selectedColor === 'white' ? 'White' : 'Black' }} lines</h3>
      <span class="tree-count">{{ totalLines }} {{ totalLines === 1 ? 'line' : 'lines' }}</span>
    </div>
    <div v-if="repertoireStore.isLoading" class="empty-state">Loading repertoire…</div>
    <div v-else-if="rootMoves.length === 0" class="empty-state">
      <strong>No {{ selectedColor }} lines yet</strong
      ><span>Add a response from a position to start this side of the repertoire.</span
      ><button type="button" class="text-button" @click="emit('add-response', [])">
        Add first move
      </button>
    </div>
    <div v-else-if="visibleRootMoves.length === 0" class="empty-state">
      <strong>No matching lines</strong><span>Try a different move or opening name.</span>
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
        @add-response="emit('add-response', $event)"
        @navigate-to-position="emit('navigate', $event)"
        @name-line="emit('name-line', $event)"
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
.text-button {
  min-height: 2rem;
  justify-self: center;
  margin-top: 0.35rem;
  border: 0;
  background: transparent;
  color: var(--accent, #2563eb);
  cursor: pointer;
  font: inherit;
  font-weight: 700;
}
</style>
