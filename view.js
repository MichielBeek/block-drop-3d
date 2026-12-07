// Draws the 3D picture: camera, pit and blocks.
// Three.js uses "y is up" while the game uses "z is up"; toWorld() translates.

const HEIGHT = 12; // layers in the pit
const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 500);
const ambientLight = new THREE.AmbientLight();
const sunLight = new THREE.DirectionalLight();
sunLight.position.set(4, 20, 7);
const pitGroup = new THREE.Group();
const stackGroup = new THREE.Group();
const pieceGroup = new THREE.Group(); // the falling block
const ghostGroup = new THREE.Group(); // where it will land
scene.add(ambientLight, sunLight, pitGroup, stackGroup, pieceGroup, ghostGroup);

const cubeGeometry = new THREE.BoxGeometry(0.94, 0.94, 0.94);
const edgeGeometry = new THREE.EdgesGeometry(cubeGeometry);

let theme = THEMES.cartoon;
let materials = null;
let clock = 0;

// Center of a cell in Three.js coordinates.
function toWorld(x, y, z) {
  return new THREE.Vector3(x - size / 2 + 0.5, z + 0.5, size / 2 - y - 0.5);
}

// ---------- Materials and pit ----------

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
  return cube;
}

// The floor and four walls. Walls between you and the pit are hidden.
let walls = [];

function buildPit() {
  pitGroup.traverse(o => {
    if (o.geometry) { o.geometry.dispose(); o.material.dispose(); }
  });
  pitGroup.clear();

  const half = size / 2;
  const plane = (w, h, color, opacity) => new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({
      color, transparent: opacity < 1, opacity,
      side: THREE.DoubleSide, depthWrite: opacity === 1,
    }));
  const gridLines = pairs => new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(pairs.map(p => new THREE.Vector3(...p))),
    new THREE.LineBasicMaterial({ color: theme.grid, transparent: true, opacity: 0.45 }));

  const floor = plane(size, size, theme.floor, 1);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.02;
  const floorLines = [];
  for (let i = 0; i <= size; i++) {
    const p = i - half;
    floorLines.push([p, 0, -half], [p, 0, half], [-half, 0, p], [half, 0, p]);
  }
  pitGroup.add(floor, gridLines(floorLines));

  walls = [[0, -1], [0, 1], [-1, 0], [1, 0]].map(([nx, nz]) => {
    const wall = new THREE.Group();
    const face = plane(size, HEIGHT, theme.wall, theme.wallOpacity);
    face.position.y = HEIGHT / 2;
    const lines = [];
    for (let i = 0; i <= size; i++) lines.push([i - half, 0, 0], [i - half, HEIGHT, 0]);
    for (let z = 1; z <= HEIGHT; z++) lines.push([-half, z, 0], [half, z, 0]);
    wall.add(face, gridLines(lines));
    wall.position.set(nx * half, 0, nz * half);
    wall.rotation.y = nx ? Math.PI / 2 : 0;
    wall.userData.outward = new THREE.Vector3(nx, 0, nz);
    pitGroup.add(wall);
    return wall;
  });
  updateWalls();
}

function updateWalls() {
  walls.forEach(w => { w.visible = camera.position.dot(w.userData.outward) < size / 2; });
}

// ---------- Blocks ----------

// fall: how far each cube just dropped (after a line clear).
// landed: cubes that just landed, so they can bounce.
function drawStack({ fall, landed } = {}) {
  stackGroup.clear();
  const bouncing = new Set((landed || []).map(c => `${c.x},${c.y},${c.z}`));
  layers.forEach((layer, z) => layer.forEach((row, y) => row.forEach((type, x) => {
    if (type === null) return;
    const home = toWorld(x, y, z);
    const cube = addCube(stackGroup, home, materials.solid[type], materials.edge);
    cube.userData.homeY = home.y;
    if (fall && fall[z][y][x]) {
      cube.userData.above = fall[z][y][x];
      cube.userData.velocity = 0;
      cube.position.y += cube.userData.above;
    }
    if (bouncing.has(`${x},${y},${z}`)) cube.userData.bounce = 0;
  })));
}

// The falling block glides and turns smoothly instead of jumping.
const slide = new THREE.Vector3();
const noTurn = new THREE.Quaternion();
const pieceCenter = new THREE.Vector3();
let shownPiece = null;

const TURN_AXES = {
  x: new THREE.Vector3(1, 0, 0),
  y: new THREE.Vector3(0, 0, -1),
  z: new THREE.Vector3(0, 1, 0),
};

// Starts the turn animation: show the new shape turned back, then ease it into place.
function spinPiece(axis, dir) {
  pieceGroup.quaternion.premultiply(
    new THREE.Quaternion().setFromAxisAngle(TURN_AXES[axis], -dir * Math.PI / 2));
}

// Draws the falling block and its ghost (where it will land).
function drawPiece() {
  pieceGroup.clear();
  ghostGroup.clear();
  if (!piece) {
    shownPiece = null;
    return;
  }
  const middle = [0, 1, 2].map(i => (extent(piece.cells, i) - 1) / 2);
  const center = toWorld(piece.x + middle[0], piece.y + middle[1], piece.z + middle[2]);
  if (shownPiece === piece) {
    slide.add(pieceCenter).sub(center);
  } else {
    slide.set(0, 1.5, 0); // a new block drifts in from above
    pieceGroup.quaternion.identity();
    shownPiece = piece;
  }
  pieceCenter.copy(center);
  pieceGroup.position.copy(center).add(slide);

  let ghostZ = piece.z;
  while (fits(piece.cells, piece.x, piece.y, ghostZ - 1)) ghostZ--;
  const falling = new Set(piece.cells.map(([x, y, z]) => `${x},${y},${z + piece.z}`));
  for (const [cx, cy, cz] of piece.cells) {
    const x = piece.x + cx, y = piece.y + cy;
    addCube(pieceGroup, toWorld(x, y, piece.z + cz).sub(center),
            materials.falling[piece.type], materials.edge);
    if (!falling.has(`${cx},${cy},${cz + ghostZ}`)) {
      addCube(ghostGroup, toWorld(x, y, ghostZ + cz),
              materials.ghost[piece.type], materials.ghostEdge);
    }
  }
}

// Moves the animations along by dt seconds.
function updateView(dt) {
  clock += dt;
  const ease = 1 - Math.exp(-dt * 20);
  slide.multiplyScalar(1 - ease);
  pieceGroup.position.copy(pieceCenter).add(slide);
  pieceGroup.quaternion.slerp(noTurn, ease);
  if (materials) {
    const pulse = 0.26 + 0.1 * Math.sin(clock * 5);
    materials.ghost.forEach(m => { m.opacity = pulse; });
  }
  for (const cube of stackGroup.children) {
    const data = cube.userData;
    if (data.above > 0) {
      data.velocity += 30 * dt;
      data.above = Math.max(0, data.above - data.velocity * dt);
      cube.position.y = data.homeY + data.above;
      if (data.above === 0) data.bounce = 0;
    }
    if (data.bounce !== undefined) {
      data.bounce += dt;
      const squash = Math.sin(data.bounce * 28) * Math.exp(-data.bounce * 10) * 0.25;
      cube.scale.set(1 + squash, 1 - squash, 1 + squash);
      if (data.bounce > 0.5) {
        cube.scale.set(1, 1, 1);
        delete data.bounce;
      }
    }
  }
}

function renderFrame() {
  renderer.render(scene, camera);
}

// ---------- Camera ----------

// The camera circles the pit: azimuth is the compass direction, tilt how steeply it looks down.
const DEFAULT_TILT = THREE.MathUtils.degToRad(60);
let azimuth = 0;
let tilt = DEFAULT_TILT;
let cameraDistance = 30;
const cameraCenter = new THREE.Vector3(0, HEIGHT / 2, 0);

function aimCamera() {
  camera.position.set(
    Math.cos(tilt) * Math.sin(azimuth),
    Math.sin(tilt),
    Math.cos(tilt) * Math.cos(azimuth),
  ).multiplyScalar(cameraDistance).add(cameraCenter);
  camera.lookAt(cameraCenter);
  camera.updateMatrixWorld();
  updateWalls();
}

// Picks the distance and vertical position so the whole pit stays on screen.
function placeCamera() {
  const width = stage.clientWidth, height = stage.clientHeight;
  if (!width || !height) return;
  renderer.setSize(width, height);
  camera.aspect = width / height;
  camera.clearViewOffset();

  // A circle around the pit, so turning the view never changes the zoom.
  const radius = size / 2 * 1.3;
  const corners = [];
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2;
    for (const y of [0, HEIGHT])
      corners.push(new THREE.Vector3(Math.cos(a) * radius, y, Math.sin(a) * radius));
  }
  const project = distance => {
    cameraDistance = distance;
    aimCamera();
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
    if (!p.behind && p.wide < 0.96 && p.top - p.bottom < 1.9) far = distance;
    else near = distance;
  }
  const p = project(far);
  camera.setViewOffset(width, height, 0, -(p.top + p.bottom) / 2 * height / 2, width, height);
}

// Turn the camera by a mouse drag of dx, dy pixels.
function turnCamera(dx, dy) {
  const rad = THREE.MathUtils.degToRad;
  azimuth -= dx * 0.008;
  tilt = Math.max(rad(20), Math.min(rad(85), tilt + dy * 0.006));
  placeCamera();
}

function resetView() {
  azimuth = 0;
  tilt = DEFAULT_TILT;
  placeCamera();
}

// Which way "away from you" and "to the right" are on the grid, to the nearest quarter turn.
function viewDirections() {
  const turn = Math.round(azimuth / (Math.PI / 2)) * (Math.PI / 2);
  const c = Math.round(Math.cos(turn)), n = Math.round(Math.sin(turn));
  return { forward: [-n, c], right: [c, n] };
}

// ---------- Pointing ----------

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

// ---------- Theme ----------

function applyTheme(key) {
  theme = THEMES[key];
  const root = document.documentElement.style;
  Object.entries(theme.ui).forEach(([name, value]) => root.setProperty(`--${name}`, value));
  scene.background = new THREE.Color(theme.background);
  scene.fog = null;
  if (theme.fog) {
    // The camera moves further away on bigger grids, so thin the fog to match.
    scene.fog = new THREE.FogExp2(theme.fog.color,
      theme.fog.density * 25 / Math.max(25, cameraDistance));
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
