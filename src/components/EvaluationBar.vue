<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useEngineStore } from '../stores/engine'

defineProps<{ orientation: 'white' | 'black' }>()
const engine = useEngineStore()

/** The last known score stays while the engine thinks about a new position. */
const score = ref('')
watch(
  () => engine.advice?.[0]?.score,
  (latest) => {
    if (latest) score.value = latest
  },
  { immediate: true },
)

/** White's part of the bar, in percent: Lichess's estimate of its chances to win. */
const whiteShare = computed(() => {
  if (score.value.startsWith('#')) return score.value.startsWith('#-') ? 0 : 100
  return 100 / (1 + Math.exp(-0.368208 * Number(score.value)))
})
const shortScore = computed(() => {
  if (engine.failed) return '!'
  // The bar is too narrow for two decimals.
  return score.value.startsWith('#') ? score.value : Math.abs(Number(score.value)).toFixed(1)
})
const label = computed(() => {
  if (engine.failed) return 'The engine could not start'
  return score.value ? `Evaluation ${score.value}` : 'Evaluating…'
})
</script>

<template>
  <div class="evaluation-bar" :class="orientation" role="img" :aria-label="label" :title="label">
    <div class="white-share" :style="{ height: `${whiteShare}%` }"></div>
    <span v-if="score || engine.failed" class="score" :class="{ leading: whiteShare >= 50 }">
      {{ shortScore }}
    </span>
  </div>
</template>

<style scoped>
.evaluation-bar {
  position: relative;
  display: flex;
  width: 2.2rem;
  flex: none;
  flex-direction: column;
  justify-content: flex-end;
  overflow: hidden;
  background: #35302b;
  border: 1px solid var(--border);
  border-radius: 0.3rem;
}
.evaluation-bar.black {
  justify-content: flex-start;
}
.white-share {
  background: #f7f5f0;
  transition: height 300ms ease;
}
/* On the side of whoever is better, where the bar has its color. */
.score {
  position: absolute;
  top: 0.25rem;
  right: 0;
  left: 0;
  color: #fff;
  font-size: 0.76rem;
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  text-align: center;
}
.white .score.leading,
.black .score:not(.leading) {
  top: auto;
  bottom: 0.25rem;
}
.score.leading {
  color: #2b2622;
}
</style>
