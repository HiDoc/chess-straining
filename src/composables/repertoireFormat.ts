import { Chess } from 'chess.js'

export type RepertoireColor = 'white' | 'black'

/** A node is keyed by SAN moves and may carry a note in `name`. */
export interface RepertoireMove {
  [move: string]: RepertoireMove | string | undefined
  name?: string
}

export interface RepertoireData {
  white: RepertoireMove
  black: RepertoireMove
}

/** A repertoire as a backup file and the browser's storage keep it. */
export interface NamedRepertoire extends RepertoireData {
  name: string
}

export const EMPTY_REPERTOIRE: RepertoireData = { white: {}, black: {} }

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isRepertoireMove(value: unknown): value is RepertoireMove {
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

export function cloneRepertoire(data: RepertoireData): RepertoireData {
  return { white: cloneNode(data.white), black: cloneNode(data.black) }
}

export function errorMessage(error: unknown): string {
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

export function validateRepertoire(value: unknown): { data?: RepertoireData; error?: string } {
  if (!isRecord(value)) return { error: 'Repertoire must be an object' }
  if (
    !Object.prototype.hasOwnProperty.call(value, 'white') ||
    !Object.prototype.hasOwnProperty.call(value, 'black')
  ) {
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

export function hasContent(data: RepertoireData): boolean {
  return (
    getMoveKeys(data.white).length > 0 ||
    getMoveKeys(data.black).length > 0 ||
    typeof data.white.name === 'string' ||
    typeof data.black.name === 'string'
  )
}

/** The repertoire in a value of unknown origin. Throws, with the reason, when there is none. */
export function readRepertoire(value: unknown): RepertoireData {
  const result = validateRepertoire(value)
  if (!result.data) throw new Error(result.error ?? 'Invalid repertoire')
  return result.data
}

/** The same for a repertoire with its name. */
export function readNamedRepertoire(value: unknown): NamedRepertoire {
  if (!isRecord(value) || typeof value.name !== 'string') throw new Error('A name is missing')
  const { name, ...repertoire } = value
  return { name, ...readRepertoire(repertoire) }
}
