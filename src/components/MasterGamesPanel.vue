<script setup lang="ts">
import { computed, ref } from 'vue'
import SwitchHeading from './SwitchHeading.vue'
import { useBoardFen } from '../composables/useBoardFen'
import { useMasterGames } from '../composables/useMasterGames'
import { useRepertoireStore } from '../stores/repertoire'

const store = useRepertoireStore()
const isOn = ref(false)
// Never in training, where it would give the answer away.
const isShown = computed(() => isOn.value && store.mode !== 'train')
const { moves, failed } = useMasterGames(useBoardFen(isShown))

const percent = new Intl.NumberFormat('en', { style: 'percent' })
const count = new Intl.NumberFormat('en')
</script>

<template>
  <section v-if="store.mode !== 'train'" aria-labelledby="masters-title">
    <SwitchHeading
      v-model="isOn"
      title-id="masters-title"
      title="Most played"
      label="Master games from Lichess"
    />
    <div v-if="isOn" class="played" role="status">
      <p v-if="failed">Could not reach the Lichess database.</p>
      <p v-else-if="!moves">Loading…</p>
      <p v-else-if="!moves.length">No master games here.</p>
      <table v-else>
        <thead>
          <tr>
            <th scope="col">Move</th>
            <th scope="col">Share</th>
            <th scope="col">Games</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="{ san, share, games } in moves" :key="san">
            <th scope="row">
              {{ san }}
              <span v-if="store.isValidMove(san)" class="known">✓ in your lines</span>
            </th>
            <td>{{ share < 0.01 ? '<1%' : percent.format(share) }}</td>
            <td>{{ count.format(games) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<style scoped>
.played {
  margin-top: var(--space-3);
  color: var(--text-muted);
  font-size: 0.82rem;
}
p {
  margin: 0;
}
table {
  width: 100%;
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;
}
th,
td {
  padding: 0.15rem 0 0.15rem var(--space-2);
  text-align: right;
}
th:first-child {
  padding-left: 0;
  text-align: left;
}
thead th {
  font-size: 0.75rem;
  font-weight: 500;
}
tbody th {
  color: var(--text);
  font-weight: 700;
}
.known {
  margin-left: var(--space-1);
  color: var(--accent-strong);
  font-size: 0.75rem;
  font-weight: 500;
  white-space: nowrap;
}
</style>
