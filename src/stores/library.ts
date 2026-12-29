import { ref } from 'vue'
import { defineStore } from 'pinia'
import {
  isRecord,
  readNamedRepertoire,
  readRepertoire,
  type RepertoireData,
} from '../composables/repertoireFormat'

const PREFIX = 'repertoire:'
const OPEN_KEY = 'open-repertoire'
/** Where the only repertoire was kept before there could be several, the latest key first. */
const OLD_KEYS = ['chess-repertoire', 'chess-training-repertoire']
const OLD_EXCLUDED_KEY = 'training-excluded-lines'
const DEFAULT_NAME = 'My repertoire'

export interface LibraryEntry {
  id: string
  name: string
}

export const repertoireKey = (id: string) => `${PREFIX}${id}`
export const excludedLinesKey = (id: string) => `${OLD_EXCLUDED_KEY}:${id}`

function storedName(id: string): string | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(repertoireKey(id)) ?? 'null')
    return isRecord(value) && typeof value.name === 'string' ? value.name : null
  } catch {
    return null
  }
}

/**
 * The saved repertoires, each under its own key together with its name, so that saving one never
 * touches the others. Functions that write throw when the storage is full or unavailable.
 */
export const useLibraryStore = defineStore('library', () => {
  const entries = ref<LibraryEntry[]>([])
  /** Empty while the repertoire on screen is not saved yet. */
  const openId = ref('')

  function refresh(): void {
    entries.value = Object.keys(localStorage)
      .filter((key) => key.startsWith(PREFIX))
      .map((key) => key.slice(PREFIX.length))
      .map((id) => ({ id, name: storedName(id) ?? 'Unreadable repertoire' }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
  }

  function write(id: string, name: string, { white, black }: RepertoireData): void {
    localStorage.setItem(repertoireKey(id), JSON.stringify({ name, white, black }))
    refresh()
  }

  function read(id: string): RepertoireData {
    const { white, black } = readNamedRepertoire(
      JSON.parse(localStorage.getItem(repertoireKey(id)) ?? 'null'),
    )
    return { white, black }
  }

  function add(name: string, data: RepertoireData): string {
    const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`
    write(id, name, data)
    return id
  }

  function rename(id: string, name: string): void {
    write(id, name, read(id))
  }

  function remove(id: string): void {
    localStorage.removeItem(repertoireKey(id))
    refresh()
  }

  function setOpen(id: string): void {
    openId.value = id
    try {
      localStorage.setItem(OPEN_KEY, id)
    } catch {
      // Another repertoire can open at the next start; nothing is lost.
    }
  }

  /** Save the open repertoire, as a new one when it is not in the library yet. */
  function save(data: RepertoireData, newName = DEFAULT_NAME): void {
    const id = openId.value
    if (!id) return setOpen(add(newName, data))
    const known = entries.value.find((entry) => entry.id === id)
    write(id, storedName(id) ?? known?.name ?? newName, data)
  }

  function tryToSave(data: RepertoireData, newName: string): void {
    try {
      save(data, newName)
    } catch {
      // It stays on screen; the first change to it reports the problem.
    }
  }

  /** The repertoire from before the library. What it was stored in is left in place as a backup. */
  function moveOldRepertoire(): RepertoireData | null {
    const old = OLD_KEYS.map((key) => localStorage.getItem(key)).find((value) => value !== null)
    if (!old) return null
    const data = readRepertoire(JSON.parse(old))
    try {
      const id = add(DEFAULT_NAME, data)
      const excluded = localStorage.getItem(OLD_EXCLUDED_KEY)
      if (excluded) localStorage.setItem(excludedLinesKey(id), excluded)
      setOpen(id)
    } catch {
      // It stays on screen, and the next start tries again.
    }
    return data
  }

  /** The repertoire that was open last; null at the very first start. */
  function load(): RepertoireData | null {
    refresh()
    if (!entries.value.length) return moveOldRepertoire()
    const last = localStorage.getItem(OPEN_KEY)
    const { id } = entries.value.find((entry) => entry.id === last) ?? entries.value[0]
    const data = read(id)
    setOpen(id)
    return data
  }

  return { entries, openId, load, read, write, add, rename, remove, setOpen, save, tryToSave }
})
