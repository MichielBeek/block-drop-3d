// Game rules, scoring, levels, mouse and keyboard.
//
// Block Drop 3D: the rules, the controls and the screens.
// Drawing is in view.js, effects in effects.js and sound in audio.js.
// Game coordinates: x = left/right, y = near/far, z = height (up).

const FAST_FROM = 4;        // layers per second when you start holding Space
const FAST_TOP = 57;        // fastest speed, in layers per second
const FAST_DOUBLING = 0.15; // the speed doubles every this many seconds
const LOCK_SECONDS = 0.3;   // time to still move a block after it touches down
const MAX_LOCK_RESETS = 10; // moves that restart that time, so you can't stall forever
const LINE_POINTS = [0, 100, 300, 600]; // 0, 1, 2, 3-or-more lines at once
const COMBO_SECONDS = 3;  // clear again within this time to keep a combo going
const MAX_COMBO = 8;        // highest score multiplier
const LEVEL_LINES = 10;     // one level up every 10 lines cleared
const LEVEL_SPEEDUP = 0.87; // each level the blocks need this much of the time per step
const FASTEST_STEP = 0.07;  // never faster than this many seconds per step

const PIECES = [
  { name: 'Dot',    cells: [[0, 0, 0]] },
  { name: 'Domino', cells: [[0, 0, 0], [1, 0, 0]] },
  { name: 'Stick',  cells: [[0, 0, 0], [1, 0, 0], [2, 0, 0]] },
  { name: 'Corner', cells: [[0, 0, 0], [1, 0, 0], [0, 1, 0]] },
  { name: 'Square', cells: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0]] },
  { name: 'Tee',    cells: [[0, 0, 0], [1, 0, 0], [2, 0, 0], [1, 1, 0]] },
  { name: 'Tripod', cells: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]] },
];

// ---------- Game state ----------

let size = 5;           // width and depth of the pit
let layers = [];        // layers[z][y][x] = piece number, or null when empty
let grain = [];         // grain[z][y][x] = that cube's look (0 to 1), so the crates differ
let piece = null;       // the falling block: { type, cells, x, y, z }
let nextType = null;    // the block that comes after it
let target = null;      // square the mouse is pointing at: { x, y }
let score = 0;
let cleared = 0;
let combo = 0;          // clears in a row; the points are multiplied by this
let comboTimer = 0;     // seconds left to keep the combo going
let running = false;    // false on the start and game over screens
let paused = false;     // true while the settings menu is open
let fallTimer = 0;
let fastFall = false;
let fastHeld = 0;       // how long Space has been held, in seconds
let fallProgress = 0;   // while falling fast: how far on the way to the next layer (0 to 1)
let difficulty = 3;     // 1 (slow) to 10 (fast), set with the slider: the general speed
let playTime = 0;       // seconds played this game (not counting pauses)
let level = 1;          // goes up every LEVEL_LINES lines

// ---------- Rules ----------

// Seconds per step down. Difficulty 3 starts at about one step per second.
// Every level makes the blocks fall a bit faster.
function fallSeconds() {
  const start = 1.6 * Math.pow(0.8, difficulty - 1);
  return Math.max(FASTEST_STEP, start * Math.pow(LEVEL_SPEEDUP, level - 1));
}

function emptyLayer() {
  return Array.from({ length: size }, () => Array(size).fill(null));
}

function newGame() {
  layers = Array.from({ length: HEIGHT }, emptyLayer);
  grain = Array.from({ length: HEIGHT }, emptyLayer);
  score = 0;
  cleared = 0;
  playTime = 0;
  level = 1;
  fallTimer = 0;
  piece = null;
  nextType = null;
  endCombo();
  FX.reset();
  drawStack();
  spawnPiece();
  updateScore();
}

function extent(cells, axis) {
  return Math.max(...cells.map(c => c[axis])) + 1;
}

function fits(cells, x, y, z) {
  return cells.every(([cx, cy, cz]) => {
    const px = x + cx, py = y + cy, pz = z + cz;
    if (px < 0 || px >= size || py < 0 || py >= size || pz < 0) return false;
    return pz >= HEIGHT || layers[pz][py][px] === null;
  });
}

const randomType = () => Math.floor(Math.random() * PIECES.length);

function spawnPiece() {
  const type = nextType ?? randomType();
  nextType = randomType();
  Preview.show(nextType);
  const cells = PIECES[type].cells.map(c => [...c]);
  const x = Math.floor((size - extent(cells, 0)) / 2);
  const y = Math.floor((size - extent(cells, 1)) / 2);
  const z = HEIGHT - extent(cells, 2);
  if (!fits(cells, x, y, z)) {
    endGame();
    return;
  }
  // lockTimer: how long it has been resting. lowest: deepest layer reached so far.
  fallProgress = 0;
  piece = { type, cells, looks: cells.map(() => Math.random()), x, y, z, lockTimer: 0, resets: 0, lowest: z, touching: false, fastSteps: 0 };
  followTarget();
  drawPiece();
}

function tryMove(dx, dy, dz) {
  if (!piece || !fits(piece.cells, piece.x + dx, piece.y + dy, piece.z + dz)) return false;
  piece.x += dx;
  piece.y += dy;
  piece.z += dz;
  return true;
}

// Slide toward the pointed square one step at a time, so walls and blocks stop it.
// Returns true if the block moved.
function followTarget() {
  if (!piece || !target) return false;
  const clamp = (v, max) => Math.max(0, Math.min(v, max));
  const w = extent(piece.cells, 0), d = extent(piece.cells, 1);
  const goalX = clamp(target.x - Math.floor((w - 1) / 2), size - w);
  const goalY = clamp(target.y - Math.floor((d - 1) / 2), size - d);
  let moved = true, any = false;
  while (moved) {
    moved = false;
    if (piece.x !== goalX && tryMove(Math.sign(goalX - piece.x), 0, 0)) moved = true;
    if (piece.y !== goalY && tryMove(0, Math.sign(goalY - piece.y), 0)) moved = true;
    any = any || moved;
  }
  return any;
}

// ---------- Turning ----------

// axis: 'z' spins flat, 'x' tips forward/back, 'y' tips left/right. dir is 1 or -1.
// Returns the turned shape, shifted so its smallest coordinates are 0 again.
function turned(cells, axis, dir) {
  const result = cells.map(([x, y, z]) => {
    if (axis === 'z') return [-dir * y, dir * x, z];
    if (axis === 'x') return [x, -dir * z, dir * y];
    return [dir * z, y, -dir * x];
  });
  const min = [0, 1, 2].map(i => Math.min(...result.map(c => c[i])));
  return result.map(c => c.map((v, i) => v - min[i] + 0));
}

// A text that is equal for two shapes that look the same.
const shapeKey = cells => cells.map(c => c.join(',')).sort().join(' ');

const TURNS = [['z', 1], ['x', 1], ['y', 1], ['z', -1], ['x', -1], ['y', -1]];

// Every different position a shape can have, in an order where each is
// (almost always) one quarter turn after the one before.
function allPositions(start) {
  const list = [start];
  const seen = new Set([shapeKey(start)]);
  for (let i = 0; i < list.length; i++) {
    // Prefer turning the latest position; otherwise branch off an earlier one.
    let next = null;
    for (let from = list.length - 1; from >= 0 && !next; from--) {
      next = TURNS.map(([axis, dir]) => turned(list[from], axis, dir))
        .find(cells => !seen.has(shapeKey(cells))) || null;
    }
    if (!next) break;
    seen.add(shapeKey(next));
    list.push(next);
  }
  return list;
}

const POSITIONS = PIECES.map(p => allPositions(p.cells));

// Gives the falling block a new shape, if there is room. axis/dir drive the animation.
function changeShape(cells, axis, dir) {
  // Keep the shape centered on the spot where it was.
  const base = [0, 1, 2].map(i =>
    Math.trunc((extent(piece.cells, i) - extent(cells, i)) / 2));
  const x = piece.x + base[0], y = piece.y + base[1], z = piece.z + base[2];

  // If it would hit something, try nudging it over (a "wall kick").
  const kicks = [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0],
                 [2, 0, 0], [-2, 0, 0], [0, 2, 0], [0, -2, 0], [0, 0, 1], [0, 0, 2]];
  for (const [kx, ky, kz] of kicks) {
    if (fits(cells, x + kx, y + ky, z + kz)) {
      Object.assign(piece, { cells, x: x + kx, y: y + ky, z: z + kz });
      followTarget();
      nudged();
      if (axis) spinPiece(axis, dir);
      drawPiece();
      Sound.rotate();
      return true;
    }
  }
  return false;
}

function rotate(axis, dir) {
  if (!canAct()) return;
  if (!changeShape(turned(piece.cells, axis, dir), axis, dir)) Sound.blocked();
}

// Right-click: go to the next position, so every direction can be reached.
// Left-click (way = -1) goes back to the previous one.
function nextPosition(way = 1) {
  if (!canAct()) return;
  const list = POSITIONS[piece.type];
  const now = list.findIndex(cells => shapeKey(cells) === shapeKey(piece.cells));
  for (let step = 1; step < list.length; step++) {
    const cells = list[((now + step * way) % list.length + list.length) % list.length];
    const key = shapeKey(cells);
    const turn = TURNS.find(([a, d]) => shapeKey(turned(piece.cells, a, d)) === key) || [];
    if (changeShape(cells, ...turn)) return;
  }
  Sound.blocked();
}

// A flick tips around one level axis. If that would not change how the block
// looks (a bar rolling along its own length), tip around the other one.
function tip(axis, dir) {
  if (!canAct()) return;
  const same = shapeKey(turned(piece.cells, axis, dir)) === shapeKey(piece.cells);
  rotate(same ? (axis === 'x' ? 'y' : 'x') : axis, dir);
}

// ---------- Falling and landing ----------

const resting = () => !fits(piece.cells, piece.x, piece.y, piece.z - 1);

const cubesOf = p => p.cells.map(([x, y, z], i) => ({ x: p.x + x, y: p.y + y, z: p.z + z, type: p.type, look: p.looks[i] }));

// The player moved or turned a resting block: give them time again.
function nudged() {
  if (piece.lockTimer > 0 && piece.resets < MAX_LOCK_RESETS) {
    piece.lockTimer = 0;
    piece.resets++;
  }
}

// The longer Space is held, the faster the block falls.
function fastSpeed() {
  const speedNow = FAST_FROM * Math.pow(2, fastHeld / FAST_DOUBLING);
  return Math.max(1 / fallSeconds(), Math.min(FAST_TOP, speedNow));
}

// One layer down.
function stepDown() {
  tryMove(0, 0, -1);
  if (piece.z < piece.lowest) Object.assign(piece, { lowest: piece.z, lockTimer: 0, resets: 0 });
  followTarget();
}

function endCombo() {
  combo = 0;
  comboTimer = 0;
  showCombo();
}

// Moves the falling block along by dt seconds.
function updateGame(dt) {
  if (!canAct()) return; // the combo clock also stops while paused
  playTime += dt;
  showClock();
  if (comboTimer > 0) {
    comboTimer -= dt;
    if (comboTimer <= 0) endCombo();
    else showCombo();
  }
  if (resting()) {
    if (!piece.touching) { // the moment it touches down
      piece.touching = true;
      FX.land(cubesOf(piece), piece.fastSteps);
      Sound.land(piece.fastSteps > 2);
      wobblePiece(piece.fastSteps > 2 ? 8 : 5);
      piece.fastSteps = 0;
    }
    fallTimer = 0;
    piece.lockTimer += dt;
    if (piece.lockTimer >= LOCK_SECONDS) lockPiece();
    return;
  }
  piece.touching = false;

  if (fastFall) { // glide smoothly, getting faster
    fastHeld += dt;
    fallTimer = 0;
    const speedNow = fastSpeed();
    fallProgress += speedNow * dt;
    let moved = false;
    while (fallProgress >= 1 && !resting()) {
      fallProgress -= 1;
      stepDown();
      piece.fastSteps++;
      moved = true;
    }
    if (resting()) fallProgress = 0;
    if (moved) {
      drawPiece();
      if (speedNow > 18) FX.streak(cubesOf(piece), speedNow / FAST_TOP);
    }
    return;
  }

  if (fallProgress > 0) { // Space was just released between two layers
    easeUp(fallProgress);
    fallProgress = 0;
  }
  fallTimer += dt;
  if (fallTimer < fallSeconds()) return;
  fallTimer = 0;
  stepDown();
  drawPiece();
}

// The block becomes part of the stack.
function lockPiece() {
  let overflow = false;
  const landed = [];
  for (const cube of cubesOf(piece)) {
    if (cube.z >= HEIGHT) {
      overflow = true;
    } else {
      layers[cube.z][cube.y][cube.x] = cube.type;
      grain[cube.z][cube.y][cube.x] = cube.look;
      landed.push(cube);
    }
  }
  piece = null;
  fallTimer = 0;
  fastFall = false; // the next block only speeds up when you press Space again
  Sound.lock();
  if (overflow) {
    drawStack();
    endGame();
    return;
  }
  const result = clearFullLines();
  if (result) {
    drawStack({ fall: result.fall });
    FX.clear(result);
    if (navigator.vibrate) navigator.vibrate(result.lines > 1 ? [30, 40, 60] : 35); // a buzz on phones
    Sound.clear(result.lines, result.combo);
  } else {
    drawStack({ landed });
  }
  spawnPiece();
}

// Every full line along x or along y.
function findFullLines() {
  const lines = [];
  const across = Array.from({ length: size }, (_, i) => i);
  const check = line => {
    if (line.every(([x, y, z]) => layers[z][y][x] !== null)) lines.push(line);
  };
  for (let z = 0; z < HEIGHT; z++) {
    for (let i = 0; i < size; i++) {
      check(across.map(x => [x, i, z])); // line along x
      check(across.map(y => [i, y, z])); // line along y
    }
  }
  return lines;
}

// Removes full lines; the blocks above each removed cube drop down.
// Dropping can complete new lines, so keep going until there are none.
// Returns null if nothing was cleared, otherwise what happened (for the effects).
function clearFullLines() {
  let lines = findFullLines();
  if (lines.length === 0) return null;

  // fall[z][y][x] = how far the cube now at that spot has dropped.
  const fall = Array.from({ length: HEIGHT }, () =>
    Array.from({ length: size }, () => Array(size).fill(0)));
  const removed = [], beams = [];
  let total = 0;

  while (lines.length > 0) {
    total += lines.length;
    // Collect everything before removing, so two crossing lines both count.
    const gone = new Set();
    for (const line of lines) {
      beams.push([line[0], line[line.length - 1]]);
      for (const [x, y, z] of line) {
        if (!gone.has(`${x},${y},${z}`)) removed.push({ x, y, z, type: layers[z][y][x] });
        gone.add(`${x},${y},${z}`);
      }
    }
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const column = [];
        for (let z = 0; z < HEIGHT; z++) {
          if (!gone.has(`${x},${y},${z}`)) {
            column.push({ type: layers[z][y][x], look: grain[z][y][x], fall: fall[z][y][x] + z - column.length });
          }
        }
        for (let z = 0; z < HEIGHT; z++) {
          layers[z][y][x] = column[z] ? column[z].type : null;
          grain[z][y][x] = column[z] ? column[z].look : null;
          fall[z][y][x] = column[z] ? column[z].fall : 0;
        }
      }
    }
    lines = findFullLines();
  }

  combo = comboTimer > 0 ? Math.min(combo + 1, MAX_COMBO) : 1;
  comboTimer = COMBO_SECONDS;
  const points = LINE_POINTS[Math.min(total, LINE_POINTS.length - 1)] * combo * level;
  cleared += total;
  score += points;
  const levelNow = 1 + Math.floor(cleared / LEVEL_LINES);
  if (levelNow > level) {
    level = levelNow;
    setTimeout(() => { FX.levelUp(level); Sound.levelUp(); }, 600); // after the line-clear show
  }
  updateScore();
  showCombo();
  return { lines: total, points, combo, removed, beams, fall };
}

function canAct() {
  return running && !paused && piece !== null;
}

// Move the block as seen on screen: side = steps right, away = steps away from you.
function moveOnScreen(side, away) {
  const { forward, right } = viewDirections();
  if (tryMove(side * right[0] + away * forward[0], side * right[1] + away * forward[1], 0)) {
    nudged();
    Sound.move();
    drawPiece();
  }
}

// Tip the block toward you (1) or away (-1), as seen on screen.
function tipForward(dir) {
  const [x, y] = viewDirections().right;
  if (x) tip('x', dir * x); else tip('y', dir * y);
}

// Tip the block to the right (1) or left (-1), as seen on screen.
function tipSideways(dir) {
  const [x, y] = viewDirections().forward;
  if (x) tip('x', dir * x); else tip('y', dir * y);
}

// ---------- Actions ----------

// Everything a player can do, in one place. The mouse and keyboard below call these,
// and touch controls for phones can call the very same ones later.
const Actions = {
  moveTo(square) { // point at a square of the floor: { x, y }
    if (!canAct()) return;
    target = square;
    if (followTarget()) {
      nudged();
      Sound.move();
      drawPiece();
    }
  },
  step(right, away) { // one square, as seen from the camera
    if (!canAct()) return;
    target = null;
    moveOnScreen(right, away);
  },
  nextPosition: () => nextPosition(1),
  previousPosition: () => nextPosition(-1),
  tipSideways: dir => tipSideways(dir),
  tipForward: dir => tipForward(dir),
  spinFlat: dir => rotate('z', dir),
  fallFast(on) {
    if (on && !fastFall && canAct()) {
      fastFall = true;
      fastHeld = 0;
      fallProgress = 0;
      Sound.rush();
    }
    if (!on) fastFall = false;
  },
  turnCamera: (dx, dy) => turnCamera(dx, dy),
};

// ---------- Mouse ----------

// Hold the middle button (the wheel) and drag to turn the camera.
// Right button rotates the block: a click steps to the next position,
// a flick tips it in that direction. A left click steps back to the previous position.
const FLICK_PIXELS = 18;
const canvas = renderer.domElement;
let drag = null; // the mouse button being held: { button, startX, startY, x, y }

canvas.addEventListener('mousedown', event => {
  event.preventDefault();
  if (drag || event.button > 2) return;
  drag = { button: event.button, startX: event.clientX, startY: event.clientY,
           x: event.clientX, y: event.clientY };
});

window.addEventListener('mousemove', event => {
  if (drag) {
    if (drag.button === 1) {
      Actions.turnCamera(event.clientX - drag.x, event.clientY - drag.y);
    }
    drag.x = event.clientX;
    drag.y = event.clientY;
    return;
  }
  if (event.target !== canvas || !canAct()) return;
  Actions.moveTo(pointedSquare(event));
});

window.addEventListener('mouseup', event => {
  if (!drag || event.button !== drag.button) return;
  if (drag.button === 2) {
    const dx = event.clientX - drag.startX, dy = event.clientY - drag.startY;
    if (Math.hypot(dx, dy) < FLICK_PIXELS) Actions.nextPosition();
    else if (Math.abs(dx) > Math.abs(dy)) Actions.tipSideways(Math.sign(dx));
    else Actions.tipForward(Math.sign(dy));
  }
  if (drag.button === 0) {
    const dx = event.clientX - drag.startX, dy = event.clientY - drag.startY;
    if (Math.hypot(dx, dy) < FLICK_PIXELS) Actions.previousPosition();
  }
  drag = null;
});

canvas.addEventListener('contextmenu', event => event.preventDefault());

// Touchpads send many tiny scroll events, so add them up into whole notches.
let wheelSum = 0;
canvas.addEventListener('wheel', event => {
  event.preventDefault();
  wheelSum += event.deltaMode === 1 ? event.deltaY * 33 : event.deltaY;
  if (Math.abs(wheelSum) >= 50) {
    Actions.spinFlat(Math.sign(wheelSum));
    wheelSum = 0;
  }
}, { passive: false });

// ---------- Keyboard ----------

// Which way each arrow moves, as [steps to the right, steps away from you].
const ARROWS = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  ArrowUp: [0, 1], ArrowDown: [0, -1],
};

window.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !settingsOverlay.classList.contains('hidden')) {
    closeSettings();
    return;
  }
  if (event.key === 'm' || event.key === 'M') toggleSound();
  if (!canAct()) return;
  if (event.key === 'Shift' || event.code === 'Space') {
    event.preventDefault();
    if (!event.repeat) Actions.fallFast(true);
  }
  if (ARROWS[event.key]) {
    event.preventDefault();
    Actions.step(...ARROWS[event.key]); // the keyboard takes over until the mouse moves again
  }
});

window.addEventListener('keyup', event => {
  if (event.key === 'Shift' || event.code === 'Space') Actions.fallFast(false);
});

window.addEventListener('blur', () => { fastFall = false; drag = null; });

// ---------- Screens ----------

const startOverlay = document.getElementById('start');
const gameOverOverlay = document.getElementById('gameover');
const settingsOverlay = document.getElementById('settings');
const themeSelect = document.getElementById('theme-select');
const sizeSelect = document.getElementById('size-select');
const speedSlider = document.getElementById('difficulty');
const soundButton = document.getElementById('sound-button');
const comboBox = document.getElementById('combo');
const comboText = document.getElementById('combo-text');
const comboBar = document.getElementById('combo-bar');

// The badge under the score: what the next clear is worth, and the time left for it.
function showCombo() {
  comboBox.classList.toggle('hidden', comboTimer <= 0);
  if (comboTimer <= 0) return;
  const next = Math.min(combo + 1, MAX_COMBO);
  comboText.textContent = combo > 1 ? `COMBO ×${combo}  ·  NEXT ×${next}` : `QUICK! NEXT ×${next}`;
  comboBar.style.width = `${comboTimer / COMBO_SECONDS * 100}%`;
}

// Writes a number in the top bar and gives it a little bounce when it changes.
function showStat(id, value) {
  const element = document.getElementById(id);
  if (element.textContent === String(value)) return;
  element.textContent = value;
  element.classList.remove('bump');
  void element.offsetWidth; // restarts the animation
  element.classList.add('bump');
}

function updateScore() {
  Scoreboard.set(score);
  showStat('lines', cleared);
  showClock();
}

// Level, play time and how far it is to the next level.
const levelBar = document.getElementById('level-bar');
function showClock() {
  showStat('level', level);
  const seconds = Math.floor(playTime);
  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const time = document.getElementById('time');
  if (time.textContent !== clock) time.textContent = clock;
  levelBar.style.width = `${(cleared % LEVEL_LINES) / LEVEL_LINES * 100}%`;
}

function startGame() {
  startOverlay.classList.add('hidden');
  gameOverOverlay.classList.add('hidden');
  document.activeElement.blur(); // so Space doesn't press the button again
  Sound.start();
  target = null;
  running = true;
  newGame();
}

function endGame() {
  running = false;
  piece = null;
  fastFall = false;
  drawPiece(); // removes the falling block from the screen
  endCombo();
  Sound.gameOver();
  Preview.show(null);
  document.getElementById('final-score').textContent = score;
  UI.gameOver(score);
  gameOverOverlay.classList.remove('hidden');
}

function openSettings() {
  paused = true;
  fastFall = false;
  settingsOverlay.classList.remove('hidden');
}

function closeSettings() {
  paused = false;
  settingsOverlay.classList.add('hidden');
  document.activeElement.blur();
}

function toggleSound() {
  const muted = Sound.toggle();
  soundButton.classList.toggle('muted', muted);
}

function chooseTheme(key) {
  applyTheme(key);
  Sound.setTheme(key);
}

function changeSize(newSize) {
  size = newSize;
  target = null;
  layers = Array.from({ length: HEIGHT }, emptyLayer);
  grain = Array.from({ length: HEIGHT }, emptyLayer);
  piece = null;
  FX.reset();
  placeCamera();
  chooseTheme(themeSelect.value);
  score = 0;
  cleared = 0;
  playTime = 0;
  level = 1;
  endCombo();
  updateScore();
  if (running || !gameOverOverlay.classList.contains('hidden')) {
    gameOverOverlay.classList.add('hidden');
    running = true;
    newGame();
  }
}

// Buttons give up focus after a click, so Space and the arrows keep working.
function onClick(id, action) {
  document.getElementById(id).addEventListener('click', event => {
    event.currentTarget.blur();
    action();
  });
}

Object.entries(THEMES).forEach(([key, t]) => themeSelect.add(new Option(t.name, key)));
themeSelect.addEventListener('change', () => chooseTheme(themeSelect.value));
sizeSelect.addEventListener('change', () => changeSize(Number(sizeSelect.value)));
onClick('play-button', startGame);
onClick('again-button', startGame);
onClick('settings-button', openSettings);
onClick('close-button', closeSettings);
onClick('view-button', resetView);
onClick('sound-button', toggleSound);
window.addEventListener('resize', placeCamera);

speedSlider.addEventListener('input', () => {
  difficulty = Number(speedSlider.value);
  document.getElementById('difficulty-value').textContent = difficulty;
});
// Let go of the slider afterwards, so the arrow keys move blocks again.
speedSlider.addEventListener('change', () => speedSlider.blur());
speedSlider.addEventListener('pointerup', () => speedSlider.blur());

// ---------- Main loop ----------

let lastTime = performance.now();
let nextDraw = 0;

function frame(time) {
  // On fast screens (120 Hz and up), skip frames to stay near the Graphics setting's limit.
  if (QUALITY.fps) {
    const gap = 1000 / QUALITY.fps;
    if (time < nextDraw - 2) { requestAnimationFrame(frame); return; }
    nextDraw = Math.max(nextDraw + gap, time);
  }
  // Cap the step so a hidden tab doesn't make the block jump when you return.
  const elapsed = Math.max(0, Math.min((time - lastTime) / 1000, 0.1));
  lastTime = time;
  updateGame(elapsed);
  updateView(elapsed);
  keepSmooth(elapsed);
  FX.update(elapsed);
  renderFrame();
  requestAnimationFrame(frame);
}

changeSize(size);
requestAnimationFrame(frame);
