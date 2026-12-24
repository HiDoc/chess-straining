<script setup lang="ts">
import { RouterView } from 'vue-router'

// Keep the theme preference deterministic on first paint. A missing preference uses
// the light workspace, while an explicit preference is respected across sessions.
if (typeof window !== 'undefined') {
  let darkMode = false
  try {
    darkMode = window.localStorage.getItem('darkMode') === 'true'
  } catch {
    darkMode = false
  }
  document.documentElement.classList.toggle('dark-mode', darkMode)
}
</script>

<template>
  <RouterView />
</template>

<style>
:root {
  color-scheme: light;
}

:root.dark-mode {
  color-scheme: dark;
}

html,
body,
#app {
  min-height: 100%;
  width: 100%;
}

body {
  overflow-x: hidden;
}

button,
input,
select,
textarea {
  font: inherit;
}

::selection {
  color: var(--selection-text);
  background: var(--selection-bg);
}
</style>
