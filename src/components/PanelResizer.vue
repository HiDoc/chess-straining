<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue'

const STORAGE_KEY = 'repertoirePanelWidth'
const KEY_STEP = 16

/** The width in pixels asked for the panel this handle is in; null for the default. */
const width = defineModel<number | null>({ required: true })
const handle = useTemplateRef('handle')
/** The style sheet limits the panel, so its real width can differ from the one asked for. */
const shownWidth = ref<number>()

function measure(): number {
  shownWidth.value = handle.value?.parentElement?.offsetWidth ?? 0
  return shownWidth.value
}

function load(): number | null {
  try {
    const stored = Number(localStorage.getItem(STORAGE_KEY))
    return stored > 0 ? stored : null
  } catch {
    return null // Storage is unavailable.
  }
}

function choose(chosen: number | null): void {
  width.value = chosen
  try {
    if (chosen === null) localStorage.removeItem(STORAGE_KEY)
    else localStorage.setItem(STORAGE_KEY, String(chosen))
  } catch {
    // The width still applies until the app closes.
  }
}

async function resize(target: number): Promise<void> {
  width.value = target
  await nextTick()
  choose(measure())
}

function startDrag(event: PointerEvent): void {
  handle.value?.setPointerCapture(event.pointerId)
}

function drag(event: PointerEvent): void {
  const panel = handle.value?.parentElement
  if (!panel || !handle.value?.hasPointerCapture(event.pointerId)) return
  void resize(event.clientX - panel.getBoundingClientRect().left)
}

width.value = load()
</script>

<template>
  <div
    ref="handle"
    class="panel-resizer"
    role="separator"
    tabindex="0"
    aria-orientation="vertical"
    aria-label="Repertoire panel width"
    :aria-valuenow="shownWidth"
    title="Drag to resize, double-click to reset"
    @focus="measure"
    @pointerdown="startDrag"
    @pointermove="drag"
    @dblclick="choose(null)"
    @keydown.left.prevent.stop="resize(measure() - KEY_STEP)"
    @keydown.right.prevent.stop="resize(measure() + KEY_STEP)"
  ></div>
</template>

<style scoped>
.panel-resizer {
  position: absolute;
  z-index: 1;
  top: 0;
  right: -0.3rem;
  bottom: 0;
  width: 0.6rem;
  cursor: col-resize;
  touch-action: none;
  user-select: none;
}
.panel-resizer::after {
  position: absolute;
  inset: 0 0.2rem;
  background: transparent;
  content: '';
  transition: background-color 150ms ease;
}
.panel-resizer:hover::after,
.panel-resizer:active::after,
.panel-resizer:focus-visible::after {
  background: var(--accent);
}
.panel-resizer:focus-visible {
  outline: 0;
}
/* The panel is below the board there. */
@media (max-width: 760px) {
  .panel-resizer {
    display: none;
  }
}
</style>
