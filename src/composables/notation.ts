import { ref } from 'vue'

const STORAGE_KEY = 'notation'
const FRENCH = { K: 'R', Q: 'D', R: 'T', B: 'F', N: 'C' } as const
const ENGLISH = { R: 'K', D: 'Q', T: 'R', F: 'B', C: 'N' } as const

function loadIsFrench(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'french'
  } catch {
    return false // Storage is unavailable.
  }
}

/** Show pieces as R D T F C instead of K Q R B N. The repertoire itself always stays in English. */
export const isFrenchNotation = ref(loadIsFrench())

export function setFrenchNotation(isFrench: boolean): void {
  isFrenchNotation.value = isFrench
  try {
    localStorage.setItem(STORAGE_KEY, isFrench ? 'french' : 'english')
  } catch {
    // The choice still applies until the app closes.
  }
}

/** A move as the user reads it. */
export function displayMove(move: string): string {
  if (!isFrenchNotation.value) return move
  return move.replace(/[KQRBN]/g, (piece) => FRENCH[piece as keyof typeof FRENCH])
}

/** A typed move in English. In French, R is the king; English letters that French lacks still work. */
export function readMove(typed: string): string {
  if (!isFrenchNotation.value) return typed
  return typed.replace(/[RDTFC]/g, (piece) => ENGLISH[piece as keyof typeof ENGLISH])
}

/** "3. Nf3 d5 4. c4", or "3… d5 4. c4" when the first move is Black's. `firstPly` counts from 0. */
export function numberedMoves(moves: readonly string[], firstPly = 0): string {
  return moves
    .map((san, index) => {
      const move = displayMove(san)
      const ply = firstPly + index
      const number = Math.floor(ply / 2) + 1
      if (ply % 2 === 0) return `${number}. ${move}`
      return index === 0 ? `${number}… ${move}` : move
    })
    .join(' ')
}
