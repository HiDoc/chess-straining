import { onScopeDispose, ref, watch, type Ref } from 'vue'
import { Chess } from 'chess.js'
import { NO_LIMIT, type EngineSettings } from './engineSettings'

const ENGINE_FILE = 'engine/stockfish-19-lite-single.js'
/** An engine that cannot load its files stays silent, so silence this long counts as a failure. */
const START_LIMIT_MS = 30_000

export interface Advice {
  /** From White's side: pawns such as "+0.33", or moves to mate such as "#-3". */
  score: string
  /** The best move and how the game could go on. */
  line: string[]
}

/** Longer continuations are mostly guesses, and take too much room. */
const LINE_LENGTH = 8

function readScore(info: string, fen: string): string | null {
  const [, unit, value] = info.match(/ score (cp|mate) (-?\d+)(?! \w+bound)\b/) ?? []
  if (!unit) return null
  // The engine scores for the side to move.
  const score = Number(value) * (fen.split(' ')[1] === 'b' ? -1 : 1)
  if (unit === 'mate') return `#${score}`
  return `${score > 0 ? '+' : ''}${(score / 100).toFixed(2)}`
}

function toSan(fen: string, moves: string[]): string[] {
  const game = new Chess(fen)
  return moves.map(
    (move) => game.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] }).san,
  )
}

/**
 * Stockfish's best moves in a position, best first; empty when no move is legal, null until known.
 * They get better, and `depth` grows, for as long as the search goes on.
 * It runs, and uses memory, only while `fen` is not null.
 */
export function useEngine(fen: Ref<string | null>, settings: Ref<EngineSettings>) {
  const advice = ref<Advice[] | null>(null)
  const depth = ref(0)
  const failed = ref(false)
  let worker: Worker | null = null
  let searching = false
  let outdated = false
  let round: Advice[] = []
  let roundDepth = 0
  let roundLength = 0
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
    round = []
    roundLength = Math.min(settings.value.moves, new Chess(fen.value ?? undefined).moves().length)
    const { thinkingMs } = settings.value
    worker?.postMessage(`setoption name MultiPV value ${settings.value.moves}`)
    worker?.postMessage(`position fen ${fen.value}`)
    worker?.postMessage(thinkingMs === NO_LIMIT ? 'go infinite' : `go movetime ${thinkingMs}`)
  }

  /**
   * The engine ranks its moves again at every depth. Only a finished ranking counts: the last one is
   * usually cut short, and mixes depths and scores that are only a bound.
   */
  function readInfo(info: string, position: string): void {
    const score = readScore(info, position)
    const moves = info
      .match(/ pv (.+)/)?.[1]
      .trim()
      .split(' ')
      .slice(0, LINE_LENGTH)
    const infoDepth = Number(info.match(/ depth (\d+)/)?.[1])
    const rank = Number(info.match(/ multipv (\d+)/)?.[1] ?? 1)
    if (rank === 1) {
      round = []
      roundDepth = infoDepth
    }
    if (!score || !moves || infoDepth !== roundDepth || rank !== round.length + 1) return
    round = [...round, { score, line: toSan(position, moves) }]
    if (round.length < roundLength) return
    advice.value = round
    depth.value = roundDepth
  }

  function read(line: string): void {
    if (!fen.value) return
    // An outdated search is about another position, where these moves can be illegal.
    if (line.startsWith('info') && !outdated) readInfo(line, fen.value)
    if (!line.startsWith('bestmove')) return
    // Every search ends with one bestmove, also when it was stopped for a newer one.
    searching = false
    if (outdated) search()
    else advice.value ??= round
  }

  watch(
    [fen, settings],
    ([position]) => {
      advice.value = null
      failed.value = false
      if (!position) return stop()
      worker ??= start()
      if (!searching) return search()
      outdated = true
      worker.postMessage('stop')
    },
    { immediate: true, deep: true },
  )
  onScopeDispose(stop)

  return { advice, depth, failed }
}
