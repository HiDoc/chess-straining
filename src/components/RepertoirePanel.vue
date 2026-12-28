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
      <div v-if="isTraining" class="practice-hidden">
        <strong>Repertoire hidden during practice</strong
        ><span>Browse your lines in replay mode when you need to review them.</span
        ><button type="button" class="text-button" @click="browseRepertoire">
          Browse repertoire
        </button>
      </div>
      <template v-else>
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
            <span class="tree-count"
              >{{ totalLines }} {{ totalLines === 1 ? 'line' : 'lines' }}</span
            >
          </div>
          <div v-if="isLoading" class="empty-state">Loading repertoire…</div>
          <div v-else-if="rootMoves.length === 0" class="empty-state">
            <strong>No {{ selectedColor }} lines yet</strong
            ><span>Add a response from a position to start this side of the repertoire.</span
            ><button type="button" class="text-button" @click="openAddMove([])">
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
              @delete-move="requestDelete"
              @add-response="openAddMove"
              @navigate-to-position="navigateToPosition"
              @name-line="openNameDialog"
            />
          </div>
        </section>
      </template>
    </div>
    <footer class="panel-footer">
      <span>Depth {{ maxDepth }}</span
      ><span aria-hidden="true">·</span
      ><span>{{ selectedColor === 'white' ? 'White' : 'Black' }} repertoire</span>
    </footer>

    <div
      v-if="isEditing || isNaming || isExporting || pendingDeletePath"
      class="dialog-backdrop"
      @click.self="closeDialogs"
    >
      <section
        v-if="isEditing"
        class="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-dialog-title"
        @keydown.esc="cancelEdit"
      >
        <h3 id="edit-dialog-title">Add response</h3>
        <p class="dialog-help">Enter a legal SAN move from the selected position.</p>
        <label class="dialog-field"
          >Move<input
            ref="editInput"
            v-model="newMove"
            type="text"
            placeholder="e4, Nf3, O-O"
            autocomplete="off"
            @keydown.enter.prevent="saveMove"
        /></label>
        <p v-if="formError" class="form-error" role="alert">{{ formError }}</p>
        <div class="dialog-actions">
          <button type="button" class="action-button primary-button" @click="saveMove">
            Add move</button
          ><button type="button" class="action-button secondary-button" @click="cancelEdit">
            Cancel
          </button>
        </div>
      </section>
      <section
        v-else-if="isNaming"
        class="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="name-dialog-title"
        @keydown.esc="cancelNameDialog"
      >
        <h3 id="name-dialog-title">Name line</h3>
        <label class="dialog-field"
          >Opening name<input
            ref="nameInput"
            v-model="lineName"
            type="text"
            placeholder="e.g. Queen's Gambit"
            autocomplete="off"
            @keydown.enter.prevent="saveName"
        /></label>
        <div class="dialog-actions">
          <button type="button" class="action-button primary-button" @click="saveName">
            Save name</button
          ><button type="button" class="action-button secondary-button" @click="cancelNameDialog">
            Cancel
          </button>
        </div>
      </section>
      <section
        v-else-if="isExporting"
        class="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-dialog-title"
        @keydown.esc="cancelExport"
      >
        <h3 id="export-dialog-title">Export repertoire</h3>
        <label class="dialog-field"
          >File name<input
            ref="exportInput"
            v-model="exportFileName"
            type="text"
            placeholder="chess-repertoire"
            autocomplete="off"
            @keydown.enter.prevent="confirmExport"
        /></label>
        <div class="dialog-actions">
          <button
            type="button"
            class="action-button primary-button"
            :disabled="isExportingFile"
            @click="confirmExport"
          >
            {{ isExportingFile ? 'Exporting…' : 'Export' }}</button
          ><button
            type="button"
            class="action-button secondary-button"
            :disabled="isExportingFile"
            @click="cancelExport"
          >
            Cancel
          </button>
        </div>
      </section>
      <section
        v-else
        class="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-dialog-title"
        @keydown.esc="cancelDelete"
      >
        <h3 id="delete-dialog-title">Delete line?</h3>
        <p class="dialog-help">
          This removes “{{ pendingDeletePath?.[pendingDeletePath.length - 1] }}” and every response
          below it.
        </p>
        <div class="dialog-actions">
          <button
            type="button"
            class="action-button danger-button"
            :disabled="isSaving"
            @click="confirmDelete"
          >
            Delete line</button
          ><button type="button" class="action-button secondary-button" @click="cancelDelete">
            Keep line
          </button>
        </div>
      </section>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { Chess } from 'chess.js'
import RepertoireTreeNode from './RepertoireTreeNode.vue'
import { useRepertoireStore, type RepertoireData, type RepertoireMove } from '../stores/repertoire'
const repertoireStore = useRepertoireStore()
const colors = ['white', 'black'] as const
type Color = (typeof colors)[number]
const selectedColor = computed<Color>({
  get: () => repertoireStore.currentColor,
  set: (color) => switchToColor(color),
})
const isTraining = computed(
  () => (repertoireStore as unknown as { mode?: string }).mode === 'train',
)
const isEditing = ref(false)
const isNaming = ref(false)
const isExporting = ref(false)
const isExportingFile = ref(false)
const isImporting = ref(false)
const isSaving = ref(false)
const isLoading = computed(() => repertoireStore.isLoading)
const searchQuery = ref('')
const newMove = ref('')
const lineName = ref('')
const exportFileName = ref('')
const editingPath = ref<string[]>([])
const namingPath = ref<string[]>([])
const pendingDeletePath = ref<string[] | null>(null)
const formError = ref('')
const importInput = ref<HTMLInputElement | null>(null)
const editInput = ref<HTMLInputElement | null>(null)
const nameInput = ref<HTMLInputElement | null>(null)
const exportInput = ref<HTMLInputElement | null>(null)
const feedback = ref<{ kind: 'success' | 'error'; message: string } | null>(null)
const currentRepertoire = computed(() => repertoireStore.repertoire[selectedColor.value] ?? {})
function isMoveNode(value: unknown): value is RepertoireMove {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
function moveEntries(node: RepertoireMove): [string, RepertoireMove][] {
  return Object.entries(node).filter(([key, value]) => key !== 'name' && isMoveNode(value)) as [
    string,
    RepertoireMove,
  ][]
}
const rootMoves = computed(() => moveEntries(currentRepertoire.value))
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
const totalLines = computed(() => countLeaves(currentRepertoire.value))
function getDepth(node: RepertoireMove, depth = 0): number {
  return Math.max(depth, ...moveEntries(node).map(([, child]) => getDepth(child, depth + 1)))
}
const maxDepth = computed(() => getDepth(currentRepertoire.value))
watch([isEditing, isNaming, isExporting], async ([editing, naming, exporting]) => {
  await nextTick()
  if (editing) editInput.value?.focus()
  else if (naming) nameInput.value?.focus()
  else if (exporting) exportInput.value?.focus()
})
function switchToColor(color: Color) {
  if (repertoireStore.currentColor !== color) repertoireStore.startNewSession(color)
}
function navigateToPosition(path: string[]) {
  repertoireStore.navigateToPosition(path, selectedColor.value)
}
function browseRepertoire() {
  repertoireStore.navigateToPosition([...repertoireStore.currentLine], selectedColor.value)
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
function closeDialogs() {
  if (isEditing.value) cancelEdit()
  else if (isNaming.value) cancelNameDialog()
  else if (isExporting.value) cancelExport()
  else cancelDelete()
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
    repertoireStore.navigateToPosition(nextPath, selectedColor.value)
    showFeedback('success', `Added ${san}.`)
  } else if (isNew) delete node[san]
}
function requestDelete(path: string[]) {
  pendingDeletePath.value = [...path]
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
  const selectedWasDeleted =
    repertoireStore.currentLine.length >= path.length &&
    path.every((move, index) => repertoireStore.currentLine[index] === move)
  if (await saveStore()) {
    if (selectedWasDeleted)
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
    const win = window as Window & {
      require?: (name: string) => {
        ipcRenderer: { invoke: (channel: string, payload: unknown) => Promise<boolean> }
      }
      process?: { versions?: { electron?: string } }
    }
    if (win.process?.versions?.electron && win.require) {
      const { ipcRenderer } = win.require('electron')
      if (!(await ipcRenderer.invoke('save-repertoire', { data, fileName }))) return
    } else {
      const picker = (
        window as Window & {
          showSaveFilePicker?: (options: unknown) => Promise<FileSystemFileHandle>
        }
      ).showSaveFilePicker
      if (picker) {
        try {
          const handle = await picker({
            suggestedName: fileName,
            types: [{ description: 'JSON File', accept: { 'application/json': ['.json'] } }],
          })
          const writable = await handle.createWritable()
          await writable.write(data)
          await writable.close()
        } catch (error) {
          if ((error as DOMException).name === 'AbortError') return
          throw error
        }
      } else downloadJson(data, fileName)
    }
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
function downloadJson(data: string, fileName: string) {
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
  try {
    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    link.click()
    link.remove()
  } finally {
    URL.revokeObjectURL(url)
  }
}
function isValidRepertoire(value: unknown): value is RepertoireData {
  if (!isMoveNode(value) || !isMoveNode(value.white) || !isMoveNode(value.black)) return false
  const validNode = (node: RepertoireMove): boolean =>
    Object.entries(node).every(([key, child]) =>
      key === 'name' ? typeof child === 'string' : isMoveNode(child) && validNode(child),
    )
  return validNode(value.white) && validNode(value.black)
}
async function importRepertoire(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  isImporting.value = true
  feedback.value = null
  try {
    const imported: unknown = JSON.parse(await file.text())
    if (!isValidRepertoire(imported)) throw new Error('invalid-format')
    if (!repertoireStore.importRepertoire(imported))
      throw new Error(repertoireStore.importError || 'invalid-format')
    if (!repertoireStore.saveRepertoire())
      throw new Error(repertoireStore.saveError || 'save-failed')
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
.section-heading,
.repertoire-actions,
.panel-footer,
.dialog-actions {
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
.mode-badge,
.tree-count {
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
.danger-button {
  border-color: var(--danger, #c0392b);
  background: var(--danger, #c0392b);
  color: var(--on-accent, #fff);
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
.feedback-error,
.form-error {
  background: color-mix(in srgb, var(--danger, #c0392b) 10%, var(--surface, #fff));
  color: var(--danger, #c0392b);
}
.search-field,
.dialog-field {
  display: grid;
  gap: 0.35rem;
  color: var(--text-muted, #536276);
  font-size: 0.75rem;
  font-weight: 700;
}
.search-field input,
.dialog-field input {
  width: 100%;
  min-height: 2.45rem;
  padding: 0.5rem 0.65rem;
  border: 1px solid var(--border, #d8e0ea);
  border-radius: 0.4rem;
  background: var(--surface, #fff);
  color: var(--text, #172033);
  font: inherit;
}
.search-field input:focus-visible,
.dialog-field input:focus-visible {
  outline: 3px solid var(--accent, #2563eb);
  outline-offset: 1px;
  border-color: var(--accent, #2563eb);
}
.tree-section {
  margin-top: 1.25rem;
}
.section-heading {
  margin-bottom: 0.5rem;
}
.section-heading h3 {
  font-size: 0.8rem;
  font-weight: 750;
}
.tree-container {
  padding: 0.2rem 0;
  overflow-x: auto;
}
.practice-hidden {
  display: grid;
  gap: 0.5rem;
  justify-items: start;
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
.panel-footer {
  justify-content: flex-start;
  padding: 0.75rem 1rem;
  border-top: 1px solid var(--border, #d8e0ea);
  color: var(--text-muted, #536276);
  font-size: 0.75rem;
}
.dialog-backdrop {
  position: fixed;
  z-index: 10;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 1rem;
  background: rgb(15 23 42 / 42%);
}
.dialog {
  width: min(100%, 25rem);
  padding: 1.2rem;
  border: 1px solid var(--border, #d8e0ea);
  border-radius: 0.7rem;
  background: var(--surface, #fff);
  box-shadow: 0 16px 40px rgb(15 23 42 / 20%);
}
.dialog h3 {
  margin-bottom: 0.45rem;
  font-size: 1rem;
  font-weight: 750;
}
.dialog-help {
  margin-bottom: 0.9rem;
  color: var(--text-muted, #536276);
  font-size: 0.82rem;
}
.dialog-field {
  margin: 1rem 0;
}
.dialog-actions {
  justify-content: flex-end;
  margin-top: 1rem;
}
.form-error {
  margin-top: 0.7rem;
  padding: 0.5rem;
  border-radius: 0.35rem;
  font-size: 0.78rem;
}
@media (max-width: 800px) {
  .repertoire-panel {
    flex-basis: 100%;
    width: 100%;
  }
}
</style>
