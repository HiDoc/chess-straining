<template>
  <aside class="repertoire-panel" aria-labelledby="repertoire-title">
    <header class="panel-header">
      <div class="heading-row">
        <div><h2 id="repertoire-title">Repertoire</h2></div>
        <span class="mode-badge">{{ selectedColor === 'white' ? 'White' : 'Black' }}</span>
      </div>
      <div class="color-selector" role="group" aria-label="Choose repertoire color">
        <label
          v-for="color in colors"
          :key="color"
          class="color-option"
          :class="{ selected: selectedColor === color }"
          ><input
            v-model="selectedColor"
            type="radio"
            name="repertoire-color"
            :value="color"
          /><span>{{ color === 'white' ? 'White' : 'Black' }}</span></label
        >
      </div>
    </header>
    <div class="panel-content">
      <div class="repertoire-actions">
        <label class="action-button secondary-button"
          ><span>{{ isImporting ? 'Importing…' : 'Import JSON' }}</span
          ><input
            ref="importInput"
            type="file"
            accept="application/json,.json"
            :disabled="isImporting"
            @change="importRepertoire" /></label
        ><button
          type="button"
          class="action-button primary-button"
          :disabled="isSaving || isExportingFile"
          @click="openExport"
        >
          {{ isExportingFile ? 'Exporting…' : 'Export JSON' }}
        </button>
      </div>
      <div
        v-if="feedback"
        class="feedback"
        :class="`feedback-${feedback?.kind}`"
        role="status"
        aria-live="polite"
      >
        {{ feedback?.message }}
      </div>
      <div v-if="repertoireStore.loadError" class="feedback feedback-error" role="alert">
        {{ repertoireStore.loadError }}
      </div>
      <div v-if="repertoireStore.saveError" class="feedback feedback-error" role="alert">
        {{ repertoireStore.saveError }}
      </div>
      <RepertoireTree
        @delete-move="pendingDeletePath = $event"
        @add-response="openAddMove"
        @navigate="navigateToPosition"
        @name-line="openNameDialog"
      />
    </div>
    <footer class="panel-footer">
      <span>Depth {{ maxDepth }}</span
      ><span aria-hidden="true">·</span
      ><span>{{ selectedColor === 'white' ? 'White' : 'Black' }} repertoire</span>
    </footer>

    <AppDialog
      v-if="isEditing"
      v-model="newMove"
      title="Add response"
      help="Enter a legal SAN move from the selected position."
      label="Move"
      placeholder="e4, Nf3, O-O"
      :error="formError"
      confirm-label="Add move"
      @confirm="saveMove"
      @cancel="cancelEdit"
    />
    <AppDialog
      v-else-if="isNaming"
      v-model="lineName"
      title="Name line"
      label="Opening name"
      placeholder="e.g. Queen's Gambit"
      confirm-label="Save name"
      @confirm="saveName"
      @cancel="cancelNameDialog"
    />
    <AppDialog
      v-else-if="isExporting"
      v-model="exportFileName"
      title="Export repertoire"
      label="File name"
      placeholder="chess-repertoire"
      :confirm-label="isExportingFile ? 'Exporting…' : 'Export'"
      :is-busy="isExportingFile"
      @confirm="confirmExport"
      @cancel="cancelExport"
    />
    <AppDialog
      v-else-if="pendingDeletePath"
      title="Delete line?"
      :help="`This removes “${pendingDeletePath[pendingDeletePath.length - 1]}” and every response below it.`"
      confirm-label="Delete line"
      cancel-label="Keep line"
      is-danger
      :is-busy="isSaving"
      @confirm="confirmDelete"
      @cancel="cancelDelete"
    />
  </aside>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { Chess } from 'chess.js'
import AppDialog from './AppDialog.vue'
import RepertoireTree from './RepertoireTree.vue'
import { isMoveNode, moveEntries, startsWith } from '../composables/repertoireLines'
import { saveJsonFile } from '../composables/saveJsonFile'
import { useRepertoireStore, type RepertoireMove } from '../stores/repertoire'
import { useTrainingDraw } from '../stores/trainingDraw'

/** In training, choosing a position trains the lines that go on from it. */
const emit = defineEmits<{ 'train-from': [path: string[]] }>()
const trainingDraw = useTrainingDraw()
const repertoireStore = useRepertoireStore()
const colors = ['white', 'black'] as const
type Color = (typeof colors)[number]
const selectedColor = computed<Color>({
  get: () => repertoireStore.currentColor,
  set: (color) => switchToColor(color),
})
const isEditing = ref(false)
const isNaming = ref(false)
const isExporting = ref(false)
const isExportingFile = ref(false)
const isImporting = ref(false)
const isSaving = ref(false)
const newMove = ref('')
const lineName = ref('')
const exportFileName = ref('')
const editingPath = ref<string[]>([])
const namingPath = ref<string[]>([])
const pendingDeletePath = ref<string[] | null>(null)
const formError = ref('')
const importInput = ref<HTMLInputElement | null>(null)
const feedback = ref<{ kind: 'success' | 'error'; message: string } | null>(null)
const currentRepertoire = computed(() => repertoireStore.repertoire[selectedColor.value] ?? {})
function getDepth(node: RepertoireMove, depth = 0): number {
  return Math.max(depth, ...moveEntries(node).map(([, child]) => getDepth(child, depth + 1)))
}
const maxDepth = computed(() => getDepth(currentRepertoire.value))
function switchToColor(color: Color) {
  if (repertoireStore.currentColor !== color) repertoireStore.startNewSession(color)
}
function navigateToPosition(path: string[]) {
  if (repertoireStore.mode === 'train') emit('train-from', path)
  else repertoireStore.navigateToPosition(path, selectedColor.value)
}
function openAddMove(path: string[]) {
  editingPath.value = [...path]
  newMove.value = ''
  formError.value = ''
  isEditing.value = true
}
function getNode(path: string[]): RepertoireMove | null {
  let node = currentRepertoire.value
  for (const move of path) {
    const child = node[move]
    if (!isMoveNode(child)) return null
    node = child
  }
  return node
}
function openNameDialog(path: string[]) {
  namingPath.value = [...path]
  lineName.value = getNode(path)?.name ?? ''
  isNaming.value = true
}
function cancelEdit() {
  isEditing.value = false
  newMove.value = ''
  editingPath.value = []
  formError.value = ''
}
function cancelNameDialog() {
  isNaming.value = false
  lineName.value = ''
  namingPath.value = []
}
async function saveName() {
  const name = lineName.value.trim()
  if (!name) {
    showFeedback('error', 'Enter a name to save the line.')
    return
  }
  try {
    if (
      namingPath.value.length &&
      repertoireStore.nameLine(namingPath.value, name, selectedColor.value) === false
    )
      throw new Error('save-failed')
    cancelNameDialog()
    showFeedback('success', 'Line name saved.')
  } catch {
    showFeedback('error', 'Could not save the line name. Try again.')
  }
}
function validateSan(path: string[], move: string): string | null {
  const game = new Chess()
  try {
    for (const existingMove of path) game.move(existingMove)
    const result = game.move(move)
    return result?.san ?? null
  } catch {
    return null
  }
}
async function saveMove() {
  const move = newMove.value.trim()
  if (!move) {
    formError.value = 'Enter a move in standard algebraic notation.'
    return
  }
  const san = validateSan(editingPath.value, move)
  if (!san) {
    formError.value = `“${move}” is not legal from this position. Try SAN such as Nf3 or O-O.`
    return
  }
  const node = getNode(editingPath.value)
  if (!node) {
    formError.value = 'That repertoire position no longer exists.'
    return
  }
  const isNew = !node[san]
  if (isNew) node[san] = {}
  if (await saveStore()) {
    const nextPath = [...editingPath.value, san]
    cancelEdit()
    // Training goes on: the new line is drawn like the others.
    if (repertoireStore.mode !== 'train')
      repertoireStore.navigateToPosition(nextPath, selectedColor.value)
    showFeedback('success', `Added ${san}.`)
  } else if (isNew) delete node[san]
}
function cancelDelete() {
  pendingDeletePath.value = null
}
async function confirmDelete() {
  const path = pendingDeletePath.value
  if (!path?.length) return
  let node = currentRepertoire.value
  for (const move of path.slice(0, -1)) {
    const child = node[move]
    if (!isMoveNode(child)) {
      cancelDelete()
      return
    }
    node = child
  }
  const lastMove = path[path.length - 1]
  const deleted = node[lastMove]
  delete node[lastMove]
  const selectedWasDeleted = startsWith(repertoireStore.currentLine, path)
  if (await saveStore()) {
    // In training, the board draws another line when its own was deleted.
    if (selectedWasDeleted && repertoireStore.mode !== 'train')
      repertoireStore.navigateToPosition(path.slice(0, -1), selectedColor.value)
    showFeedback('success', 'Line deleted.')
  } else node[lastMove] = deleted
  cancelDelete()
}
async function saveStore(): Promise<boolean> {
  isSaving.value = true
  try {
    const saved = repertoireStore.saveRepertoire()
    if (!saved) {
      showFeedback(
        'error',
        repertoireStore.saveError || 'Could not save the repertoire. Try again.',
      )
      return false
    }
    return saved
  } catch {
    showFeedback('error', 'Could not save the repertoire. Try again.')
    return false
  } finally {
    isSaving.value = false
  }
}
function showFeedback(kind: 'success' | 'error', message: string) {
  feedback.value = { kind, message }
  window.setTimeout(() => {
    if (feedback.value?.message === message) feedback.value = null
  }, 4500)
}
function openExport() {
  exportFileName.value = `chess-repertoire-${new Date().toISOString().slice(0, 10)}`
  isExporting.value = true
}
function cancelExport() {
  if (!isExportingFile.value) {
    isExporting.value = false
    exportFileName.value = ''
  }
}
async function confirmExport() {
  const fileName =
    `${exportFileName.value.trim() || 'chess-repertoire'}`.replace(/\.json$/i, '') + '.json'
  const data = JSON.stringify(repertoireStore.repertoire, null, 2)
  isExportingFile.value = true
  try {
    if (!(await saveJsonFile(data, fileName))) return
    isExporting.value = false
    exportFileName.value = ''
    showFeedback('success', 'Repertoire exported.')
  } catch {
    showFeedback('error', 'Export failed. Please try again.')
    isExporting.value = false
  } finally {
    isExportingFile.value = false
  }
}
async function importRepertoire(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  isImporting.value = true
  feedback.value = null
  try {
    const imported: unknown = JSON.parse(await file.text())
    if (!repertoireStore.importRepertoire(imported))
      throw new Error(repertoireStore.importError || 'invalid-format')
    if (!repertoireStore.saveRepertoire())
      throw new Error(repertoireStore.saveError || 'save-failed')
    trainingDraw.forgetAll()
    repertoireStore.navigateToPosition([], selectedColor.value)
    showFeedback('success', 'Repertoire imported.')
  } catch (error) {
    showFeedback(
      'error',
      error instanceof Error && error.message !== 'save-failed'
        ? error.message
        : 'Could not import that repertoire.',
    )
  } finally {
    isImporting.value = false
    input.value = ''
    importInput.value?.blur()
  }
}
</script>

<style scoped>
.repertoire-panel {
  display: flex;
  flex: 0 0 22rem;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: var(--bg, #f6f8fb);
  border-right: 1px solid var(--border, #d8e0ea);
  color: var(--text, #172033);
}
.panel-header {
  padding: 1.15rem 1rem 0.9rem;
  background: var(--surface, #fff);
  border-bottom: 1px solid var(--border, #d8e0ea);
}
.heading-row,
.repertoire-actions,
.panel-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
}
h2 {
  font-size: 1.25rem;
  font-weight: 750;
  letter-spacing: -0.025em;
}
.mode-badge {
  color: var(--text-muted, #536276);
  font-size: 0.75rem;
}
.color-selector {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.25rem;
  margin-top: 1rem;
  padding: 0.2rem;
  border: 1px solid var(--border, #d8e0ea);
  border-radius: 0.5rem;
  background: var(--surface-muted, #eef3f8);
}
.color-option {
  display: grid;
  min-height: 2.3rem;
  place-items: center;
  border-radius: 0.35rem;
  color: var(--text-muted, #536276);
  cursor: pointer;
  font-size: 0.82rem;
  font-weight: 650;
}
.color-option input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
}
.color-option:has(input:focus-visible) {
  outline: 3px solid var(--accent, #2563eb);
  outline-offset: 1px;
}
.color-option.selected {
  background: var(--surface, #fff);
  color: var(--accent, #2563eb);
  box-shadow: 0 1px 3px rgb(23 32 51 / 12%);
}
.panel-content {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 1rem;
}
.repertoire-actions {
  align-items: stretch;
  margin-bottom: 0.9rem;
}
.action-button {
  min-height: 2.45rem;
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--border, #d8e0ea);
  border-radius: 0.45rem;
  font: inherit;
  font-size: 0.78rem;
  font-weight: 700;
  cursor: pointer;
}
.action-button:disabled {
  cursor: wait;
  opacity: 0.6;
}
.primary-button {
  border-color: var(--accent, #2563eb);
  background: var(--accent, #2563eb);
  color: var(--on-accent, #fff);
}
.secondary-button {
  background: var(--surface, #fff);
  color: var(--text, #172033);
}
.repertoire-actions .action-button {
  flex: 1;
  text-align: center;
}
.secondary-button input {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  opacity: 0;
}
.feedback {
  margin: 0.7rem 0;
  padding: 0.6rem 0.7rem;
  border-radius: 0.4rem;
  font-size: 0.78rem;
}
.feedback-success {
  background: color-mix(in srgb, var(--success, #207a4b) 12%, var(--surface, #fff));
  color: var(--success, #207a4b);
}
.feedback-error {
  background: color-mix(in srgb, var(--danger, #c0392b) 10%, var(--surface, #fff));
  color: var(--danger, #c0392b);
}
.panel-footer {
  justify-content: flex-start;
  padding: 0.75rem 1rem;
  border-top: 1px solid var(--border, #d8e0ea);
  color: var(--text-muted, #536276);
  font-size: 0.75rem;
}
@media (max-width: 800px) {
  .repertoire-panel {
    flex-basis: 100%;
    width: 100%;
  }
}
</style>
