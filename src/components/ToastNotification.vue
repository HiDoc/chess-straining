<template>
  <Teleport to="body">
    <div class="toast-container" aria-live="polite" aria-atomic="false">
      <TransitionGroup name="toast">
        <div
          v-for="toast in toasts"
          :key="toast.id"
          :class="['toast', `toast-${toast.type}`]"
          :role="toast.type === 'error' ? 'alert' : 'status'"
        >
          <span class="toast-icon" aria-hidden="true">{{
            toast.type === 'success' ? '✓' : toast.type === 'error' ? '!' : 'i'
          }}</span>
          <span class="toast-message">{{ toast.message }}</span>
          <button
            class="toast-close"
            type="button"
            aria-label="Dismiss notification"
            @click="removeToast(toast.id)"
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { ref } from 'vue'

export interface Toast {
  id: number
  message: string
  type: 'success' | 'error' | 'info'
}

const toasts = ref<Toast[]>([])
let toastId = 0

function addToast(message: string, type: Toast['type'], duration = 5000) {
  const toast: Toast = { id: ++toastId, message, type }
  toasts.value = [...toasts.value, toast].slice(-3)
  window.setTimeout(() => removeToast(toast.id), duration)
}

function removeToast(id: number) {
  const index = toasts.value.findIndex((toast) => toast.id === id)
  if (index !== -1) toasts.value.splice(index, 1)
}

defineExpose({ addToast })
</script>

<style scoped>
.toast-container {
  position: fixed;
  right: var(--space-4);
  bottom: var(--space-4);
  z-index: 1000;
  display: grid;
  width: min(calc(100% - 2rem), 24rem);
  gap: var(--space-2);
  pointer-events: none;
}

.toast {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: 0.72rem 0.75rem;
  color: var(--text);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-md);
  pointer-events: none;
}

.toast-success {
  border-color: color-mix(in srgb, var(--success) 42%, var(--border));
}
.toast-error {
  border-color: color-mix(in srgb, var(--danger) 42%, var(--border));
}
.toast-info {
  border-color: color-mix(in srgb, var(--accent) 42%, var(--border));
}

.toast-icon {
  display: grid;
  width: 1.25rem;
  height: 1.25rem;
  place-items: center;
  flex: 0 0 auto;
  color: var(--accent-strong);
  background: var(--accent-soft);
  border-radius: 50%;
  font-size: 0.74rem;
  font-weight: 800;
}

.toast-success .toast-icon {
  color: var(--success);
  background: var(--success-soft);
}
.toast-error .toast-icon {
  color: var(--danger);
  background: var(--danger-soft);
}

.toast-message {
  flex: 1;
  font-size: 0.8rem;
  line-height: 1.35;
}

.toast-close {
  display: grid;
  width: 1.5rem;
  height: 1.5rem;
  place-items: center;
  flex: 0 0 auto;
  color: var(--text-muted);
  background: transparent;
  border-radius: var(--radius-sm);
  cursor: pointer;
  font-size: 1.05rem;
  pointer-events: auto;
}

.toast-close:hover {
  color: var(--text);
  background: var(--surface-muted);
}

.toast-enter-active,
.toast-leave-active {
  transition:
    opacity 180ms ease,
    transform 180ms ease;
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(0.4rem);
}
</style>
