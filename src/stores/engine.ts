import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { loadEngineSettings, saveEngineSettings } from '../composables/engineSettings'
import { useBoardFen } from '../composables/useBoardFen'
import { useEngine } from '../composables/useEngine'
import { useRepertoireStore } from './repertoire'

/** One engine for the evaluation bar and the advice. Both are off at every start. */
export const useEngineStore = defineStore('engine', () => {
  const repertoireStore = useRepertoireStore()
  const isBarOn = ref(false)
  const isAdviceOn = ref(false)
  const settings = ref(loadEngineSettings())
  watch(settings, saveEngineSettings, { deep: true })

  // Advice would give the answer away in training; the bar names no move.
  const isNeeded = computed(
    () => isBarOn.value || (isAdviceOn.value && repertoireStore.mode !== 'train'),
  )
  const { advice, depth, failed } = useEngine(useBoardFen(isNeeded), settings)

  return { isBarOn, isAdviceOn, settings, advice, depth, failed }
})
