<template>
  <div v-if="isVisible" class="tree-node" role="treeitem" :aria-level="depth + 1">
    <div
      class="node-row"
      :class="{ 'node-row-current': isCurrent, 'node-row-path': isOnCurrentPath }"
    >
      <button
        ref="positionButton"
        class="position-button"
        type="button"
        data-tree-position
        :data-tree-path="path.join('/')"
        :aria-current="isCurrent ? 'location' : undefined"
        :aria-expanded="hasVisibleChildren ? isExpanded : undefined"
        :title="`Go to ${label}`"
        @click="navigateToPosition"
        @keydown="handlePositionKeydown"
      >
        <span class="move-number" aria-hidden="true">{{ moveNumber }}</span
        ><span class="move-text" :class="depth % 2 ? 'dark-move' : 'light-move'">{{ label }}</span>
      </button>
      <div class="node-actions" aria-label="Line actions">
        <button
          type="button"
          class="tree-action"
          :aria-label="`Add response to ${label}`"
          :title="`Add response to ${label}`"
          @click.stop="$emit('addResponse', path)"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
            <path d="M8 3v10M3 8h10" />
          </svg>
        </button>
        <button
          type="button"
          class="tree-action"
          :aria-label="`${children.name ? 'Edit the' : 'Add a'} note on ${label}`"
          :title="`${children.name ? 'Edit the' : 'Add a'} note on ${label}`"
          @click.stop="$emit('editNote', path)"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
            <path
              d="m10.8 2.4 2.8 2.8M3 13l.7-3.1L10.8 2.8a1.3 1.3 0 0 1 1.8 0l.6.6a1.3 1.3 0 0 1 0 1.8l-7.1 7.1L3 13Z"
            />
          </svg>
        </button>
        <button
          type="button"
          class="tree-action tree-action-danger"
          @click.stop="$emit('deleteMove', path)"
          :aria-label="`Delete ${label}`"
          :title="`Delete ${label}`"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
            <path
              d="M3.5 4.5h9M6 4.5V3h4v1.5M5 6.5v5.8m3-5.8v5.8m3-5.8v5.8M4.5 4.5l.6 9h5.8l.6-9"
            />
          </svg>
        </button>
        <button
          v-if="hasVisibleChildren"
          type="button"
          class="expand-button"
          :aria-label="
            isExpanded ? `Collapse responses to ${label}` : `Expand responses to ${label}`
          "
          :aria-expanded="isExpanded"
          @click.stop="toggleExpanded"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
            <path d="m4 6 4 4 4-4" />
          </svg>
        </button>
      </div>
    </div>
    <p v-if="children.name" class="note">{{ children.name }}</p>
    <div v-if="isExpanded && hasVisibleChildren" class="children" role="group">
      <RepertoireTreeNode
        v-for="[childMove, childNode] in childEntries"
        :key="childMove"
        :move="childMove"
        :children="childNode"
        :depth="depth + 1"
        :path="[...path, childMove]"
        :current-line="currentLine"
        :filter-query="filterQuery"
        @delete-move="$emit('deleteMove', $event)"
        @add-response="$emit('addResponse', $event)"
        @navigate-to-position="$emit('navigateToPosition', $event)"
        @edit-note="$emit('editNote', $event)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { displayMove } from '../composables/notation'
import { branchMatches, moveEntries } from '../composables/repertoireLines'
import type { RepertoireMove } from '../stores/repertoire'
interface Props {
  move: string
  children: RepertoireMove
  depth: number
  path: string[]
  currentLine?: string[]
  filterQuery?: string
}
const props = withDefaults(defineProps<Props>(), { currentLine: () => [], filterQuery: '' })
const emit = defineEmits<{
  deleteMove: [path: string[]]
  addResponse: [path: string[]]
  navigateToPosition: [path: string[]]
  editNote: [path: string[]]
}>()
const isExpanded = ref(false)
const positionButton = ref<HTMLButtonElement | null>(null)
const label = computed(() => displayMove(props.move))
const childEntries = computed(() => moveEntries(props.children))
const query = computed(() => props.filterQuery.trim().toLocaleLowerCase())
const isVisible = computed(() => branchMatches(props.move, props.children, query.value))
const hasVisibleChildren = computed(() =>
  childEntries.value.some(([childMove, childNode]) =>
    branchMatches(childMove, childNode, query.value),
  ),
)
const isOnCurrentPath = computed(() =>
  props.path.every((value, index) => props.currentLine[index] === value),
)
const isCurrent = computed(
  () =>
    props.path.length === props.currentLine.length &&
    isOnCurrentPath.value &&
    props.currentLine.length > 0,
)
const moveNumber = computed(
  () => `${Math.floor(props.depth / 2) + 1}${props.depth % 2 ? '...' : '.'}`,
)
watch(
  () => [props.currentLine, props.filterQuery] as const,
  () => {
    if (
      (isOnCurrentPath.value && props.currentLine.length > props.path.length) ||
      (query.value && hasVisibleChildren.value)
    )
      isExpanded.value = true
  },
  { deep: true, immediate: true },
)
function toggleExpanded() {
  isExpanded.value = !isExpanded.value
}
function navigateToPosition() {
  emit('navigateToPosition', props.path)
}
function visiblePositionButtons(): HTMLButtonElement[] {
  const root = positionButton.value?.closest('.repertoire-tree')
  return root ? Array.from(root.querySelectorAll<HTMLButtonElement>('[data-tree-position]')) : []
}
async function focusRelativePosition(offset: number) {
  const buttons = visiblePositionButtons()
  const currentIndex = buttons.indexOf(positionButton.value as HTMLButtonElement)
  buttons[currentIndex + offset]?.focus()
}
async function handlePositionKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    await focusRelativePosition(event.key === 'ArrowDown' ? 1 : -1)
    return
  }
  if (event.key === 'Home' || event.key === 'End') {
    event.preventDefault()
    const buttons = visiblePositionButtons()
    ;(event.key === 'Home' ? buttons[0] : buttons[buttons.length - 1])?.focus()
    return
  }
  if (event.key === 'ArrowRight' && hasVisibleChildren.value) {
    event.preventDefault()
    if (!isExpanded.value) {
      isExpanded.value = true
      await nextTick()
    }
    positionButton.value?.parentElement?.parentElement
      ?.querySelector<HTMLButtonElement>('.children [data-tree-position]')
      ?.focus()
    return
  }
  if (event.key === 'ArrowLeft') {
    event.preventDefault()
    if (isExpanded.value) {
      isExpanded.value = false
      return
    }
    positionButton.value
      ?.closest('.children')
      ?.parentElement?.querySelector<HTMLButtonElement>(':scope > .node-row [data-tree-position]')
      ?.focus()
  }
}
</script>

<style scoped>
.tree-node {
  min-width: 0;
}
.node-row {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  min-height: 2.5rem;
  border-radius: 0.5rem;
}
.node-row:hover,
.node-row:focus-within {
  background: var(--surface-muted, #eef3f8);
}
.node-row-current {
  background: var(--accent-soft, #dbeafe);
  box-shadow: inset 3px 0 var(--accent, #2563eb);
}
.node-row-path {
  background: color-mix(in srgb, var(--accent-soft, #dbeafe) 46%, transparent);
}
.position-button {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  flex: 1;
  min-width: 6.25rem;
  min-height: 2.5rem;
  padding: 0.45rem 0.55rem;
  border: 0;
  border-radius: 0.45rem;
  background: transparent;
  color: var(--text, #172033);
  text-align: left;
  cursor: pointer;
}
.position-button:focus-visible,
.tree-action:focus-visible,
.expand-button:focus-visible {
  outline: 3px solid var(--accent, #2563eb);
  outline-offset: 1px;
}
.move-number {
  width: 2rem;
  flex: 0 0 2rem;
  color: var(--text-muted, #536276);
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
}
.move-text {
  padding: 0.18rem 0.42rem;
  border-radius: 0.3rem;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.84rem;
  font-weight: 700;
}
.note {
  padding: 0 0.55rem 0.4rem 3.1rem;
  margin: 0;
  color: var(--text-muted);
  font-size: 0.8rem;
  overflow-wrap: anywhere;
}
.node-actions {
  display: flex;
  align-items: center;
  gap: 0.15rem;
  padding-right: 0.25rem;
}
.tree-action {
  display: grid;
  width: 1.9rem;
  min-height: 2.25rem;
  padding: 0.35rem 0;
  place-items: center;
  border: 0;
  border-radius: 0.35rem;
  background: transparent;
  color: var(--text-muted, #536276);
  font-size: 0.72rem;
  cursor: pointer;
}
.tree-action svg {
  width: 1rem;
  height: 1rem;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.5;
}
.tree-action:hover {
  background: var(--surface, #fff);
  color: var(--accent, #2563eb);
}
.tree-action-danger:hover {
  color: var(--danger, #c0392b);
}
.expand-button {
  display: grid;
  width: 1.9rem;
  height: 2.25rem;
  place-items: center;
  border: 0;
  border-radius: 0.35rem;
  background: transparent;
  color: var(--text-muted, #536276);
  cursor: pointer;
}
.expand-button svg {
  width: 1rem;
  height: 1rem;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.7;
  transition: transform 0.16s ease;
}
.node-row:has(~ .children) .expand-button svg {
  transform: rotate(180deg);
}
.children {
  margin: 0.1rem 0 0.1rem 0.95rem;
  padding-left: 0.55rem;
  border-left: 1px solid var(--border, #d8e0ea);
}
/* Only a choice of moves is indented, so that a long line stays inside the panel. */
.children:not(:has(> .tree-node + .tree-node)) {
  margin-left: 0;
  padding-left: 0;
  border-left: 0;
}
@media (max-width: 540px) {
  .node-actions {
    gap: 0;
  }
}
</style>
