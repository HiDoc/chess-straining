import { ref } from 'vue'

const STORAGE_KEY = 'lichessToken'

function load(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? ''
  } catch {
    return '' // Storage is unavailable.
  }
}

/** Lets the app ask Lichess for the players' games. Empty until the user gives one. */
export const lichessToken = ref(load())

export function setLichessToken(token: string): void {
  lichessToken.value = token
  try {
    if (token) localStorage.setItem(STORAGE_KEY, token)
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    // The token still works until the app closes.
  }
}
