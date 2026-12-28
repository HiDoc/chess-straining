import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { Chess } from 'chess.js'

export type RepertoireColor = 'white' | 'black'
export type SessionMode = 'replay' | 'train' | 'edit' | 'explore'

/** A node is keyed by SAN moves and may carry a note in `name`. */
export interface RepertoireMove {
  [move: string]: RepertoireMove | string | undefined
  name?: string
}

export interface RepertoireData {
  white: RepertoireMove
  black: RepertoireMove
}

export const REPERTOIRE_STORAGE_KEY = 'chess-repertoire'
const LEGACY_STORAGE_KEYS = ['chess-training-repertoire'] as const

type FenEntry = { path: string[]; color: RepertoireColor }
type FenIndex = Record<RepertoireColor, Record<string, FenEntry>>

const EMPTY_REPERTOIRE: RepertoireData = { white: {}, black: {} }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isRepertoireMove(value: unknown): value is RepertoireMove {
  return isRecord(value)
}

/** Return playable keys from a node. Metadata such as `name` is never a move. */
export function getMoveKeys(node: RepertoireMove | unknown): string[] {
  if (!isRecord(node)) return []
  return Object.keys(node).filter((key) => key !== 'name')
}

function cloneNode(node: RepertoireMove): RepertoireMove {
  const copy: RepertoireMove = {}
  for (const key of Object.keys(node)) {
    const value = node[key]
    if (key === 'name') {
      copy.name = value as string | undefined
    } else if (isRepertoireMove(value)) {
      copy[key] = cloneNode(value)
    }
  }
  return copy
}

function cloneRepertoire(data: RepertoireData): RepertoireData {
  return { white: cloneNode(data.white), black: cloneNode(data.black) }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** Validate both the shape and chess meaning of a repertoire. */
function validateNode(node: unknown, game: Chess, location: string): string | null {
  if (!isRepertoireMove(node)) return `${location} must be an object`

  for (const key of Object.keys(node)) {
    const value = node[key]
    if (key === 'name') {
      if (typeof value !== 'string') return `${location}.name must be a string`
      continue
    }

    if (!isRepertoireMove(value)) return `${location}.${key} must contain an object`

    let move
    try {
      move = game.move(key)
    } catch {
      return `${location}.${key} is not legal SAN`
    }
    // Keep imported moves canonical. chess.js accepts a few permissive forms.
    if (!move || move.san !== key) {
      if (move) game.undo()
      return `${location}.${key} is not legal SAN`
    }

    const childError = validateNode(value, game, `${location}.${key}`)
    game.undo()
    if (childError) return childError
  }
  return null
}

function validateRepertoire(value: unknown): { data?: RepertoireData; error?: string } {
  if (!isRecord(value)) return { error: 'Repertoire must be an object' }
  if (!Object.prototype.hasOwnProperty.call(value, 'white') || !Object.prototype.hasOwnProperty.call(value, 'black')) {
    return { error: 'Repertoire must contain "white" and "black" objects' }
  }
  if (Object.keys(value).some((key) => key !== 'white' && key !== 'black')) {
    return { error: 'Repertoire contains unknown top-level properties' }
  }
  if (!isRepertoireMove(value.white) || !isRepertoireMove(value.black)) {
    return { error: 'Repertoire colors must be objects' }
  }

  const whiteError = validateNode(value.white, new Chess(), 'white')
  if (whiteError) return { error: whiteError }
  const blackError = validateNode(value.black, new Chess(), 'black')
  if (blackError) return { error: blackError }
  return { data: cloneRepertoire(value as unknown as RepertoireData) }
}

function hasContent(data: RepertoireData): boolean {
  return getMoveKeys(data.white).length > 0 || getMoveKeys(data.black).length > 0 ||
    typeof data.white.name === 'string' || typeof data.black.name === 'string'
}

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
        const storage = globalThis.localStorage
        let stored = storage?.getItem(REPERTOIRE_STORAGE_KEY)
        if ((stored === null || stored === undefined) && storage) {
          for (const legacyKey of LEGACY_STORAGE_KEYS) {
            stored = storage.getItem(legacyKey)
            if (stored !== null && stored !== undefined) break
          }
        }
        if (stored !== null && stored !== undefined) {
          let parsed: unknown
          try {
            parsed = JSON.parse(stored)
          } catch (error) {
            sourceError = `Stored repertoire is invalid JSON: ${errorMessage(error)}`
          }
          if (parsed !== undefined) {
            const result = validateRepertoire(parsed)
            if (result.data) {
              applyValidatedData(result.data)
              return true
            }
            sourceError = result.error ?? 'Stored repertoire is invalid'
          }
          // The next save replaces what is stored, so keep what could not be read.
          storage?.setItem(`${REPERTOIRE_STORAGE_KEY}-unreadable`, stored)
        }
      } catch (error) {
        sourceError = `Could not read stored repertoire: ${errorMessage(error)}`
      }

      try {
        if (typeof fetch !== 'function') throw new Error('fetch is unavailable')
        const response = await fetch(bundledRepertoireUrl())
        if (response.ok === false) throw new Error(`HTTP ${response.status}`)
        const parsed: unknown = await response.json()
        const result = validateRepertoire(parsed)
        if (!result.data) throw new Error(result.error ?? 'Bundled repertoire is invalid')
        if (!preserveExisting) applyValidatedData(result.data)
        else isLoaded.value = true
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
      const storage = globalThis.localStorage
      if (!storage) throw new Error('localStorage is unavailable')
      storage.setItem(REPERTOIRE_STORAGE_KEY, JSON.stringify(result.data))
      saveError.value = null
      isLoaded.value = true
      return true
    } catch (error) {
      saveError.value = `Could not save repertoire: ${errorMessage(error)}`
      return false
    }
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
