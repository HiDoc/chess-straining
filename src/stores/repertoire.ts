import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { Chess } from 'chess.js'
import {
  cloneRepertoire,
  EMPTY_REPERTOIRE,
  errorMessage,
  getMoveKeys,
  hasContent,
  isRepertoireMove,
  readRepertoire,
  validateRepertoire,
  type RepertoireColor,
  type RepertoireData,
  type RepertoireMove,
} from '../composables/repertoireFormat'
import { useLibraryStore } from './library'

export { getMoveKeys }
export type { RepertoireColor, RepertoireData, RepertoireMove }

export type SessionMode = 'replay' | 'train' | 'edit' | 'explore'

type FenEntry = { path: string[]; color: RepertoireColor }
type FenIndex = Record<RepertoireColor, Record<string, FenEntry>>

function bundledRepertoireUrl(): string {
  const base = import.meta.env.BASE_URL || './'
  if (typeof document !== 'undefined' && document.baseURI) {
    return new URL('repertoire.json', document.baseURI).toString()
  }
  if (typeof globalThis.location !== 'undefined' && globalThis.location.href) {
    return new URL('repertoire.json', new URL(base, globalThis.location.href)).toString()
  }
  return `${base.endsWith('/') ? base : `${base}/`}repertoire.json`
}

export const useRepertoireStore = defineStore('repertoire', () => {
  const library = useLibraryStore()
  const repertoire = ref<RepertoireData>(cloneRepertoire(EMPTY_REPERTOIRE))
  const currentColor = ref<RepertoireColor>('white')
  const currentLine = ref<string[]>([])
  const gameHistory = ref<string[]>([])
  const currentRepertoire = computed<RepertoireMove>(() => {
    let current: RepertoireMove = repertoire.value[currentColor.value]
    for (const move of currentLine.value) {
      const next = current[move]
      if (!isRepertoireMove(next)) return {}
      current = next
    }
    return current
  })
  const lineNames = ref<{ [key: string]: string }>({})
  const mode = ref<SessionMode>('replay')
  const loading = ref(false)
  const isLoading = computed(() => loading.value)
  const isLoaded = ref(false)
  const loadError = ref<string | null>(null)
  const importError = ref<string | null>(null)
  const saveError = ref<string | null>(null)
  const fenMap = ref<FenIndex>({ white: {}, black: {} })
  const sessionId = ref(0)

  function incrementSession() {
    sessionId.value++
  }

  function normalizeFen(fen: string): string {
    return fen.split(' ').slice(0, 4).join(' ')
  }

  function updateFenMap() {
    const map: FenIndex = { white: {}, black: {} }

    function traverse(node: RepertoireMove, path: string[], game: Chess, color: RepertoireColor) {
      const fen = normalizeFen(game.fen())
      if (path.length > 0 && !map[color][fen]) map[color][fen] = { path: [...path], color }

      for (const move of getMoveKeys(node)) {
        const child = node[move]
        if (!isRepertoireMove(child)) continue
        try {
          const played = game.move(move)
          if (!played) continue
          traverse(child, [...path, move], game, color)
          game.undo()
        } catch {
          // Invalid runtime mutations are ignored by the index; imports are validated.
        }
      }
    }

    traverse(repertoire.value.white, [], new Chess(), 'white')
    traverse(repertoire.value.black, [], new Chess(), 'black')
    fenMap.value = map
  }

  /** White, unless only Black has lines. */
  function sideWithLines({ white, black }: RepertoireData): RepertoireColor {
    return !getMoveKeys(white).length && getMoveKeys(black).length ? 'black' : 'white'
  }

  function applyValidatedData(data: RepertoireData) {
    repertoire.value = cloneRepertoire(data)
    updateFenMap()
    isLoaded.value = true
  }

  function importRepertoire(data: unknown): boolean {
    const result = validateRepertoire(data)
    if (!result.data) {
      importError.value = result.error ?? 'Invalid repertoire'
      return false
    }
    applyValidatedData(result.data)
    importError.value = null
    loadError.value = null
    return true
  }

  async function loadRepertoire(): Promise<boolean> {
    loading.value = true
    loadError.value = null
    const preserveExisting = isLoaded.value || hasContent(repertoire.value)
    let sourceError: string | null = null
    try {
      try {
        const stored = library.load()
        if (stored) {
          applyValidatedData(stored)
          currentColor.value = sideWithLines(stored)
          return true
        }
      } catch (error) {
        sourceError = `Could not read stored repertoire: ${errorMessage(error)}`
      }

      try {
        if (typeof fetch !== 'function') throw new Error('fetch is unavailable')
        const response = await fetch(bundledRepertoireUrl())
        if (response.ok === false) throw new Error(`HTTP ${response.status}`)
        const bundled = readRepertoire(await response.json())
        if (!preserveExisting) {
          applyValidatedData(bundled)
          if (!sourceError) library.tryToSave(bundled, 'Starter repertoire')
        } else isLoaded.value = true
        loadError.value = sourceError
        return true
      } catch (error) {
        const bundledError = `Could not load bundled repertoire: ${errorMessage(error)}`
        loadError.value = sourceError ? `${sourceError}; ${bundledError}` : bundledError
        return false
      }
    } finally {
      loading.value = false
    }
  }

  function saveRepertoire(): boolean {
    updateFenMap()
    const result = validateRepertoire(repertoire.value)
    if (!result.data) {
      saveError.value = result.error ?? 'Invalid repertoire'
      return false
    }
    try {
      library.save(result.data)
      saveError.value = null
      isLoaded.value = true
      return true
    } catch (error) {
      saveError.value = `Could not save repertoire: ${errorMessage(error)}`
      return false
    }
  }

  function readFromLibrary(id: string): void {
    const data = library.read(id)
    library.setOpen(id)
    applyValidatedData(data)
    loadError.value = null
    saveError.value = null
  }

  /** Show another repertoire of the library. Throws, and changes nothing, when it cannot be read. */
  function openRepertoire(id: string): void {
    readFromLibrary(id)
    navigateToPosition([], sideWithLines(repertoire.value))
  }

  /** The same for a line that is trained: the session goes on. */
  function showRepertoire(id: string, color: RepertoireColor): void {
    if (id !== library.openId) readFromLibrary(id)
    currentColor.value = color
  }

  function getRandomOpponentMove(): string | null {
    const possibleMoves = getMoveKeys(currentRepertoire.value)
    if (possibleMoves.length === 0) return null
    return possibleMoves[Math.floor(Math.random() * possibleMoves.length)]
  }

  function isValidMove(move: string): boolean {
    return getMoveKeys(currentRepertoire.value).includes(move)
  }

  function makeMove(move: string) {
    if (!isValidMove(move)) return false
    currentLine.value.push(move)
    gameHistory.value.push(move)
    return true
  }

  function rollbackMove() {
    if (currentLine.value.length > 0) {
      currentLine.value.pop()
      gameHistory.value.pop()
    }
  }

  function startNewSession(color: RepertoireColor) {
    currentColor.value = color
    currentLine.value = []
    gameHistory.value = []
    incrementSession()
  }

  function navigateToPosition(path: string[], color: RepertoireColor) {
    mode.value = 'replay'
    currentColor.value = color
    currentLine.value = [...path]
    gameHistory.value = [...path]
    incrementSession()
  }

  function addMoveToRepertoire(moves: string[], newMove: string) {
    if (!newMove || newMove === 'name') return false
    let current = repertoire.value[currentColor.value]
    for (const move of moves) {
      const next = current[move]
      if (!isRepertoireMove(next)) current[move] = {}
      current = current[move] as RepertoireMove
    }
    if (!isRepertoireMove(current[newMove])) current[newMove] = {}
    updateFenMap()
    saveRepertoire()
    return true
  }

  /** Set the note on a move, or remove it when it is empty. */
  function setNote(path: string[], note: string, color: RepertoireColor): boolean {
    let current = repertoire.value[color]
    for (const move of path) {
      const next = current[move]
      if (!isRepertoireMove(next)) return false
      current = next
    }
    const previous = current.name
    const write = (text?: string) => {
      if (text) current.name = text
      else delete current.name
    }
    write(note)
    if (saveRepertoire()) return true
    write(previous)
    return false
  }

  function getLineName(path: string[], color: RepertoireColor): string | undefined {
    let current = repertoire.value[color]
    for (const move of path) {
      const next = current[move]
      if (!isRepertoireMove(next)) return undefined
      current = next
    }
    return current.name
  }

  function findTransposition(fen: string): FenEntry | null {
    // Directly editing the exposed reactive data is supported by existing UI code.
    updateFenMap()
    const found = fenMap.value[currentColor.value][normalizeFen(fen)]
    if (!found) return null
    if (found.path.length === currentLine.value.length &&
      found.path.every((move, index) => move === currentLine.value[index])) return null
    return found
  }

  return {
    repertoire,
    currentColor,
    currentLine,
    gameHistory,
    currentRepertoire,
    lineNames,
    mode,
    loading,
    isLoading,
    isLoaded,
    loadError,
    importError,
    saveError,
    sessionId,
    loadRepertoire,
    saveRepertoire,
    importRepertoire,
    openRepertoire,
    showRepertoire,
    getRandomOpponentMove,
    isValidMove,
    makeMove,
    rollbackMove,
    startNewSession,
    navigateToPosition,
    addMoveToRepertoire,
    setNote,
    getLineName,
    findTransposition,
    incrementSession,
    updateFenMap,
  }
})
