# Opening practice

Opening practice is a Vue 3 chess repertoire trainer. It keeps the board in the center of a three-region workspace: browse repertoire lines on the left, inspect or play the line in the middle, and manage the current session on the right.

## Use the trainer

Choose a saved line from the repertoire tree, then use the mode selector:

- **Replay** steps through a line without changing it. Use the first, previous, next, and last controls, click a move, or use `←`, `→`, `Home`, and `End` when focus is outside a form control.
- **Train** hides future moves and checks your moves against the selected line. Hints reveal the next move through the notification area; they do not add a move to the board.
- **Edit** lets you play moves to extend the current repertoire.

Repertoire changes are saved in the browser under the `chess-repertoire` local-storage key. Use the repertoire panel's JSON import and export actions for backups or for moving a repertoire between browsers. The bundled starter repertoire is [public/repertoire.json](public/repertoire.json).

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
