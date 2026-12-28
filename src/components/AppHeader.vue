<script setup lang="ts">
import type { SessionMode } from '../stores/repertoire'

defineProps<{ mode: SessionMode; title: string; currentColor: 'white' | 'black' }>()
const emit = defineEmits<{ 'change-mode': [mode: SessionMode] }>()

const modes = [
  ['replay', 'Replay'],
  ['train', 'Train'],
  ['edit', 'Edit'],
  ['explore', 'Explore'],
] as const
</script>

<template>
  <header class="app-header">
    <div class="brand-lockup">
      <div class="brand-mark" aria-hidden="true">O</div>
      <div>
        <p class="brand-name">Opening practice</p>
        <p class="brand-subtitle">Build recall through repetition</p>
      </div>
    </div>
    <h1 id="opening-title">{{ title }}</h1>
    <div class="header-end">
      <nav class="mode-options" aria-label="Practice mode">
        <button
          v-for="[value, label] in modes"
          :key="value"
          class="mode-option"
          :class="{ selected: mode === value }"
          type="button"
          :aria-pressed="mode === value"
          @click="emit('change-mode', value)"
        >
          {{ label }}
        </button>
      </nav>
      <div class="player-badge" :class="currentColor">
        <span class="player-dot" aria-hidden="true"></span>
        {{ currentColor === 'white' ? 'Playing as White' : 'Playing as Black' }}
      </div>
    </div>
  </header>
</template>

<style scoped>
.app-header {
  display: grid;
  min-height: var(--header-height);
  /* The title is centered, and wraps before it reaches either side. */
  grid-template-columns: minmax(max-content, 1fr) minmax(0, auto) minmax(max-content, 1fr);
  align-items: center;
  gap: var(--space-5);
  padding: var(--space-2) var(--space-5);
  background: var(--surface);
  border-bottom: 1px solid var(--border);
}
.brand-lockup,
.header-end,
.mode-options,
.player-badge {
  display: flex;
  align-items: center;
}
.brand-lockup {
  gap: var(--space-3);
}
.brand-mark {
  display: grid;
  width: 2rem;
  height: 2rem;
  flex: 0 0 auto;
  place-items: center;
  color: var(--on-accent);
  background: var(--accent);
  border-radius: var(--radius-sm);
  font-weight: 800;
}
.brand-name,
.brand-subtitle {
  margin: 0;
}
.brand-name {
  color: var(--text);
  font-size: 0.9rem;
  font-weight: 750;
}
.brand-subtitle {
  color: var(--text-muted);
  font-size: 0.78rem;
}
h1 {
  margin: 0;
  color: var(--text);
  font-size: 1.35rem;
  font-weight: 760;
  letter-spacing: -0.03em;
  line-height: 1.15;
  text-align: center;
  text-wrap: balance;
  overflow-wrap: anywhere;
}
.header-end {
  justify-content: flex-end;
  gap: var(--space-4);
}
.mode-options {
  gap: 0.15rem;
  padding: 0.2rem;
  background: var(--surface-muted);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}
.mode-option {
  min-width: 4.2rem;
  padding: 0.4rem 0.66rem;
  color: var(--text-muted);
  background: transparent;
  border-radius: 0.3rem;
  cursor: pointer;
  font-size: 0.78rem;
  font-weight: 680;
}
.mode-option:hover,
.mode-option.selected {
  color: var(--accent-strong);
}
.mode-option.selected {
  background: var(--surface);
  box-shadow: var(--shadow-sm);
}
.player-badge {
  flex: 0 0 auto;
  gap: var(--space-2);
  padding: 0.42rem 0.62rem;
  color: var(--text-muted);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 680;
}
.player-dot {
  width: 0.46rem;
  height: 0.46rem;
  border-radius: 50%;
}
.player-badge.white .player-dot {
  background: #fff;
  box-shadow: inset 0 0 0 1px rgb(0 0 0 / 20%);
}
.player-badge.black .player-dot {
  background: #1b2431;
}
/* On a phone: name and color on the first row, then the title, then the modes. */
@media (max-width: 760px) {
  .app-header {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
  }
  .header-end {
    display: contents;
  }
  h1,
  .mode-options {
    flex: 1 0 100%;
    order: 1;
  }
  h1 {
    text-align: left;
  }
  .mode-options {
    flex-wrap: wrap;
  }
  .mode-option {
    min-width: 0;
    flex: 1;
    padding-inline: 0.3rem;
  }
}
</style>
