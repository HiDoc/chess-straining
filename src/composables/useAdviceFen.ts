import { computed, type Ref } from 'vue'
import { Chess } from 'chess.js'
import { useRepertoireStore } from '../stores/repertoire'

/** The position to advise on: none in training, where advice would give the answer away. */
export function useAdviceFen(isOn: Ref<boolean>) {
  const store = useRepertoireStore()
  return computed(() => {
    if (!isOn.value || store.mode === 'train') return null
    const game = new Chess()
    for (const move of store.currentLine) game.move(move)
    return game.fen()
  })
}
