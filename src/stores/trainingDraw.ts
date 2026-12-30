import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { allCompleteLines, startsWith } from '../composables/repertoireLines'
import { excludedLinesKey, useLibraryStore } from './library'
import { useRepertoireStore, type RepertoireColor } from './repertoire'

type ExcludedLines = Record<RepertoireColor, string[]>

/** A line, and the repertoire it is from. */
export interface DrawnLine {
  repertoire: string
  color: RepertoireColor
  line: string[]
}

/** A line trained to its end. */
export interface LineResult extends DrawnLine {
  /** The name of the repertoire. */
  name: string
  mistakes: number
}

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

/** Identifies a line among those of every repertoire. */
export function drawnKey({ repertoire, color, line }: DrawnLine): string {
  return [repertoire, color, ...line].join(' ')
}

/**
 * The lines a training session draws from, and how they went. Excluding a line never changes the
 * repertoire.
 */
export const useTrainingDraw = defineStore('trainingDraw', () => {
  const repertoireStore = useRepertoireStore()
  const library = useLibraryStore()
  /** By repertoire, read from the storage until one of its lines is excluded. */
  const excluded = ref<Record<string, ExcludedLines>>({})
  /** Only lines that go on from this position are drawn, and training starts there. */
  const branch = ref<string[]>([])
  /** The repertoires trained together; empty when only the open one is trained. */
  const several = ref<string[]>([])
  const results = ref<LineResult[]>([])
  /** The results were shown: the next one starts a new list. */
  const isEnded = ref(false)
  /** The line on the board. A change to another repertoire or color is made by hand. */
  let shown: DrawnLine | null = null

  const openName = computed(
    () => library.entries.find(({ id }) => id === library.openId)?.name ?? 'Repertoire',
  )
  /** The lines of the open repertoire, on the side being trained. */
  const lines = computed(() =>
    allCompleteLines(repertoireStore.repertoire[repertoireStore.currentColor]).filter(
      (line) => line.length > branch.value.length && startsWith(line, branch.value),
    ),
  )
  const remaining = computed(() => withoutExcluded(lines.value.map(inOpen)).map(({ line }) => line))
  /** The lines of the whole session. */
  const sessionLines = computed(() =>
    several.value.length ? several.value.flatMap(linesIn) : lines.value.map(inOpen),
  )
  const sessionRemaining = computed(() => withoutExcluded(sessionLines.value))

  watch(
    () => repertoireStore.currentColor,
    (color) => {
      if (color !== shown?.color) startSession()
    },
    { flush: 'sync' },
  )
  watch(
    () => library.openId,
    (id) => {
      if (id !== shown?.repertoire) startSession()
    },
    { flush: 'sync' },
  )

  function inOpen(line: string[]): DrawnLine {
    return { repertoire: library.openId, color: repertoireStore.currentColor, line }
  }

  /** The saved lines of a repertoire, for both sides; none when it was deleted or is damaged. */
  function linesIn(repertoire: string): DrawnLine[] {
    // The entries change with every save, which the storage itself does not report.
    if (!library.entries.some(({ id }) => id === repertoire)) return []
    try {
      const data = library.read(repertoire)
      return (['white', 'black'] as const).flatMap((color) =>
        allCompleteLines(data[color]).map((line) => ({ repertoire, color, line })),
      )
    } catch {
      return []
    }
  }

  function excludedIn(repertoire: string): ExcludedLines {
    return excluded.value[repertoire] ?? loadExcluded(repertoire)
  }

  function withoutExcluded(drawn: DrawnLine[]): DrawnLine[] {
    const keys = new Set(
      [...new Set(drawn.map(({ repertoire }) => repertoire))].flatMap((repertoire) => {
        const { white, black } = excludedIn(repertoire)
        return [
          ...white.map((key) => `${repertoire} white ${key}`),
          ...black.map((key) => `${repertoire} black ${key}`),
        ]
      }),
    )
    return drawn.filter((item) => !keys.has(drawnKey(item)))
  }

  function setExcluded(repertoire: string, next: ExcludedLines): void {
    excluded.value[repertoire] = next
    try {
      localStorage.setItem(excludedLinesKey(repertoire), JSON.stringify(next))
    } catch {
      // The lines stay excluded until the app closes.
    }
  }

  /** Train these repertoires together, or the open one, with no results yet. */
  function startSession(repertoires: string[] = []): void {
    several.value = repertoires
    branch.value = []
    results.value = []
    isEnded.value = false
    shown = null
  }

  /** Open the repertoire of a line, on its side. Throws when it cannot be read. */
  function show(drawn: DrawnLine): void {
    shown = drawn
    repertoireStore.showRepertoire(drawn.repertoire, drawn.color)
  }

  /** A random line that is left, other than `previous` when there is a choice. */
  function pick(previous?: DrawnLine): DrawnLine | null {
    // The branch itself can have been deleted.
    if (!lines.value.length) branch.value = []
    const left = sessionRemaining.value
    const previousKey = previous && drawnKey(previous)
    const others = left.filter((item) => drawnKey(item) !== previousKey)
    const choices = others.length ? others : left
    return choices[Math.floor(Math.random() * choices.length)] ?? null
  }

  function exclude(line: string[]): void {
    const { openId } = library
    const color = repertoireStore.currentColor
    const current = excludedIn(openId)
    setExcluded(openId, { ...current, [color]: [...current[color], lineKey(line)] })
  }

  function record(drawn: DrawnLine, mistakes: number): void {
    if (isEnded.value) results.value = []
    isEnded.value = false
    const { repertoire, color, line } = drawn
    results.value.push({ repertoire, color, line, name: openName.value, mistakes })
  }

  /** Put the lines of this session back in the draw, and forget its results. */
  function restart(): void {
    const keys = new Set(sessionLines.value.map(drawnKey))
    for (const repertoire of several.value.length ? several.value : [library.openId]) {
      const { white, black } = excludedIn(repertoire)
      const keep = (color: RepertoireColor, excludedKeys: string[]) =>
        excludedKeys.filter((key) => !keys.has(`${repertoire} ${color} ${key}`))
      setExcluded(repertoire, { white: keep('white', white), black: keep('black', black) })
    }
    results.value = []
    isEnded.value = false
  }

  /** Put every line of a repertoire back in the draw, after it was replaced or deleted. */
  function forget(repertoire: string): void {
    localStorage.removeItem(excludedLinesKey(repertoire))
    excluded.value[repertoire] = { white: [], black: [] }
    if (repertoire === library.openId) branch.value = []
  }

  return {
    branch,
    several,
    results,
    isEnded,
    openName,
    lines,
    remaining,
    sessionLines,
    sessionRemaining,
    linesIn,
    startSession,
    show,
    pick,
    exclude,
    record,
    restart,
    forget,
  }
})
