import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { allCompleteLines, startsWith } from '../composables/repertoireLines'
import { excludedLinesKey, useLibraryStore } from './library'
import { useRepertoireStore, type RepertoireColor } from './repertoire'

type ExcludedLines = Record<RepertoireColor, string[]>

export function lineKey(line: string[]): string {
  return line.join(' ')
}

function loadExcluded(repertoireId: string): ExcludedLines {
  const none: ExcludedLines = { white: [], black: [] }
  try {
    const stored: unknown = JSON.parse(
      localStorage.getItem(excludedLinesKey(repertoireId)) ?? 'null',
    )
    if (typeof stored !== 'object' || stored === null) return none
    const read = (color: RepertoireColor) => {
      const keys: unknown = Reflect.get(stored, color)
      return Array.isArray(keys) ? keys.filter((key) => typeof key === 'string') : []
    }
    return { white: read('white'), black: read('black') }
  } catch {
    return none // Storage is unavailable or damaged: every line is drawn again.
  }
}

/** The lines a training session draws from. Excluding a line never changes the repertoire. */
export const useTrainingDraw = defineStore('trainingDraw', () => {
  const repertoireStore = useRepertoireStore()
  const library = useLibraryStore()
  const excluded = ref(loadExcluded(library.openId))
  /** Only lines that go on from this position are drawn, and training starts there. */
  const branch = ref<string[]>([])

  const lines = computed(() =>
    allCompleteLines(repertoireStore.repertoire[repertoireStore.currentColor]).filter(
      (line) => line.length > branch.value.length && startsWith(line, branch.value),
    ),
  )
  const remaining = computed(() => {
    const keys = new Set(excluded.value[repertoireStore.currentColor])
    return lines.value.filter((line) => !keys.has(lineKey(line)))
  })

  watch(
    () => repertoireStore.currentColor,
    () => (branch.value = []),
    { flush: 'sync' },
  )
  watch(() => library.openId, reload, { flush: 'sync' })

  function reload(): void {
    excluded.value = loadExcluded(library.openId)
    branch.value = []
  }

  function save(): void {
    try {
      localStorage.setItem(excludedLinesKey(library.openId), JSON.stringify(excluded.value))
    } catch {
      // The lines stay excluded until the app closes.
    }
  }

  /** A random line that is left, other than `previous` when there is a choice. */
  function pick(previous: string[] = []): string[] | null {
    // The branch itself can have been deleted.
    if (!lines.value.length) branch.value = []
    const others = remaining.value.filter((line) => lineKey(line) !== lineKey(previous))
    const choices = others.length ? others : remaining.value
    return choices[Math.floor(Math.random() * choices.length)] ?? null
  }

  function exclude(line: string[]): void {
    excluded.value[repertoireStore.currentColor].push(lineKey(line))
    save()
  }

  /** Put the lines of this branch, or all of them, back in the draw. */
  function restart(): void {
    const color = repertoireStore.currentColor
    const keys = new Set(lines.value.map(lineKey))
    excluded.value[color] = branch.value.length
      ? excluded.value[color].filter((key) => !keys.has(key))
      : []
    save()
  }

  /** Put every line of a repertoire back in the draw, after it was replaced or deleted. */
  function forget(repertoireId: string): void {
    localStorage.removeItem(excludedLinesKey(repertoireId))
    if (repertoireId === library.openId) reload()
  }

  return { branch, lines, remaining, pick, exclude, restart, forget }
})
