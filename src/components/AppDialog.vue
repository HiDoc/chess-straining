<script setup lang="ts">
import { onMounted, ref } from 'vue'

/** A question with two answers, and a text field when `label` is given. */
defineProps<{
  title: string
  help?: string
  label?: string
  placeholder?: string
  error?: string
  confirmLabel: string
  cancelLabel?: string
  isDanger?: boolean
  isBusy?: boolean
}>()
const text = defineModel<string>({ default: '' })
const emit = defineEmits<{ confirm: []; cancel: [] }>()
const input = ref<HTMLInputElement | null>(null)
onMounted(() => input.value?.focus())
</script>

<template>
  <div class="dialog-backdrop" @click.self="emit('cancel')">
    <section
      class="dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dialog-title"
      @keydown.esc="emit('cancel')"
    >
      <h3 id="dialog-title">{{ title }}</h3>
      <p v-if="help" class="dialog-help">{{ help }}</p>
      <label v-if="label" class="dialog-field"
        >{{ label
        }}<input
          ref="input"
          v-model="text"
          type="text"
          :placeholder="placeholder"
          autocomplete="off"
          @keydown.enter.prevent="emit('confirm')"
      /></label>
      <slot />
      <p v-if="error" class="form-error" role="alert">{{ error }}</p>
      <div class="dialog-actions">
        <button
          type="button"
          :class="isDanger ? 'danger' : 'primary'"
          :disabled="isBusy"
          @click="emit('confirm')"
        >
          {{ confirmLabel }}</button
        ><button type="button" :disabled="isBusy" @click="emit('cancel')">
          {{ cancelLabel ?? 'Cancel' }}
        </button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.dialog-backdrop {
  position: fixed;
  z-index: 10;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 1rem;
  background: rgb(15 23 42 / 42%);
}
.dialog {
  width: min(100%, 25rem);
  padding: 1.2rem;
  border: 1px solid var(--border, #d8e0ea);
  border-radius: 0.7rem;
  background: var(--surface, #fff);
  box-shadow: 0 16px 40px rgb(15 23 42 / 20%);
}
.dialog h3 {
  margin-bottom: 0.45rem;
  font-size: 1rem;
  font-weight: 750;
}
.dialog-help {
  margin-bottom: 0.9rem;
  color: var(--text-muted, #536276);
  font-size: 0.82rem;
}
.dialog-field {
  display: grid;
  gap: 0.35rem;
  margin: 1rem 0;
  color: var(--text-muted);
  font-size: 0.75rem;
  font-weight: 700;
}
.dialog-field input {
  width: 100%;
  min-height: 2.45rem;
  padding: 0.5rem 0.65rem;
  border: 1px solid var(--border);
  border-radius: 0.4rem;
  background: var(--surface);
  color: var(--text);
  font: inherit;
}
.form-error {
  margin-top: 0.7rem;
  padding: 0.5rem;
  border-radius: 0.35rem;
  background: var(--danger-soft);
  color: var(--danger);
  font-size: 0.78rem;
}
.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.6rem;
  margin-top: 1rem;
}
button {
  min-height: 2.45rem;
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--border);
  border-radius: 0.45rem;
  background: var(--surface);
  color: var(--text);
  cursor: pointer;
  font: inherit;
  font-size: 0.78rem;
  font-weight: 700;
}
button:disabled {
  cursor: wait;
}
.primary {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--on-accent);
}
.danger {
  border-color: var(--danger);
  background: var(--danger);
  color: var(--on-accent);
}
</style>
