<script setup lang="ts">
import { computed } from 'vue'
import { numberedMoves } from '../composables/notation'
import { drawnKey, useTrainingDraw, type DrawnLine, type LineResult } from '../stores/trainingDraw'

const emit = defineEmits<{ review: [line: DrawnLine] }>()
const MOST_MISSED = 5
const draw = useTrainingDraw()

function summary(results: LineResult[]) {
  const clean = results.filter(({ mistakes }) => !mistakes).length
  return {
    lines: results.length,
    clean: `${Math.round((clean / results.length) * 100)}%`,
    mistakes: results.reduce((total, { mistakes }) => total + mistakes, 0),
  }
}
function groupBy(key: (result: LineResult) => string): LineResult[][] {
  const groups = new Map<string, LineResult[]>()
  for (const result of draw.results)
    groups.set(key(result), [...(groups.get(key(result)) ?? []), result])
  return [...groups.values()]
}

const total = computed(() => summary(draw.results))
const repertoires = computed(() =>
  groupBy(({ repertoire }) => repertoire).map((results) => ({
    id: results[0].repertoire,
    name: results[0].name,
    ...summary(results),
  })),
)
/** A line trained several times counts once, with all its mistakes. */
const missed = computed(() =>
  groupBy(drawnKey)
    .map((results) => ({ ...results[0], mistakes: summary(results).mistakes }))
    .filter(({ mistakes }) => mistakes)
    .sort((a, b) => b.mistakes - a.mistakes)
    .slice(0, MOST_MISSED),
)
</script>

<template>
  <p v-if="!draw.results.length">No line was finished.</p>
  <template v-else>
    <dl class="total">
      <div>
        <dt>Lines played</dt>
        <dd>{{ total.lines }}</dd>
      </div>
      <div>
        <dt>Without a mistake</dt>
        <dd>{{ total.clean }}</dd>
      </div>
      <div>
        <dt>Mistakes</dt>
        <dd>{{ total.mistakes }}</dd>
      </div>
    </dl>
    <table v-if="repertoires.length > 1">
      <thead>
        <tr>
          <th scope="col">Repertoire</th>
          <th scope="col">Lines</th>
          <th scope="col">Clean</th>
          <th scope="col">Mistakes</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in repertoires" :key="row.id">
          <th scope="row">{{ row.name }}</th>
          <td>{{ row.lines }}</td>
          <td>{{ row.clean }}</td>
          <td>{{ row.mistakes }}</td>
        </tr>
      </tbody>
    </table>
    <section v-if="missed.length" class="missed" aria-labelledby="missed-title">
      <h3 id="missed-title">Lines to review</h3>
      <ul>
        <li v-for="item in missed" :key="drawnKey(item)">
          <button type="button" title="Open this line in Replay" @click="emit('review', item)">
            <span
              ><span v-if="repertoires.length > 1" class="origin">{{ item.name }}</span
              >{{ numberedMoves(item.line) }}</span
            >
            <span class="count"
              >{{ item.mistakes }} {{ item.mistakes === 1 ? 'mistake' : 'mistakes' }}</span
            >
          </button>
        </li>
      </ul>
    </section>
  </template>
</template>

<style scoped>
p,
dl,
dd,
h3,
ul {
  margin: 0;
}
.total {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--space-2) var(--space-6);
}
.total div {
  display: flex;
  flex-direction: column-reverse;
}
dt,
.count,
.origin,
thead th {
  color: var(--text-muted);
  font-size: 0.78rem;
  font-weight: 400;
}
dd {
  color: var(--text);
  font-size: 1.5rem;
  font-weight: 750;
  font-variant-numeric: tabular-nums;
}
table,
.missed {
  width: min(100%, 30rem);
}
table {
  border-collapse: collapse;
  color: var(--text);
  font-size: 0.84rem;
  font-variant-numeric: tabular-nums;
}
th,
td {
  padding: var(--space-1) var(--space-2);
  border-bottom: 1px solid var(--border);
  text-align: right;
}
th:first-child {
  overflow-wrap: anywhere;
  text-align: left;
}
h3 {
  margin-bottom: var(--space-2);
  color: var(--text);
  font-size: 0.9rem;
  text-align: left;
}
ul {
  display: grid;
  gap: var(--space-2);
  padding: 0;
  list-style: none;
}
.missed button {
  display: flex;
  width: 100%;
  min-height: 2.75rem;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: var(--text);
  cursor: pointer;
  font-size: 0.82rem;
  text-align: left;
}
.missed button:hover {
  border-color: var(--accent);
}
.origin {
  display: block;
}
.count {
  flex: none;
}
</style>
