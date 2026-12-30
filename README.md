# Opening practice

Opening practice is a Vue 3 chess repertoire trainer. It keeps the board in the center of a three-region workspace: browse repertoire lines on the left, inspect or play the line in the middle, and manage the current session on the right.

## Use the trainer

Choose a saved line from the repertoire tree, then use the mode selector:

- **Replay** steps through a line without changing it. Use the first, previous, next, and last controls, click a move, or use `←`, `→`, `Home`, and `End` when focus is outside a form control.
- **Train** checks your moves against a line, and goes on where you left it when you come back from another mode. A wrong move is put back. **Hint** circles the piece to move, then **Solution** shows the move and counts as a mistake. **Cancel opponent move** asks for another reply, and brings back the ones you cancelled in that position only once you have been through them all.
- **Edit** lets you play moves to extend the current repertoire. Outside Train, **Add move** above the tree adds one from the keyboard, after the selected move.
- **Explore** lets you play any move for both sides without saving it. **Add this line to the repertoire** keeps the moves up to the position on the board; **Back to the starting point** drops them.

### Training sessions

**Train a random line** draws from the lines that are left. At the end of each line, choose whether to exclude it from the draw; when none is left, the session is complete and **Start again** puts them all back. This never changes the repertoire. Excluded lines are remembered in the browser, per repertoire and color, until you start again or replace the repertoire.

**Train several repertoires** draws from the repertoires you check, White's and Black's lines alike: the app opens the repertoire of each line and turns the board to its side. Opening a repertoire or changing the color yourself, training one branch, or **Only this repertoire** goes back to a single one.

When no line is left, or when you choose **End session**, the results show the lines played, the share without a mistake, the mistakes, a row per repertoire when there were several, and the five lines with the most mistakes; click one to open it in Replay. The results are not kept after the session.

To work on one branch, click a move in the repertoire while in Train, or use **Train from here** in Replay: training starts from that position and draws only the lines after it, until you choose **Whole repertoire**.

### Several repertoires

The list at the top of the repertoire panel opens a repertoire; training, the tree and the notes are about the open one. It opens on White's side, or on Black's when only Black has lines. **Import** takes one or several files and adds each under its file name. When a name is already there, choose whether to replace that repertoire or keep both. **Export** saves the open repertoire; **Export all** saves every repertoire in one backup file, which **Import** also reads.

Changes are saved in the browser's local storage, each repertoire under its own `repertoire:<id>` key, so export a backup before clearing the browser's data or to move to another computer. A repertoire from before there could be several becomes "My repertoire"; its old `chess-repertoire` key is left as a backup. A new user starts with [public/repertoire.json](public/repertoire.json).

Drag the right edge of the repertoire panel to change its width, or use `←` and `→` when the edge has the focus; double-click it for the default width.

### Engine advice

The **Evaluation bar** switch shows who is better beside the board, in every mode. It names no move, so it is available in Train too. It is off at every start.

Outside Train, the **Stockfish advice** switch shows the best move for the position, how the game could go on, and the score from White's side. The advice is updated as the search goes deeper, with the depth reached. The cog beside it sets the thinking time (0.5 to 60 seconds, or no limit: until the position changes or the engine is switched off) and how many moves are suggested (1 to 3); both are remembered. It is off at every start, is never available in Train, and never plays: the app still answers only with repertoire moves.

The **Most played** switch compares what masters and all Lichess players (blitz, rapid and classical) play in the position, and marks the moves already in your lines. A dash means the database did not list the move. It is also off at every start and never available in Train. While it is on, the position on the board is sent to the [Lichess opening database](https://lichess.org/api#tag/Opening-Explorer), so it needs an internet connection.

Lichess asks for a login to read the players' games. Create a [free token](https://lichess.org/account/oauth/token/create?description=Opening+practice) with no permission checked and paste it in the panel. It is kept in the browser's local storage, is sent only to Lichess, and is never part of an export. Without a token, only the masters are shown.

The engine runs [Stockfish.js](https://github.com/nmrugg/stockfish.js) 19.0.2, the lite single-threaded build, from `public/engine/`. Stockfish is licensed under the GPL-3.0 (`public/engine/COPYING.txt`), which applies if you distribute the app.

### Notes and notation

The pencil beside a move writes a note on it: an opening name or a reminder. It shows under the move in the tree and at the top of the screen; an empty note removes it.

**Notation** switches between English (K Q R B N) and French (R D T F C) piece letters, on screen and when typing a move. Repertoire files always use English, so they can be shared.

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
