# Block Drop 3D

A 3D falling-block puzzle game that runs in your browser, on a computer or a phone.

**[Play the game](https://michielbeek.github.io/block-drop-3d/)**

Fill a straight line, left to right or front to back, to clear it. Every 10 lines
the level goes up: faster blocks, more points. There are four worlds to play in:
Cartoon, Neon, Forest and Nightmare.

## What every file does

### The page
| File | What it does |
|---|---|
| [`index.html`](index.html) | The page itself: score panels, menus and buttons |
| [`style.css`](style.css) | Colors, fonts and layout of the menus and buttons |

### The game
| File | What it does |
|---|---|
| [`game.js`](game.js) | Game rules, scoring, levels, mouse and keyboard |
| [`touch.js`](touch.js) | Touch controls for phones and tablets |
| [`view.js`](view.js) | Draws the 3D picture: camera, grid and blocks |
| [`blocks.js`](blocks.js) | Look of the blocks and the floor in each theme |
| [`jelly.js`](jelly.js) | Makes the blocks squish and wobble |
| [`effects.js`](effects.js) | Particles, light beams and screen shake |
| [`audio.js`](audio.js) | Music and sound effects |
| [`scoreboard.js`](scoreboard.js) | Animated score counter at the top |
| [`preview.js`](preview.js) | The "Next block" card |
| [`ui.js`](ui.js) | Settings menu and game-over screen |
| [`themes.js`](themes.js) | Colors and light per theme, graphics settings |

### The worlds
| File | What it does |
|---|---|
| [`scenery.js`](scenery.js) | Builds the world of the chosen theme |
| [`worldkit.js`](worldkit.js) | Shared tools for building the four worlds |
| [`cartoon.js`](cartoon.js) | Cartoon world: floating island with a windmill |
| [`neon.js`](neon.js) | Neon world: glowing city at night |
| [`forest.js`](forest.js) | Forest world: clearing at golden hour |
| [`nightmare.js`](nightmare.js) | Nightmare world: stormy graveyard |

### Folders
| File | What it does |
|---|---|
| [`thumbs`](thumbs) | Theme pictures for the settings menu |
| [`.claude`](.claude) | Settings for Claude Code, to test the game |

Built with [Three.js](https://threejs.org), a toolkit for 3D in the browser.
