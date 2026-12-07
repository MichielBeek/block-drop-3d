// Block Drop 3D
// Game coordinates: x = left/right, y = near/far, z = height (up).
// Three.js uses "y is up", so toWorld() below translates between the two.

const HEIGHT = 12;          // layers in the pit
const FALL_SECONDS = 1;     // time per step down
const FAST_SECONDS = 0.07;  // time per step while Shift is held
const LINE_POINTS = [0, 100, 300, 600]; // 0, 1, 2, 3-or-more lines at once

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
let piece = null;       // the falling block: { type, cells, x, y, z }
let target = null;      // square the mouse is pointing at: { x, y }
let score = 0;
let cleared = 0;
let running = false;    // false on the start and game over screens
let paused = false;     // true while the settings menu is open
let fallTimer = 0;
let fastFall = false;

// ---------- Rules ----------

function emptyLayer() {
  return Array.from({ length: size }, () => Array(size).fill(null));
}

function newGame() {
  layers = Array.from({ length: HEIGHT }, emptyLayer);
  score = 0;
  cleared = 0;
  fallTimer = 0;
  piece = null;
  spawnPiece();
  drawStack();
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

function spawnPiece() {
  const type = Math.floor(Math.random() * PIECES.length);
  const cells = PIECES[type].cells.map(c => [...c]);
  const x = Math.floor((size - extent(cells, 0)) / 2);
  const y = Math.floor((size - extent(cells, 1)) / 2);
  const z = HEIGHT - extent(cells, 2);
  if (!fits(cells, x, y, z)) {
    endGame();
    return;
  }
  piece = { type, cells, x, y, z };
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
function followTarget() {
  if (!piece || !target) return;
  const clamp = (v, max) => Math.max(0, Math.min(v, max));
  const w = extent(piece.cells, 0), d = extent(piece.cells, 1);
  const goalX = clamp(target.x - Math.floor((w - 1) / 2), size - w);
  const goalY = clamp(target.y - Math.floor((d - 1) / 2), size - d);
  let moved = true;
  while (moved) {
    moved = false;
    if (piece.x !== goalX && tryMove(Math.sign(goalX - piece.x), 0, 0)) moved = true;
    if (piece.y !== goalY && tryMove(0, Math.sign(goalY - piece.y), 0)) moved = true;
  }
}

// axis: 'z' spins flat, 'x' tips forward/back, 'y' tips left/right. dir is 1 or -1.
function rotate(axis, dir) {
  if (!canAct()) return;
  let cells = piece.cells.map(([x, y, z]) => {
    if (axis === 'z') return [-dir * y, dir * x, z];
    if (axis === 'x') return [x, -dir * z, dir * y];
    return [dir * z, y, -dir * x];
  });
  // Shift the turned shape so its smallest coordinates are 0 again.
  const min = [0, 1, 2].map(i => Math.min(...cells.map(c => c[i])));
  cells = cells.map(c => c.map((v, i) => v - min[i]));

  // Keep the shape centered on the spot where it was.
  const base = [0, 1, 2].map(i =>
    Math.trunc((extent(piece.cells, i) - extent(cells, i)) / 2));
  const x = piece.x + base[0], y = piece.y + base[1], z = piece.z + base[2];

  // If it would hit something, try nudging it over (a "wall kick").
  const kicks = [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0],
                 [2, 0, 0], [-2, 0, 0], [0, 2, 0], [0, -2, 0], [0, 0, 1]];
  for (const [kx, ky, kz] of kicks) {
    if (fits(cells, x + kx, y + ky, z + kz)) {
      Object.assign(piece, { cells, x: x + kx, y: y + ky, z: z + kz });
      followTarget();
      drawPiece();
      return;
    }
  }
}

function stepDown() {
  if (tryMove(0, 0, -1)) {
    followTarget();
    drawPiece();
  } else {
    lockPiece();
  }
}

function hardDrop() {
  if (!canAct()) return;
  while (tryMove(0, 0, -1));
  lockPiece();
}

function lockPiece() {
  let overflow = false;
  for (const [cx, cy, cz] of piece.cells) {
    const z = piece.z + cz;
    if (z >= HEIGHT) overflow = true;
    else layers[z][piece.y + cy][piece.x + cx] = piece.type;
  }
  piece = null;
  fallTimer = 0;
  if (overflow) {
    drawStack();
    endGame();
    return;
  }
  clearFullLines();
  drawStack();
  spawnPiece();
}

// Every cell that is part of a full line along x or along y, as "x,y,z" texts.
function fullLineCells() {
  const found = new Set();
  let lines = 0;
  const check = line => {
    if (line.every(([x, y, z]) => layers[z][y][x] !== null)) {
      lines++;
      line.forEach(cell => found.add(cell.join()));
    }
  };
  const across = Array.from({ length: size }, (_, i) => i);
  for (let z = 0; z < HEIGHT; z++) {
    for (let i = 0; i < size; i++) {
      check(across.map(x => [x, i, z])); // line along x
      check(across.map(y => [i, y, z])); // line along y
    }
  }
  return { found, lines };
}

// Removes full lines; the blocks above each removed cube drop down.
// Dropping can complete new lines, so keep going until there are none.
function clearFullLines() {
  let total = 0;
  let { found, lines } = fullLineCells();
  while (lines > 0) {
    total += lines;
    // Collect everything before removing, so two crossing lines both count.
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const column = layers
          .map(layer => layer[y][x])
          .filter((_, z) => !found.has(`${x},${y},${z}`));
        for (let z = 0; z < HEIGHT; z++) layers[z][y][x] = column[z] ?? null;
      }
    }
    ({ found, lines } = fullLineCells());
  }
  if (total === 0) return;
  cleared += total;
  score += LINE_POINTS[Math.min(total, LINE_POINTS.length - 1)];
  updateScore();
}

function canAct() {
  return running && !paused && piece !== null;
}

// ---------- 3D scene ----------

const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 500);
const ambientLight = new THREE.AmbientLight();
const sunLight = new THREE.DirectionalLight();
sunLight.position.set(4, 10, 7);
const pitGroup = new THREE.Group();
const stackGroup = new THREE.Group();
const pieceGroup = new THREE.Group();
scene.add(ambientLight, sunLight, pitGroup, stackGroup, pieceGroup);

const cubeGeometry = new THREE.BoxGeometry(0.94, 0.94, 0.94);
const edgeGeometry = new THREE.EdgesGeometry(cubeGeometry);

let theme = THEMES.cartoon;
let materials = null;

// Center of a cell in Three.js coordinates.
function toWorld(x, y, z) {
  return new THREE.Vector3(x - size / 2 + 0.5, z + 0.5, size / 2 - y - 0.5);
}

function buildMaterials() {
  if (materials) {
    [...materials.solid, ...materials.falling, ...materials.ghost,
     materials.edge, materials.ghostEdge].forEach(m => m.dispose());
  }
  const make = (color, opacity) => new THREE.MeshLambertMaterial({
    color,
    emissive: color,
    emissiveIntensity: theme.glow,
    transparent: opacity < 1,
    opacity,
    depthWrite: opacity > 0.5,
  });
  materials = {
    solid: theme.blocks.map(c => make(c, 1)),
    falling: theme.blocks.map(c => make(c, 0.88)),
    ghost: theme.blocks.map(c => make(c, 0.28)),
    edge: new THREE.LineBasicMaterial({ color: theme.edge }),
    ghostEdge: new THREE.LineBasicMaterial({ color: theme.grid }),
  };
}

function addCube(group, position, material, edgeMaterial) {
  const cube = new THREE.Mesh(cubeGeometry, material);
  cube.position.copy(position);
  cube.add(new THREE.LineSegments(edgeGeometry, edgeMaterial));
  group.add(cube);
}

// The floor and the three walls you can see (the front stays open).
function buildPit() {
  pitGroup.children.forEach(o => { o.geometry.dispose(); o.material.dispose(); });
  pitGroup.clear();

  const half = size / 2;
  const addPlane = (w, h, color, opacity, position, rotX, rotY) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({
        color, transparent: opacity < 1, opacity,
        side: THREE.DoubleSide, depthWrite: opacity === 1,
      }));
    mesh.position.set(...position);
    mesh.rotation.set(rotX, rotY, 0);
    pitGroup.add(mesh);
  };
  addPlane(size, size, theme.floor, 1, [0, -0.02, 0], -Math.PI / 2, 0);
  addPlane(size, HEIGHT, theme.wall, theme.wallOpacity, [0, HEIGHT / 2, -half], 0, 0);
  addPlane(size, HEIGHT, theme.wall, theme.wallOpacity, [-half, HEIGHT / 2, 0], 0, Math.PI / 2);
  addPlane(size, HEIGHT, theme.wall, theme.wallOpacity, [half, HEIGHT / 2, 0], 0, Math.PI / 2);

  const points = [];
  const line = (a, b) => points.push(new THREE.Vector3(...a), new THREE.Vector3(...b));
  for (let i = 0; i <= size; i++) {
    const p = i - half;
    line([p, 0, -half], [p, 0, half]);          // floor
    line([-half, 0, p], [half, 0, p]);          // floor
    line([p, 0, -half], [p, HEIGHT, -half]);    // back wall
    line([-half, 0, p], [-half, HEIGHT, p]);    // left wall
    line([half, 0, p], [half, HEIGHT, p]);      // right wall
  }
  for (let z = 1; z <= HEIGHT; z++) {
    line([-half, z, -half], [half, z, -half]);
    line([-half, z, -half], [-half, z, half]);
    line([half, z, -half], [half, z, half]);
  }
  pitGroup.add(new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({ color: theme.grid, transparent: true, opacity: 0.45 })));
}

function drawStack() {
  stackGroup.clear();
  layers.forEach((layer, z) => layer.forEach((row, y) => row.forEach((type, x) => {
    if (type !== null) addCube(stackGroup, toWorld(x, y, z), materials.solid[type], materials.edge);
  })));
}

// Draws the falling block and its ghost (where it will land).
function drawPiece() {
  pieceGroup.clear();
  if (!piece) return;
  let ghostZ = piece.z;
  while (fits(piece.cells, piece.x, piece.y, ghostZ - 1)) ghostZ--;
  const falling = new Set(piece.cells.map(([x, y, z]) => `${x},${y},${z + piece.z}`));
  for (const [cx, cy, cz] of piece.cells) {
    const x = piece.x + cx, y = piece.y + cy;
    addCube(pieceGroup, toWorld(x, y, piece.z + cz),
            materials.falling[piece.type], materials.edge);
    if (!falling.has(`${cx},${cy},${cz + ghostZ}`)) {
      addCube(pieceGroup, toWorld(x, y, ghostZ + cz),
              materials.ghost[piece.type], materials.ghostEdge);
    }
  }
}

// Fixed camera: tilted down into the pit, as close as possible while showing all of it.
function placeCamera() {
  const width = stage.clientWidth, height = stage.clientHeight;
  if (!width || !height) return;
  renderer.setSize(width, height);
  camera.aspect = width / height;
  camera.clearViewOffset();

  const tilt = THREE.MathUtils.degToRad(64);
  const direction = new THREE.Vector3(0, Math.sin(tilt), Math.cos(tilt));
  const center = new THREE.Vector3(0, HEIGHT / 2, 0);
  const corners = [];
  for (const x of [-size / 2, size / 2])
    for (const y of [0, HEIGHT])
      for (const z of [-size / 2, size / 2]) corners.push(new THREE.Vector3(x, y, z));

  // Moves the camera to a distance and returns where the pit's corners end up on screen
  // (-1 and 1 are the edges of the screen).
  const project = distance => {
    camera.position.copy(center).addScaledVector(direction, distance);
    camera.lookAt(center);
    camera.updateMatrixWorld();
    const points = corners.map(c => c.clone().project(camera));
    const ys = points.map(p => p.y);
    return {
      wide: Math.max(...points.map(p => Math.abs(p.x))),
      top: Math.max(...ys),
      bottom: Math.min(...ys),
      behind: points.some(p => p.z > 1),
    };
  };

  let near = 5, far = 400;
  for (let i = 0; i < 30; i++) {
    const distance = (near + far) / 2;
    const p = project(distance);
    if (!p.behind && p.wide < 0.95 && p.top - p.bottom < 1.9) far = distance;
    else near = distance;
  }
  // Shift the picture up or down so the pit sits in the middle.
  const p = project(far);
  camera.setViewOffset(width, height, 0, -(p.top + p.bottom) / 2 * height / 2, width, height);
}

function applyTheme(key) {
  theme = THEMES[key];
  const root = document.documentElement.style;
  Object.entries(theme.ui).forEach(([name, value]) => root.setProperty(`--${name}`, value));
  scene.background = new THREE.Color(theme.background);
  scene.fog = null;
  if (theme.fog) {
    // The camera moves further away on bigger grids, so thin the fog to match.
    scene.fog = new THREE.FogExp2(theme.fog.color, theme.fog.density * 25 / Math.max(25, camera.position.length()));
  }
  ambientLight.color.set(theme.ambient.color);
  ambientLight.intensity = theme.ambient.strength;
  sunLight.color.set(theme.sun.color);
  sunLight.intensity = theme.sun.strength;
  buildMaterials();
  buildPit();
  drawStack();
  drawPiece();
}

// ---------- Controls ----------

const raycaster = new THREE.Raycaster();
const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

// Which square is under the mouse? Looks at the stacked blocks first, then the floor.
function pointedSquare(event) {
  const box = renderer.domElement.getBoundingClientRect();
  const mouse = new THREE.Vector2(
    ((event.clientX - box.left) / box.width) * 2 - 1,
    -((event.clientY - box.top) / box.height) * 2 + 1);
  camera.updateMatrixWorld();
  scene.updateMatrixWorld();
  raycaster.setFromCamera(mouse, camera);

  let point;
  const hit = raycaster.intersectObjects(stackGroup.children, false)[0];
  if (hit) {
    point = hit.point.clone().addScaledVector(hit.face.normal, 0.4);
  } else {
    point = raycaster.ray.intersectPlane(floorPlane, new THREE.Vector3());
    if (!point) return null;
  }
  const clamp = v => Math.max(0, Math.min(size - 1, Math.floor(v)));
  return { x: clamp(point.x + size / 2), y: clamp(size / 2 - point.z) };
}

renderer.domElement.addEventListener('pointermove', event => {
  if (!canAct()) return;
  target = pointedSquare(event);
  followTarget();
  drawPiece();
});

renderer.domElement.addEventListener('pointerdown', event => {
  if (event.button === 0) rotate('x', 1);
  if (event.button === 2) rotate('y', 1);
});

renderer.domElement.addEventListener('contextmenu', event => event.preventDefault());

// Touchpads send many tiny scroll events, so add them up into whole notches.
let wheelSum = 0;
renderer.domElement.addEventListener('wheel', event => {
  event.preventDefault();
  wheelSum += event.deltaMode === 1 ? event.deltaY * 33 : event.deltaY;
  if (Math.abs(wheelSum) >= 50) {
    rotate('z', Math.sign(wheelSum));
    wheelSum = 0;
  }
}, { passive: false });

const ARROWS = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  ArrowUp: [0, 1], ArrowDown: [0, -1],
};

window.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !settingsOverlay.classList.contains('hidden')) {
    closeSettings();
    return;
  }
  if (!canAct()) return;
  if (event.key === 'Shift') fastFall = true;
  if (ARROWS[event.key]) {
    event.preventDefault();
    target = null; // the keyboard takes over until the mouse moves again
    tryMove(ARROWS[event.key][0], ARROWS[event.key][1], 0);
    drawPiece();
  }
  if (event.code === 'Space') {
    event.preventDefault();
    if (!event.repeat) hardDrop();
  }
});

window.addEventListener('keyup', event => {
  if (event.key === 'Shift') fastFall = false;
});
window.addEventListener('blur', () => { fastFall = false; });

// ---------- Screens ----------

const startOverlay = document.getElementById('start');
const gameOverOverlay = document.getElementById('gameover');
const settingsOverlay = document.getElementById('settings');
const themeSelect = document.getElementById('theme-select');
const sizeSelect = document.getElementById('size-select');

function updateScore() {
  document.getElementById('score').textContent = score;
  document.getElementById('lines').textContent = cleared;
}

function startGame() {
  startOverlay.classList.add('hidden');
  gameOverOverlay.classList.add('hidden');
  document.activeElement.blur(); // so Space doesn't press the button again
  target = null;
  running = true;
  newGame();
}

function endGame() {
  running = false;
  piece = null;
  fastFall = false;
  drawPiece(); // removes the falling block from the screen
  document.getElementById('final-score').textContent = score;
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

function changeSize(newSize) {
  size = newSize;
  target = null;
  layers = Array.from({ length: HEIGHT }, emptyLayer);
  piece = null;
  placeCamera();
  applyTheme(themeSelect.value);
  score = 0;
  cleared = 0;
  updateScore();
  if (running || !gameOverOverlay.classList.contains('hidden')) {
    gameOverOverlay.classList.add('hidden');
    running = true;
    newGame();
  }
}

Object.entries(THEMES).forEach(([key, t]) => themeSelect.add(new Option(t.name, key)));
themeSelect.addEventListener('change', () => applyTheme(themeSelect.value));
sizeSelect.addEventListener('change', () => changeSize(Number(sizeSelect.value)));
document.getElementById('play-button').addEventListener('click', startGame);
document.getElementById('again-button').addEventListener('click', startGame);
document.getElementById('settings-button').addEventListener('click', openSettings);
document.getElementById('close-button').addEventListener('click', closeSettings);
window.addEventListener('resize', placeCamera);

// ---------- Main loop ----------

let lastTime = performance.now();

function frame(time) {
  // Cap the step so a hidden tab doesn't make the block jump when you return.
  const elapsed = Math.min((time - lastTime) / 1000, 0.1);
  lastTime = time;
  if (canAct()) {
    fallTimer += elapsed;
    const interval = fastFall ? FAST_SECONDS : FALL_SECONDS;
    if (fallTimer >= interval) {
      fallTimer = 0;
      stepDown();
    }
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

changeSize(size);
requestAnimationFrame(frame);
