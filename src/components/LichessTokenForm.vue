<script setup lang="ts">
import { ref } from 'vue'
import { setLichessToken } from '../composables/lichessToken'

const TOKEN_PAGE = 'https://lichess.org/account/oauth/token/create?description=Opening+practice'
const typed = ref('')

function save() {
  const token = typed.value.trim()
  if (token) setLichessToken(token)
}
</script>

<template>
  <form @submit.prevent="save">
    <p>
      To compare with all Lichess players,
      <a :href="TOKEN_PAGE" target="_blank" rel="noopener">create a free token</a>
      with no permission checked, and paste it here. It stays in this browser.
    </p>
    <div class="row">
      <input
        v-model="typed"
        type="password"
        aria-label="Lichess token"
        placeholder="lip_…"
        autocomplete="off"
      />
      <button type="submit" :disabled="!typed.trim()">Save</button>
    </div>
  </form>
</template>

<style scoped>
form {
  display: grid;
  gap: var(--space-2);
  margin-top: var(--space-3);
}
p {
  margin: 0;
}
a {
  color: var(--accent-strong);
}
.row {
  display: flex;
  gap: var(--space-2);
}
input,
button {
  min-height: 2.2rem;
  padding: 0 var(--space-3);
  color: var(--text);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  font-size: 0.8rem;
}
input {
  min-width: 0;
  flex: 1;
}
button {
  cursor: pointer;
  font-weight: 700;
}
</style>
