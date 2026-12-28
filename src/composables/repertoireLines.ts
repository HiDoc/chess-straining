import { displayMove } from './notation'
import { getMoveKeys, type RepertoireMove } from '../stores/repertoire'

export function isMoveNode(value: unknown): value is RepertoireMove {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function moveEntries(node: RepertoireMove): [string, RepertoireMove][] {
  return Object.entries(node).filter(
    (entry): entry is [string, RepertoireMove] => entry[0] !== 'name' && isMoveNode(entry[1]),
  )
}

/** Whether a move, its note, or anything below it contains the text, in lower case. */
export function branchMatches(move: string, node: RepertoireMove, query: string): boolean {
  return (
    displayMove(move).toLocaleLowerCase().includes(query) ||
    Boolean(node.name?.toLocaleLowerCase().includes(query)) ||
    moveEntries(node).some(([childMove, child]) => branchMatches(childMove, child, query))
  )
}

/** The node a line leads to, or null when one of its moves is not in the repertoire. */
function nodeAt(root: RepertoireMove, line: string[]): RepertoireMove | null {
  let node = root
  for (const move of line) {
    const next = move === 'name' ? undefined : node[move]
    if (typeof next !== 'object') return null
    node = next
  }
  return node
}

export function lineExists(root: RepertoireMove, line: string[]): boolean {
  return nodeAt(root, line) !== null
}

export function startsWith(line: string[], start: string[]): boolean {
  return start.every((move, index) => move === line[index])
}

/** The part of a line that is still in the repertoire. */
export function existingPart(root: RepertoireMove, line: string[]): string[] {
  const missing = line.findIndex((_, index) => !lineExists(root, line.slice(0, index + 1)))
  return missing < 0 ? [...line] : line.slice(0, missing)
}

/** Complete a line by taking the first saved move at every position. */
export function completeLine(root: RepertoireMove, prefix: string[]): string[] {
  const line = [...prefix]
  let node = nodeAt(root, line)
  while (node) {
    const [move] = getMoveKeys(node)
    if (!move) break
    line.push(move)
    node = nodeAt(node, [move])
  }
  return line
}

export function allCompleteLines(node: RepertoireMove, prefix: string[] = []): string[][] {
  const moves = getMoveKeys(node)
  if (!moves.length) return prefix.length ? [prefix] : []
  return moves.flatMap((move) => {
    const child = nodeAt(node, [move])
    return child ? allCompleteLines(child, [...prefix, move]) : []
  })
}
