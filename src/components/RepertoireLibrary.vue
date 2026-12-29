<script setup lang="ts">
import { computed, ref } from 'vue'
import AppDialog from './AppDialog.vue'
import { exportBackup, exportRepertoire, readRepertoireFile } from '../composables/repertoireFiles'
import {
  EMPTY_REPERTOIRE,
  errorMessage,
  type NamedRepertoire,
} from '../composables/repertoireFormat'
import { useLibraryStore } from '../stores/library'
import { useRepertoireStore } from '../stores/repertoire'
import { useTrainingDraw } from '../stores/trainingDraw'

const emit = defineEmits<{ feedback: [kind: 'success' | 'error', message: string] }>()
const library = useLibraryStore()
const repertoireStore = useRepertoireStore()
const draw = useTrainingDraw()

const dialog = ref<'new' | 'rename' | 'delete' | 'taken' | null>(null)
const name = ref('')
const nameError = ref('')
const isBusy = ref(false)
/** Read from the chosen files, but not in the library yet. */
const imported = ref<NamedRepertoire[]>([])
const problems = ref<string[]>([])

const openName = computed(
  () => library.entries.find(({ id }) => id === library.openId)?.name ?? 'My repertoire',
)
const idOf = (wanted: string) => library.entries.find((entry) => entry.name === wanted)?.id
const takenNames = computed(() => imported.value.map((item) => item.name).filter(idOf))

/** Run something that can fail, and say why when it does. */
async function attempt(action: () => void | Promise<void>): Promise<void> {
  isBusy.value = true
  try {
    await action()
  } catch (error) {
    emit('feedback', 'error', errorMessage(error))
  } finally {
    isBusy.value = false
  }
}

function choose(event: Event): void {
  const select = event.target as HTMLSelectElement
  void attempt(() => repertoireStore.openRepertoire(select.value))
  select.value = library.openId // Still the one before when the other cannot be read.
}

function ask(question: 'new' | 'rename' | 'delete'): void {
  name.value = question === 'rename' ? openName.value : ''
  nameError.value = ''
  dialog.value = question
}

function saveName(): void {
  const chosen = name.value.trim()
  const owner = idOf(chosen)
  const isNew = dialog.value === 'new'
  if (!chosen) nameError.value = 'Enter a name.'
  else if (owner && (isNew || owner !== library.openId)) nameError.value = 'This name is taken.'
  else {
    dialog.value = null
    void attempt(() => {
      if (isNew) repertoireStore.openRepertoire(library.add(chosen, EMPTY_REPERTOIRE))
      else library.rename(library.openId, chosen)
    })
  }
}

function deleteOpen(): void {
  dialog.value = null
  void attempt(() => {
    const id = library.openId
    library.remove(id)
    draw.forget(id)
    const next = library.entries[0]?.id ?? library.add('My repertoire', EMPTY_REPERTOIRE)
    repertoireStore.openRepertoire(next)
  })
}

async function readFiles(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const files = [...(input.files ?? [])]
  imported.value = []
  problems.value = []
  for (const file of files) {
    try {
      imported.value.push(...(await readRepertoireFile(file)))
    } catch (error) {
      problems.value.push(`${file.name} was not imported: ${errorMessage(error)}.`)
    }
  }
  input.value = ''
  if (takenNames.value.length) dialog.value = 'taken'
  else addImported(false)
}

function freeName(wanted: string): string {
  let free = wanted
  for (let number = 2; idOf(free); number += 1) free = `${wanted} (${number})`
  return free
}

function addImported(isReplacing: boolean): void {
  dialog.value = null
  void attempt(() => {
    // Two files with the same name never replace each other.
    const replaceable = new Map(
      isReplacing ? takenNames.value.map((item) => [item, idOf(item)]) : [],
    )
    const ids = imported.value.map((item) => {
      const id = replaceable.get(item.name)
      if (!id) return library.add(freeName(item.name), item)
      replaceable.delete(item.name)
      library.write(id, item.name, item)
      draw.forget(id)
      return id
    })
    if (ids.length) repertoireStore.openRepertoire(ids[0])
    const done = ids.length === 1 ? '1 repertoire imported.' : `${ids.length} repertoires imported.`
    if (problems.value.length) {
      emit('feedback', 'error', [...problems.value, ...(ids.length ? [done] : [])].join(' '))
    } else if (ids.length) emit('feedback', 'success', done)
  })
}

function exportOpen(): void {
  void attempt(async () => {
    if (await exportRepertoire(openName.value, repertoireStore.repertoire))
      emit('feedback', 'success', 'Repertoire exported.')
  })
}

function exportAll(): void {
  void attempt(async () => {
    // One that cannot be read stops the export: a backup must not leave anything out in silence.
    const all = library.entries.map(({ id, name }) => {
      try {
        return { name, ...library.read(id) }
      } catch (error) {
        throw new Error(`“${name}” cannot be exported: ${errorMessage(error)}`)
      }
    })
    if (await exportBackup(all)) emit('feedback', 'success', `Exported: ${all.length} in one file.`)
  })
}
</script>

<template>
  <div class="library">
    <div v-if="library.openId" class="open-row">
      <select aria-label="Open repertoire" :value="library.openId" @change="choose">
        <option v-for="entry in library.entries" :key="entry.id" :value="entry.id">
          {{ entry.name }}
        </option>
      </select>
      <button
        type="button"
        class="icon-button"
        aria-label="Rename repertoire"
        title="Rename repertoire"
        @click="ask('rename')"
      >
        <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
          <path
            d="m10.8 2.4 2.8 2.8M3 13l.7-3.1L10.8 2.8a1.3 1.3 0 0 1 1.8 0l.6.6a1.3 1.3 0 0 1 0 1.8l-7.1 7.1L3 13Z"
          />
        </svg>
      </button>
      <button
        type="button"
        class="icon-button"
        aria-label="Delete repertoire"
        title="Delete repertoire"
        @click="ask('delete')"
      >
        <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
          <path d="M3.5 4.5h9M6 4.5V3h4v1.5M5 6.5v5.8m3-5.8v5.8m3-5.8v5.8M4.5 4.5l.6 9h5.8l.6-9" />
        </svg>
      </button>
    </div>
    <div class="actions">
      <button type="button" class="action" @click="ask('new')">New</button>
      <label class="action"
        >Import<input
          type="file"
          accept="application/json,.json"
          multiple
          :disabled="isBusy"
          @change="readFiles"
      /></label>
      <button type="button" class="action" :disabled="isBusy" @click="exportOpen">Export</button>
      <button
        type="button"
        class="action"
        :disabled="isBusy || !library.entries.length"
        @click="exportAll"
      >
        Export all
      </button>
    </div>

    <AppDialog
      v-if="dialog === 'new' || dialog === 'rename'"
      v-model="name"
      :title="dialog === 'new' ? 'New repertoire' : 'Rename repertoire'"
      label="Name"
      placeholder="e.g. Sicilian"
      :error="nameError"
      :confirm-label="dialog === 'new' ? 'Create' : 'Rename'"
      @confirm="saveName"
      @cancel="dialog = null"
    />
    <AppDialog
      v-else-if="dialog === 'delete'"
      title="Delete repertoire?"
      :help="`This removes “${openName}” with all its lines, for White and Black.`"
      confirm-label="Delete repertoire"
      cancel-label="Keep repertoire"
      is-danger
      @confirm="deleteOpen"
      @cancel="dialog = null"
    />
    <AppDialog
      v-else-if="dialog === 'taken'"
      title="Replace what is already there?"
      :help="`Already in your repertoires: ${takenNames.join(', ')}.`"
      confirm-label="Replace"
      cancel-label="Keep both"
      @confirm="addImported(true)"
      @cancel="addImported(false)"
    />
  </div>
</template>

<style scoped>
.library {
  display: grid;
  /* A long name must not widen the panel. */
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-2);
  margin-bottom: var(--space-4);
}
.open-row {
  display: flex;
  align-items: center;
  gap: var(--space-1);
}
select {
  min-width: 0;
  min-height: 2.45rem;
  flex: 1;
  padding: 0 var(--space-2);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  font: inherit;
  font-size: 0.86rem;
  font-weight: 700;
}
.icon-button {
  display: grid;
  width: 1.9rem;
  height: 2.45rem;
  place-items: center;
  background: transparent;
  border-radius: var(--radius-sm);
  color: var(--text-muted);
  cursor: pointer;
}
.icon-button:hover {
  background: var(--accent-soft);
  color: var(--accent-strong);
}
.icon-button svg {
  width: 1rem;
  height: 1rem;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.5;
}
.actions {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(5.4rem, 1fr));
  gap: var(--space-2);
}
.action {
  position: relative;
  display: grid;
  min-height: 2.2rem;
  padding: 0 var(--space-2);
  place-items: center;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  color: var(--text);
  cursor: pointer;
  font: inherit;
  font-size: 0.78rem;
  font-weight: 700;
}
.action:hover {
  background: var(--accent-soft);
}
.action:has(input:focus-visible) {
  outline: 3px solid var(--accent);
  outline-offset: 1px;
}
.action input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
}
</style>
