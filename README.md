# Opening practice

Opening practice is a Vue 3 chess repertoire trainer. It keeps the board in the center of a three-region workspace: browse repertoire lines on the left, inspect or play the line in the middle, and manage the current session on the right.

## Use the trainer

Choose a saved line from the repertoire tree, then use the mode selector:

- **Replay** steps through a line without changing it. Use the first, previous, next, and last controls, click a move, or use `←`, `→`, `Home`, and `End` when focus is outside a form control.
- **Train** hides future moves and checks your moves against the selected line. Hints reveal the next move through the notification area; they do not add a move to the board.
- **Edit** lets you play moves to extend the current repertoire.

Repertoire changes are saved in the browser under the `chess-repertoire` local-storage key. Use the repertoire panel's JSON import and export actions for backups or for moving a repertoire between browsers. The bundled starter repertoire is [public/repertoire.json](public/repertoire.json).

### Engine advice

In Replay and Edit, the **Stockfish advice** switch shows the best move for the position and its score from White's side. The cog beside it sets the thinking time (0.2 to 3 seconds) and how many moves are suggested (1 to 3); both are remembered. It is off at every start, is never available in Train, and never plays: the app still answers only with repertoire moves.

The **Most played** switch shows the five moves masters played most in the position, and marks those already in your lines. It is also off at every start and never available in Train. While it is on, the position on the board is sent to the [Lichess opening database](https://lichess.org/api#tag/Opening-Explorer), so it needs an internet connection.

The engine runs [Stockfish.js](https://github.com/nmrugg/stockfish.js) 19.0.2, the lite single-threaded build, from `public/engine/`. Stockfish is licensed under the GPL-3.0 (`public/engine/COPYING.txt`), which applies if you distribute the app.

## Project setup

```sh
npm install
npm run dev
```

For browser-host development, use `npm run dev:web`. Build the web app with `npm run build:web`; this runs the build type check first. The Electron-oriented development and packaging commands remain available through `npm run dev` and `npm run electron:build`.

```sh
npm run build:web
```

Run the unit tests with:

```sh
npm run test:unit
```

Look for UI problems with:

```sh
npm run ui:audit
```

It builds the app, opens its main screens in Chrome (desktop and phone, light and dark, and with text at 200%), and measures them against Apple's [Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines): control and text sizes, contrast, names for VoiceOver, keyboard focus, covered or cut-off content, prominent buttons and Reduce Motion. It exits with an error when a minimum is missed. Set `CHROME_PATH` if Chrome is not found.
