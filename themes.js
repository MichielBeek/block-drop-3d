// Colors and light per theme, graphics settings.
//
// Graphics quality, chosen in Settings. Lower settings draw fewer pixels, smaller shadows,
// less grass and rain, fewer lamps, and at most 60 frames a second: the graphics card works less.
//   pixelRatio  how many pixels to draw per screen pixel (more = sharper edges)
//   fps         most frames a second (0 = as many as the screen shows)
//   lamps       how many lamps really light the blocks in Nightmare
//   extraLights the chapel, crypt and ember lights in Nightmare (otherwise just their glow)
// Phones and tablets (touch screens) start on Low. Add ?light to the address to try that on a computer.
const LIGHT_MODE = window.matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('light');
const GRAPHICS = {
  high:     { name: 'High',     pixelRatio: 2,   shadowSize: 2048, detail: 1,    fps: 0,  lamps: 3, extraLights: true },
  balanced: { name: 'Balanced', pixelRatio: 1.5, shadowSize: 2048, detail: 0.7,  fps: 60, lamps: 2, extraLights: false },
  low:      { name: 'Low',      pixelRatio: LIGHT_MODE ? 1.5 : 1, shadowSize: 1024, detail: 0.45, fps: 60, lamps: 1, extraLights: false },
};
const GRAPHICS_KEY = 'blockdrop3d-graphics';
let graphicsLevel = (() => {
  try { const saved = localStorage.getItem(GRAPHICS_KEY); if (GRAPHICS[saved]) return saved; } catch { /* private mode */ }
  return LIGHT_MODE ? 'low' : 'balanced';
})();
const QUALITY = { ...GRAPHICS[graphicsLevel] };
function chooseGraphics(level) {
  graphicsLevel = level;
  Object.assign(QUALITY, GRAPHICS[level]);
  try { localStorage.setItem(GRAPHICS_KEY, level); } catch { /* private mode */ }
}

// Every theme has the same fields, so adding a new theme means copying one block.
// "ui" colors the score bar and menus; the rest colors the 3D scene.
// "blocks" lists one color per block shape, in the same order as PIECES in game.js:
// Dot, Domino, Stick, Corner, Square, Tee, Tripod.
// "marker" colors the spot where the falling block will land.
// "bloom" is the glow around bright things (null = none).
// "fx" styles the particles: dust on landing, and the burst and beam of a line clear.
// With colors: null, the burst uses the color of the removed cube.
const THEMES = {
  cartoon: {
    name: 'Cartoon',
    ui: { page: '#8fd3ff', panelTop: '#ffffff', panelBottom: '#e6f1ff', rim: '#ffffff', ink: '#28356b', inkSoft: '#6d7cb0', accent: '#ff5d8f', accentDark: '#d22e66', shadow: 'rgba(40,60,130,0.28)', scoreTop: '#fff59a', scoreBottom: '#ffa51f', scoreEdge: '#9c3d00', backdrop: 'rgba(60,110,200,0.35)', vignette: 'rgba(20,60,140,0.22)', gloss: '0.6', swatch: 'linear-gradient(160deg,#7fd3ff,#9be36b 60%,#ff9ec7)' },
    background: 0xb3e3ff,
    fog: { color: 0xd6efff, density: 0.006 },
    floor: 0xfff1c9,
    wall: 0xffffff,
    wallOpacity: 0.25,
    grid: 0x4a6fa5,
    edge: 0x23314d,
    glow: 0,
    ambient: { color: 0xffffff, strength: 0.04 },
    hemi: { sky: 0xcfe9ff, ground: 0x9be07a, strength: 0.22 },
    sun: { color: 0xfff0d0, strength: 0.85 },
    sunPosition: [9, 18, 11],
    shadowReach: 12,
    marker: { fill: 0x38bdf8, edge: 0x0079d6 },
    bloom: null,
    fx: { dust: 0xffffff, beam: 0xfff3a0, shape: 'square', colors: [0xff6b6b, 0xffd43b, 0x51cf66, 0x339af0, 0xf06595, 0xffffff], scale: 0.3, life: 1.3, gravity: 9, drag: 1.2, additive: false },
    blocks: [0xff6b6b, 0xffa94d, 0xffd43b, 0x51cf66, 0x339af0, 0x845ef7, 0xf06595],
  },
  neon: {
    name: 'Neon',
    ui: { page: '#07061a', panelTop: '#2b2370', panelBottom: '#120e3a', rim: '#8a6bff', ink: '#f1f6ff', inkSoft: '#a9b2ff', accent: '#ff2fb9', accentDark: '#8c1a9e', shadow: 'rgba(0,0,0,0.5)', scoreTop: '#d9fdff', scoreBottom: '#38d6ff', scoreEdge: '#2a0f7a', backdrop: 'rgba(10,5,40,0.55)', vignette: 'rgba(0,0,0,0.55)', gloss: '0.12', swatch: 'linear-gradient(160deg,#140d4a,#ff2fb9 55%,#38d6ff)' },
    background: 0x07061a,
    fog: { color: 0x14062e, density: 0.007 },
    floor: 0x0d0b2b,
    wall: 0x3a2d8f,
    wallOpacity: 0.12,
    grid: 0x8a4dff,
    edge: 0xffffff,
    glow: 0.55,
    ambient: { color: 0x8888ff, strength: 0.5 },
    sun: { color: 0xffffff, strength: 0.45 },
    marker: { fill: 0x1c86e0, edge: 0x58b8ff },
    bloom: { strength: 0.75, radius: 0.5, threshold: 0.55 },
    fx: { dust: 0x00e5ff, beam: 0x00e5ff, shape: 'glow', colors: null, scale: 0.45, life: 0.9, gravity: 3, drag: 1.5, additive: true },
    blocks: [0xff2079, 0xff8a00, 0xf8ff00, 0x39ff14, 0x00e5ff, 0xb026ff, 0xff4df0],
  },
  forest: {
    name: 'Forest',
    ui: { page: '#a9c8a0', panelTop: '#fffaf0', panelBottom: '#efe2c0', rim: '#fffdf5', ink: '#3d3418', inkSoft: '#7d7048', accent: '#68c044', accentDark: '#3b8a26', shadow: 'rgba(70,55,20,0.3)', scoreTop: '#fff6b0', scoreBottom: '#f4b43a', scoreEdge: '#6e3f0a', backdrop: 'rgba(40,70,30,0.4)', vignette: 'rgba(20,40,10,0.3)', gloss: '0.55', swatch: 'linear-gradient(160deg,#cfe8a8,#4f8f3a 60%,#2d5a26)' },
    background: 0xe8a868,
    fog: { color: 0xcfa27a, density: 0.016 },
    floor: 0x6b4f32,
    wall: 0x3f6b3a,
    wallOpacity: 0.2,
    grid: 0x7fd8ff, // light blue like the landing marker, easy to see against the forest
    edge: 0x24301a,
    glow: 0,
    ambient: { color: 0x8a7aa8, strength: 0.2 },
    hemi: { sky: 0xffd0a0, ground: 0x3a3020, strength: 0.55 },
    sun: { color: 0xffa860, strength: 1.05 },
    sunPosition: [17, 11, -13],
    shadowReach: 16,
    marker: { fill: 0x7fd8ff, edge: 0xc4efff },
    bloom: { strength: 0.4, radius: 0.5, threshold: 0.82 },
    fx: { dust: 0xc8a878, beam: 0xd8ff9a, shape: 'leaf', colors: [0x6fae3f, 0x9ccc4c, 0xd9a33a, 0xc4672c], scale: 0.42, life: 1.8, gravity: 4, drag: 1.8, additive: false },
    blocks: [0xc94f3d, 0xd98b3a, 0xe0c04c, 0x7aa84b, 0x3f8f8a, 0xa8a49c, 0xb7657f],
  },
  nightmare: {
    name: 'Nightmare',
    ui: { page: '#0b0507', panelTop: '#3d1a24', panelBottom: '#1a0910', rim: '#a3202f', ink: '#fbe6e6', inkSoft: '#c9909a', accent: '#e62b3c', accentDark: '#7d0c18', shadow: 'rgba(0,0,0,0.6)', scoreTop: '#ffe2d6', scoreBottom: '#ff3d2e', scoreEdge: '#3d0006', backdrop: 'rgba(20,0,5,0.6)', vignette: 'rgba(0,0,0,0.65)', gloss: '0.12', swatch: 'linear-gradient(160deg,#1a0910,#7d0c18 60%,#e62b3c)' },
    background: 0x0c0e16,
    fog: { color: 0x161b28, density: 0.019 },
    floor: 0x1f0c0e,
    wall: 0x4a0d12,
    wallOpacity: 0.18,
    grid: 0x8b0f16,
    edge: 0x000000,
    glow: 0.18,
    ambient: { color: 0x424a6a, strength: 0.4 },
    hemi: { sky: 0x5a6898, ground: 0x24140f, strength: 0.48 },
    sun: { color: 0xb0c0ff, strength: 0.8 },
    sunPosition: [-14, 13, -10],
    shadowReach: 15,
    marker: { fill: 0x2a9ae8, edge: 0x66c4ff },
    bloom: { strength: 0.75, radius: 0.5, threshold: 0.55 },
    fx: { dust: 0x7a5a5a, beam: 0xff1a1a, shape: 'glow', colors: [0xff2a10, 0xff7a18, 0x8b0f16], scale: 0.35, life: 1.5, gravity: -1.5, drag: 1, additive: true },
    blocks: [0xb5121b, 0x7d1f5c, 0xc9c2a8, 0x4f6b2a, 0x5a5f78, 0x8c3b0c, 0xd94a38],
  },
};
