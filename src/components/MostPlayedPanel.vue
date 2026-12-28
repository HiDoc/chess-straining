<script setup lang="ts">
import { computed, ref } from 'vue'
import LichessTokenForm from './LichessTokenForm.vue'
import SwitchHeading from './SwitchHeading.vue'
import { lichessToken, setLichessToken } from '../composables/lichessToken'
import { displayMove } from '../composables/notation'
import { useBoardFen } from '../composables/useBoardFen'
import { compareMoves, useGameDatabase } from '../composables/useGameDatabase'
import { useRepertoireStore } from '../stores/repertoire'

const MOVES_SHOWN = 8

const store = useRepertoireStore()
const isOn = ref(false)
// Never in training, where it would give the answer away.
const fen = useBoardFen(computed(() => isOn.value && store.mode !== 'train'))
const { played: masters, failure: mastersFailure } = useGameDatabase('masters', fen)
const { played: players, failure: playersFailure } = useGameDatabase(
  'lichess',
  computed(() => (lichessToken.value ? fen.value : null)),
  lichessToken,
)

const moves = computed(() => compareMoves(masters.value, players.value).slice(0, MOVES_SHOWN))
const isLoading = computed(
  () =>
    (!masters.value && !mastersFailure.value) ||
    (Boolean(lichessToken.value) && !players.value && !playersFailure.value),
)

const percent = new Intl.NumberFormat('en', { style: 'percent' })
const count = new Intl.NumberFormat('en', { notation: 'compact' })
function showShare(share: number | null): string {
  if (share === null) return '–'
  return share > 0 && share < 0.01 ? '<1%' : percent.format(share)
}
</script>

<template>
  <section v-if="store.mode !== 'train'" aria-labelledby="most-played-title">
    <SwitchHeading
      v-model="isOn"
      title-id="most-played-title"
      title="Most played"
      label="Masters and Lichess players"
    />
    <div v-if="isOn" class="played">
      <div role="status">
        <p v-if="isLoading">Loading…</p>
        <p v-else-if="mastersFailure && !players">Could not reach the Lichess database.</p>
        <p v-else-if="!moves.length">No games here.</p>
        <table v-else>
          <thead>
            <tr>
              <th scope="col">Move</th>
              <th scope="col">Masters</th>
              <th v-if="players" scope="col">Players</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="move in moves" :key="move.san">
              <th scope="row">
                {{ displayMove(move.san) }}
                <span
                  v-if="store.isValidMove(move.san)"
                  class="known"
                  role="img"
                  aria-label="in your lines"
                  title="In your lines"
                  >✓</span
                >
              </th>
              <td>{{ showShare(move.masters) }}</td>
              <td v-if="players">{{ showShare(move.players) }}</td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Games</th>
              <td>{{ masters ? count.format(masters.games) : '–' }}</td>
              <td v-if="players">{{ count.format(players.games) }}</td>
            </tr>
          </tfoot>
        </table>
        <p v-if="playersFailure === 'refused'" class="problem">Lichess refused the token.</p>
        <p v-else-if="playersFailure" class="problem">Could not reach the players’ games.</p>
      </div>
      <LichessTokenForm v-if="!lichessToken || playersFailure === 'refused'" />
      <button v-else class="forget" type="button" @click="setLichessToken('')">
        Remove the Lichess token
      </button>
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
tfoot {
  font-size: 0.75rem;
}
tfoot th {
  font-weight: 500;
}
.known {
  color: var(--accent-strong);
}
.problem {
  margin-top: var(--space-2);
  color: var(--danger);
}
.forget {
  min-height: 2rem;
  padding: 0;
  margin-top: var(--space-2);
  color: var(--accent-strong);
  background: transparent;
  cursor: pointer;
  font-size: 0.78rem;
}
</style>
