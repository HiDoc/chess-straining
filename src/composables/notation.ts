/** "3. Nf3 d5 4. c4", or "3… d5 4. c4" when the first move is Black's. `firstPly` counts from 0. */
export function numberedMoves(moves: readonly string[], firstPly = 0): string {
  return moves
    .map((move, index) => {
      const ply = firstPly + index
      const number = Math.floor(ply / 2) + 1
      if (ply % 2 === 0) return `${number}. ${move}`
      return index === 0 ? `${number}… ${move}` : move
    })
    .join(' ')
}
