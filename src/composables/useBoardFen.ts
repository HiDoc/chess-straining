import { computed, type Ref } from 'vue'
import { Chess } from 'chess.js'
import { useRepertoireStore } from '../stores/repertoire'

/** The position on the board while `isOn`, otherwise null. */
export function useBoardFen(isOn: Ref<boolean>) {
  const store = useRepertoireStore()
  return computed(() => {
    if (!isOn.value) return null
    const game = new Chess()
    for (const move of store.currentLine) game.move(move)
    return game.fen()
  })
}
