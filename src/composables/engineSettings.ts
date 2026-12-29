/** Search until the position changes or the engine is switched off. */
export const NO_LIMIT = 0
export const THINKING_TIMES = [500, 3000, 10_000, 60_000, NO_LIMIT] as const
export const MOVE_COUNTS = [1, 2, 3] as const

export interface EngineSettings {
  /** Time spent on each position, or NO_LIMIT. */
  thinkingMs: number
  /** How many moves to suggest. */
  moves: number
}

const STORAGE_KEY = 'engineSettings'
/** Half a second still reaches about depth 14 on a slow computer. */
const DEFAULTS: EngineSettings = { thinkingMs: 500, moves: 1 }

function pick(choices: readonly number[], value: unknown, fallback: number): number {
  return choices.find((choice) => choice === value) ?? fallback
}

export function loadEngineSettings(): EngineSettings {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (typeof stored !== 'object' || stored === null) return { ...DEFAULTS }
    return {
      thinkingMs: pick(THINKING_TIMES, Reflect.get(stored, 'thinkingMs'), DEFAULTS.thinkingMs),
      moves: pick(MOVE_COUNTS, Reflect.get(stored, 'moves'), DEFAULTS.moves),
    }
  } catch {
    return { ...DEFAULTS } // Storage is unavailable or damaged; the defaults always work.
  }
}

export function saveEngineSettings(settings: EngineSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // The settings still apply until the app closes.
  }
}
