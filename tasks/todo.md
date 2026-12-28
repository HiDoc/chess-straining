# Plan: a small engine for slow computers

Status: **built**

An adviser, not an opponent: the app still answers only with repertoire moves.

- [x] 1. Add Stockfish 19 lite, single-threaded, to `public/engine/` (two files, 1.9 MB) with its GPL-3.0 licence text.
      Not as an npm dependency: that package is 205 MB.
- [x] 2. `useEngine`: runs it in a Web Worker, started on first use, 500 ms per position. A new position
      stops the previous search, and late answers are dropped.
- [x] 3. Controls panel, Replay and Edit: an "Engine" switch, off by default, showing the score and the best move.
      Never in Train, where it would give the answer away.
- [x] 4. Tests with a fake worker: score from White's side, mate, stale answers, switch off, engine that fails to load.
- [x] 5. Check in the real app, also on slow cores. The desktop build is in the backlog.

Measured in Node on this Mac: on background efficiency cores (about 175,000 positions/s) it starts in 0.5 s and reaches
depth 14 in 500 ms; at full speed depth 17. About 130 MB of memory, Node included.

## Review

- Checked in Chrome with the built app: nothing loads before the switch is on; first advice after 0.6 s, or 1.0 s with
  Chrome held to background cores; quick stepping ends on the right position; hidden in Train and back in Edit.
- A missing engine file gave "Thinking…" for ever: it now reports a failure after 30 s.
- Not checked: the desktop app, Safari, Firefox, a phone, a really old computer.

# Backlog

- [ ] `npm run ui:audit` warnings (no errors left): phone controls under 44 points, opening names cut off in the tree.
- [ ] Desktop app: check export, first start and the engine in a real window (Electron's download is blocked by npm here).
- [ ] `HomeView.vue` and `RepertoirePanel.vue` are over 500 lines: split them.
- [ ] Unused code: `counter.ts`, `components/icons/`, both popups, transposition search.
