<script setup lang="ts">
defineProps<{ titleId: string; title: string; label: string }>()
const isOn = defineModel<boolean>({ required: true })
</script>

<template>
  <div class="switch-heading">
    <div class="heading-row">
      <h3 :id="titleId">{{ title }}</h3>
      <slot />
      <label class="toggle">
        <input
          v-model="isOn"
          type="checkbox"
          role="switch"
          :aria-checked="isOn"
          :aria-label="label"
        />
        <span class="toggle-track" aria-hidden="true"><span class="toggle-thumb"></span></span>
      </label>
    </div>
    <p>{{ label }}</p>
  </div>
</template>

<style scoped>
.heading-row {
  display: flex;
  min-height: 2rem;
  align-items: center;
  gap: var(--space-2);
}
h3 {
  margin: 0 auto 0 0;
  color: var(--text);
  font-size: 0.82rem;
  font-weight: 720;
}
p {
  margin: 0;
  color: var(--text-muted);
  font-size: 0.82rem;
}
.toggle {
  position: relative;
  display: inline-flex;
  min-height: 2rem;
  align-items: center;
}
.toggle input {
  position: absolute;
  inset: 0;
  z-index: 1;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}
.toggle-track {
  display: flex;
  width: 2.35rem;
  height: 1.35rem;
  align-items: center;
  padding: 0.18rem;
  border-radius: 999px;
  background: var(--border);
  transition: background-color 150ms ease;
}
.toggle-thumb {
  width: 0.98rem;
  height: 0.98rem;
  border-radius: 50%;
  background: var(--surface);
  box-shadow: var(--shadow-sm);
  transition: transform 150ms ease;
}
.toggle input:checked + .toggle-track {
  background: var(--accent);
}
.toggle input:checked + .toggle-track .toggle-thumb {
  transform: translateX(1rem);
}
.toggle input:focus-visible + .toggle-track {
  outline: 3px solid var(--accent);
  outline-offset: 1px;
}
</style>
