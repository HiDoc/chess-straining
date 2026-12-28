import { getMoveKeys, type RepertoireMove } from '../stores/repertoire'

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
