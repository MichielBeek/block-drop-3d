// Draws the 3D picture: camera, grid and blocks.
//
// Draws the 3D picture: camera, pit and blocks.
// Three.js uses "y is up" while the game uses "z is up"; toWorld() translates.

const HEIGHT = 12; // layers in the pit
const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true });
// Sharpness: on a computer the picture is drawn at up to twice the screen's pixels
// (sharper edges and textures). If that makes the game slow, it steps back by itself.
// Phones never draw more pixels than their screen has; computers may draw extra for smoother edges.
const sharpestFor = () => LIGHT_MODE ? Math.min(window.devicePixelRatio, QUALITY.pixelRatio) : Math.max(window.devicePixelRatio, QUALITY.pixelRatio);
let SHARPEST = sharpestFor();
const SOFTEST = Math.min(window.devicePixelRatio, 1);
let sharpness = SHARPEST;
renderer.setPixelRatio(sharpness);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 500);
const ambientLight = new THREE.AmbientLight();
const sunLight = new THREE.DirectionalLight();
sunLight.position.set(4, 20, 7);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(QUALITY.shadowSize, QUALITY.shadowSize);
const hemiLight = new THREE.HemisphereLight(0xffffff, 0xffffff, 0); // sky light from above, bounce light from below
sunLight.shadow.bias = -0.002;
const pitGroup = new THREE.Group();
const stackGroup = new THREE.Group();
const pieceGroup = new THREE.Group(); // the falling block
const ghostGroup = new THREE.Group(); // where it will land
scene.add(ambientLight, sunLight, hemiLight, pitGroup, stackGroup, pieceGroup, ghostGroup);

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

function buildMaterials(key) {
  if (materials) {
    const pictures = new Set(); // the block pictures
    materials.solid.flat().forEach(m => [m.map, m.emissiveMap, m.bumpMap].forEach(t => t && pictures.add(t)));
    [...pictures, materials.tile.map].forEach(t => t && t.dispose());
    [...materials.solid.flat(), ...materials.falling.flat(), ...materials.ghost,
     materials.edge, materials.ghostEdge, materials.outline, materials.tile].forEach(m => m && m.dispose());
    materials.look.geometry.dispose();
  }
  const look = BlockLooks.create(key);
  const falling = (color, v) => {
    const m = look.material(color, v);
    m.transparent = true;
    m.opacity = 0.92; // a little see-through, so you can see under it
    return m;
  };
  // Every block color comes in a few versions (just one in most themes).
  const versions = make => theme.blocks.map(c => Array.from({ length: look.variants || 1 }, (_, v) => make(c, v)));
  materials = {
    look,
    solid: versions((c, v) => look.material(c, v)),
    falling: versions(falling),
    // The landing marker has one color per theme, whatever the block's color.
    ghost: theme.blocks.map(() => new THREE.MeshBasicMaterial({
      color: theme.marker.fill, transparent: true, opacity: 0.35, depthWrite: false,
    })),
    tile: new THREE.MeshBasicMaterial({
      color: theme.marker.edge, map: tileTexture(), transparent: true, opacity: 0.7, depthWrite: false,
    }),
    edge: look.edges ? new THREE.LineBasicMaterial({ color: look.edges }) : null,
    outline: look.outline
      ? new THREE.MeshBasicMaterial({ color: look.outline, side: THREE.BackSide }) : null,
    ghostEdge: new THREE.LineBasicMaterial({ color: theme.marker.edge }),
  };
}

const tileGeometry = new THREE.PlaneGeometry(0.96, 0.96);
tileGeometry.rotateX(-Math.PI / 2);

// A square with a bright rim, laid under the landing marker.
const tileTexture = () => BlockLooks.paint((g, s) => {
  g.fillStyle = 'rgba(255,255,255,0.45)';
  g.fillRect(0, 0, s, s);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 16;
  g.strokeRect(8, 8, s - 16, s - 16);
}, 64);

// kind is 'solid' (landed), 'falling' or 'ghost'.
// look (0 to 1) picks this cube's version of the picture, and how it is turned.
function addCube(group, position, type, kind, look = 0) {
  const ghost = kind === 'ghost';
  const versions = ghost ? null : materials[kind][type];
  const pick = Math.floor(look * 16);
  const cube = new THREE.Mesh(
    ghost ? cubeGeometry : materials.look.geometry,
    ghost ? materials.ghost[type] : versions[pick % versions.length]);
  cube.position.copy(position);
  if (!ghost && materials.look.turnable) cube.rotation.y = (pick >> 2) * Math.PI / 2;
  if (ghost) {
    cube.add(new THREE.LineSegments(edgeGeometry, materials.ghostEdge));
  } else {
    cube.castShadow = true;
    cube.receiveShadow = true;
    if (materials.edge) cube.add(new THREE.LineSegments(edgeGeometry, materials.edge));
    if (materials.outline) {
      const outline = new THREE.Mesh(materials.look.geometry, materials.outline);
      outline.scale.setScalar(materials.look.outlineScale || (materials.look.jelly ? 1.045 : 1.06));
      cube.add(outline);
    }
  }
  group.add(cube);
  return cube;
}

// The floor and four walls. Walls between you and the pit are hidden.
let walls = [];

function buildPit(key) {
  pitGroup.traverse(o => {
    if (!o.geometry) return;
    o.geometry.dispose();
    if (o.material.map) o.material.map.dispose();
    o.material.dispose();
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
    new THREE.LineBasicMaterial({ color: theme.grid, transparent: true, opacity: 0.55 }));

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(size, size),
    new THREE.MeshLambertMaterial({
      map: BlockLooks.floorTexture(key, size), emissive: theme.floor, emissiveIntensity: 0.08,
    }));
  floor.receiveShadow = true;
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
    const cube = addCube(stackGroup, home, type, 'solid', grain[z][y][x]);
    cube.userData.homeY = home.y;
    if (fall && fall[z][y][x]) {
      cube.userData.above = fall[z][y][x];
      cube.userData.velocity = 0;
      cube.position.y += cube.userData.above;
    }
    if (materials.look.jelly) {
      const data = cube.userData;
      data.jelly = Jelly.spring();
      data.phase = x * 1.7 + y * 2.3 + z * 1.1;
      if (bouncing.has(`${x},${y},${z}`)) Jelly.kick(data.jelly, 7);
      cube.matrixAutoUpdate = false;
      shapeJellyCube(cube);
    } else if (bouncing.has(`${x},${y},${z}`)) {
      cube.userData.bounce = 0;
    }
  })));
  if (materials.look.jelly && landed) ripple(landed);
}

// The cubes under a landing get a weaker kick, a moment later.
function ripple(landed) {
  for (const cube of stackGroup.children) {
    const { x, z } = cube.position;
    for (const hit of landed) {
      const at = toWorld(hit.x, hit.y, hit.z);
      const below = at.y - cube.userData.homeY;
      if (below > 0.5 && Math.abs(at.x - x) < 0.5 && Math.abs(at.z - z) < 0.5) {
        Jelly.kick(cube.userData.jelly, 4.5 / (1 + below * 0.5), below * 0.04);
        break;
      }
    }
  }
}

function shapeJellyCube(cube) {
  const data = cube.userData;
  const breathing = 0.018 * Math.sin(clock * 3 + data.phase); // never quite still
  Jelly.shape(cube.matrix, cube.position, data.jelly.value + breathing, 0, 0, 0.47);
  cube.matrixWorldNeedsUpdate = true;
}

// The falling block's own wobble: squash, and leaning when it moves sideways.
const pieceSquash = Jelly.spring();
const leanX = Jelly.spring();
const leanZ = Jelly.spring();
pieceGroup.matrixAutoUpdate = false;

function wobblePiece(strength) {
  Jelly.kick(pieceSquash, strength);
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
  wobblePiece(3.2);
  pieceGroup.quaternion.premultiply(
    new THREE.Quaternion().setFromAxisAngle(TURN_AXES[axis], -dir * Math.PI / 2));
}

// Lets a block that was between two layers ease back up.
function easeUp(layersBelow) {
  slide.y -= layersBelow;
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
    // The top of a jelly block lags behind when it is pushed sideways.
    Jelly.kick(leanX, (pieceCenter.x - center.x) * 4.5);
    Jelly.kick(leanZ, (pieceCenter.z - center.z) * 4.5);
  } else {
    for (const s of [pieceSquash, leanX, leanZ]) s.value = s.velocity = 0;
    slide.set(0, 1.5, 0); // a new block drifts in from above
    pieceGroup.quaternion.identity();
    shownPiece = piece;
  }
  pieceCenter.copy(center);
  pieceGroup.position.copy(center).add(slide);

  let ghostZ = piece.z;
  while (fits(piece.cells, piece.x, piece.y, ghostZ - 1)) ghostZ--;
  const falling = new Set(piece.cells.map(([x, y, z]) => `${x},${y},${z + piece.z}`));
  piece.cells.forEach(([cx, cy, cz], i) => {
    const x = piece.x + cx, y = piece.y + cy;
    addCube(pieceGroup, toWorld(x, y, piece.z + cz).sub(center), piece.type, 'falling', piece.looks[i]);
    if (!falling.has(`${cx},${cy},${cz + ghostZ}`)) {
      addCube(ghostGroup, toWorld(x, y, ghostZ + cz), piece.type, 'ghost');
    }
    // A bright tile on the surface below each column of the block.
    if (!piece.cells.some(c => c[0] === cx && c[1] === cy && c[2] < cz)) {
      const tile = new THREE.Mesh(tileGeometry, materials.tile);
      tile.position.copy(toWorld(x, y, ghostZ + cz));
      tile.position.y -= 0.48;
      ghostGroup.add(tile);
    }
  });
}

// Places the falling block, with its wobble in a jelly theme.
function shapePiece(dt, gliding) {
  if (!materials || !materials.look.jelly) {
    pieceGroup.updateMatrix();
  } else {
    // Falling fast stretches it tall and thin.
    Jelly.step(pieceSquash, dt, gliding ? -0.3 * fastSpeed() / FAST_TOP : 0);
    Jelly.step(leanX, dt);
    Jelly.step(leanZ, dt);
    const tall = piece ? extent(piece.cells, 2) : 1;
    const clamp = a => Math.max(-0.35, Math.min(0.35, a));
    Jelly.shape(pieceGroup.matrix, pieceGroup.position, pieceSquash.value,
                clamp(leanX.value), clamp(leanZ.value), tall / 2, pieceGroup.quaternion);
    pieceGroup.matrix.scale(pieceGroup.scale);
  }
  pieceGroup.matrixWorldNeedsUpdate = true;
}

// A jelly cube dropping after a line clear, with a splat when it arrives.
function fallOntoStack(cube, dt) {
  const data = cube.userData;
  data.velocity += 30 * dt;
  data.above = Math.max(0, data.above - data.velocity * dt);
  cube.position.y = data.homeY + data.above;
  if (data.above === 0) Jelly.kick(data.jelly, 5);
}

// Moves the animations along by dt seconds.
function updateView(dt) {
  clock += dt;
  const lightning = Scenery.update(dt, azimuth, size);
  ambientLight.intensity = theme.ambient.strength + lightning * 1.6;
  const ease = 1 - Math.exp(-dt * 20);
  slide.multiplyScalar(1 - ease);
  // While falling fast the block moves between layers, so it looks like real motion.
  const gliding = piece && fastFall && !resting();
  if (gliding) slide.y = 0;
  pieceGroup.position.copy(pieceCenter).add(slide);
  if (gliding) pieceGroup.position.y -= fallProgress;
  pieceGroup.quaternion.slerp(noTurn, ease);
  // A resting block throbs faster and faster until it settles.
  const settling = piece ? Math.min(1, piece.lockTimer / LOCK_SECONDS) : 0;
  const throb = 1 - 0.07 * settling * Math.abs(Math.sin(clock * 16));
  pieceGroup.scale.setScalar(throb);
  shapePiece(dt, gliding);
  if (materials) {
    const pulse = 0.3 + 0.1 * Math.sin(clock * 5);
    materials.ghost.forEach(m => { m.opacity = pulse; });
    const glow = materials.look.pulse;
    if (glow) {
      const strength = glow.base + glow.swing * Math.sin(clock * glow.rate);
      materials.solid.flat().forEach(m => { m.emissiveIntensity = strength; });
    }
  }
  for (const cube of stackGroup.children) {
    const data = cube.userData;
    if (data.jelly) {
      if (data.above > 0) fallOntoStack(cube, dt);
      Jelly.step(data.jelly, dt);
      shapeJellyCube(cube);
    } else if (data.above > 0) {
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

// "Bloom" makes bright things glow. If its code failed to load, draw without it.
let composer = null, bloom = null;
if (THREE.UnrealBloomPass) {
  const target = new THREE.WebGLRenderTarget(1, 1, { samples: 4 });
  composer = new THREE.EffectComposer(renderer, target);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.addPass(new THREE.RenderPass(scene, camera));
  bloom = new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), 1, 0.4, 0.8);
  composer.addPass(bloom);
}

function renderFrame() {
  if (composer && theme.bloom) composer.render();
  else renderer.render(scene, camera);
}

// Watches how long frames take. Slower than about 50 frames a second for two
// seconds in a row: draw with fewer pixels (but never fewer than the screen has).
let slowFor = 0;
function keepSmooth(dt) {
  slowFor = dt > 1 / 50 ? slowFor + dt : Math.max(0, slowFor - dt * 0.5);
  if (slowFor > 2 && sharpness > SOFTEST) {
    setSharpness(Math.max(SOFTEST, sharpness - 0.25));
    slowFor = 0;
  }
}
function setSharpness(value) {
  sharpness = value;
  renderer.setPixelRatio(value);
  if (composer) composer.setPixelRatio(value);
  placeCamera();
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
  if (composer) composer.setSize(width, height);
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

  // Keep the pit below the floating score panel at the top.
  const scoreCard = document.getElementById('score-card');
  const cardBottom = scoreCard ? scoreCard.getBoundingClientRect().bottom : 0;
  const topSpace = Math.min(0.6, (cardBottom + 24) / height * 2);
  // and above the touch buttons at the bottom, on phones
  const pad = document.getElementById('touch-pad');
  // (offsetParent is always empty for fixed elements, so ask whether it is shown instead)
  const padShown = pad && getComputedStyle(pad).display !== 'none';
  const padTop = padShown ? pad.getBoundingClientRect().top : height;
  const bottomSpace = Math.min(0.6, Math.max(0, height - padTop + 14) / height * 2);

  let near = 5, far = 400;
  for (let i = 0; i < 30; i++) {
    const distance = (near + far) / 2;
    const p = project(distance);
    if (!p.behind && p.wide < 0.96 && p.top - p.bottom < 1.9 - topSpace - bottomSpace) far = distance;
    else near = distance;
  }
  const p = project(far);
  camera.setViewOffset(width, height, 0, -((p.top + p.bottom) / 2 + (topSpace - bottomSpace) / 2) * height / 2, width, height);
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
  SHARPEST = sharpestFor(); // the Graphics setting may have changed
  if (sunLight.shadow.mapSize.x !== QUALITY.shadowSize) {
    sunLight.shadow.mapSize.set(QUALITY.shadowSize, QUALITY.shadowSize);
    if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
  }
  if (sharpness !== SHARPEST) setSharpness(SHARPEST); // every world gets a fresh try at full sharpness
  slowFor = -1; // building a world takes a moment; don't count that as slow
  const root = document.documentElement.style;
  Object.entries(theme.ui).forEach(([name, value]) => root.setProperty(`--${name}`, value));
  document.body.dataset.theme = key;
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
  sunLight.position.set(...(theme.sunPosition || [4, 20, 7]));
  hemiLight.intensity = theme.hemi ? theme.hemi.strength : 0;
  if (theme.hemi) {
    hemiLight.color.set(theme.hemi.sky);
    hemiLight.groundColor.set(theme.hemi.ground);
  }
  // the area that can receive shadows
  const reach = theme.shadowReach ? size / 2 + theme.shadowReach : size * 0.8 + 4;
  Object.assign(sunLight.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach });
  sunLight.shadow.camera.updateProjectionMatrix();
  if (bloom && theme.bloom) Object.assign(bloom, theme.bloom);
  Scenery.build(key, size);
  buildMaterials(key);
  buildPit(key);
  drawStack();
  drawPiece();
}
