import { onScopeDispose, ref, watch, type Ref } from 'vue'
import { Chess } from 'chess.js'

const ENGINE_FILE = 'engine/stockfish-19-lite-single.js'
/** Short enough for a slow computer, where it still reaches about depth 14. */
const THINKING_MS = 500
/** An engine that cannot load its files stays silent, so silence this long counts as a failure. */
const START_LIMIT_MS = 30_000

export interface Advice {
  /** From White's side: pawns such as "+0.33", or moves to mate such as "#-3". */
  score: string
  /** Null when the side to move has no legal move. */
  move: string | null
}

function readScore(info: string, fen: string): string | null {
  const [, unit, value] = info.match(/ score (cp|mate) (-?\d+)(?! \w+bound)\b/) ?? []
  if (!unit) return null
  // The engine scores for the side to move.
  const score = Number(value) * (fen.split(' ')[1] === 'b' ? -1 : 1)
  if (unit === 'mate') return `#${score}`
  return `${score > 0 ? '+' : ''}${(score / 100).toFixed(2)}`
}

function toSan(fen: string, move: string): string | null {
  if (move === '(none)') return null
  return new Chess(fen).move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] })
    .san
}

/** Stockfish's advice on a position. It runs, and uses memory, only while `fen` is not null. */
export function useEngine(fen: Ref<string | null>) {
  const advice = ref<Advice | null>(null)
  const failed = ref(false)
  let worker: Worker | null = null
  let searching = false
  let outdated = false
  let score = ''
  let startTimer: ReturnType<typeof setTimeout> | undefined

  function stop(): void {
    clearTimeout(startTimer)
    worker?.terminate()
    worker = null
    searching = false
  }

  function fail(): void {
    stop()
    failed.value = true
  }

  function start(): Worker {
    const engine = new Worker(new URL(ENGINE_FILE, document.baseURI))
    engine.onmessage = (event: MessageEvent<unknown>) => {
      clearTimeout(startTimer)
      read(String(event.data))
    }
    engine.onerror = fail
    startTimer = setTimeout(fail, START_LIMIT_MS)
    return engine
  }

  function search(): void {
    searching = true
    outdated = false
    worker?.postMessage(`position fen ${fen.value}`)
    worker?.postMessage(`go movetime ${THINKING_MS}`)
  }

  function read(line: string): void {
    if (!fen.value) return
    if (line.startsWith('info')) score = readScore(line, fen.value) ?? score
    if (!line.startsWith('bestmove')) return
    // Every search ends with one bestmove, also when it was stopped for a newer position.
    searching = false
    if (outdated) search()
    else advice.value = { score, move: toSan(fen.value, line.split(' ')[1]) }
  }

  watch(
    fen,
    (position) => {
      advice.value = null
      failed.value = false
      if (!position) return stop()
      worker ??= start()
      if (!searching) return search()
      outdated = true
      worker.postMessage('stop')
    },
    { immediate: true },
  )
  onScopeDispose(stop)

  return { advice, failed }
}
