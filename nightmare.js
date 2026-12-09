// Nightmare world: stormy graveyard.
//
// The Nightmare world: an old graveyard on a stormy night.
// Cold moonlight breaks through heavy clouds. Weathered gravestones lean in wet
// earth, a chapel glows from inside, a crypt leaks a sickly light, iron fences
// rust, dead trees claw at the sky, rain falls, mist creeps over the ground,
// and lightning bolts split the sky with thunder rolling after them.

function buildNightmare(half, base) {
  const { root, random, between, pick, animate, tall, mesh, group, spot, stars, lightning } = base;
  const k = World.kit(base);
  const { smooth, fbm, distanceToLine, contact, lumpy, scatter, pbr, surface, cardPicture, trunkShape } = k;
  const polar = (angle, r) => [Math.cos(angle) * r, Math.sin(angle) * r];
  const G = half + 14;    // the graveyard fence
  const R = 80;
  const moonDir = new THREE.Vector3(-14, 13, -10).normalize();  // same place as the theme's moon light

  // ---------- Sky ----------

  const skyDome = k.sky({
    top: 0x05060c, horizon: 0x1c2030, bottom: 0x07080c, sun: moonDir.toArray(), sunColor: 0xa8b8e0, sunSize: 0.0001, haze: 0.35, band: 0.3,
    clouds: 0.85, cloudColor: 0x3a4258, cloudShade: 0x0a0c14, cloudScale: 1.4, flashColor: 0xb8c4ff,
  });
  stars(0x8a90a8, 140, 0.45);
  k.environment({ top: 0x101420, horizon: 0x2a3040, bottom: 0x0a0a0e, sun: moonDir.toArray(), sunColor: 0x9aaad0, strength: 1.5 });

  // ---------- Painted surfaces ----------

  const stonePic = surface({ size: 256, cells: 5, shade(n, m) {
    const v = 95 + n * 75 + m * 25, stain = smooth(0.55, 0.3, n) * 0.45, lichen = smooth(0.74, 0.86, m);
    return [v * (1 - stain) * (1 - lichen * 0.2), v * (1 - stain * 0.95) * (1 - lichen * 0.05), v * (1 - stain * 0.85) * (1 - lichen * 0.35), n * 0.65 + m * 0.35];
  } });
  const brickPic = surface({ size: 256, cells: 6, repeat: [2, 2], shade(n, m, x, y) {
    const row = Math.floor(y / 32), mortarY = y % 32 < 3, mortarX = (x + (row % 2) * 32) % 64 < 3;
    const mortar = mortarY || mortarX;
    const v = mortar ? 45 + n * 20 : 80 + n * 60 + m * 25 - (row * 37 % 5) * 6;
    return [v, v * 0.97, v * 1.02, mortar ? 0.1 : 0.6 + n * 0.4];
  } });
  const barkPic = surface({ size: 128, cells: 3, stretchX: 5, stretchY: 0.6, repeat: [2, 2], shade(n, m) {
    const crack = smooth(0.4, 0.28, n), v = (50 + n * 50 + m * 15) * (1 - crack * 0.7);
    return [v, v * 0.92, v * 0.9, n * 0.8 + m * 0.2];
  } });
  const soilPic = surface({ size: 256, cells: 8, shade(n, m) {
    const v = 0.65 + 0.35 * (n * 0.6 + m * 0.4);
    return [255 * v, 250 * v, 245 * v, n * 0.5 + m * 0.5];
  } });
  const slatePic = surface({ size: 128, cells: 4, repeat: [3, 3], shade(n, m, x, y) {
    const edge = y % 16 < 2 || (x + Math.floor(y / 16) * 11) % 22 < 2;
    const v = edge ? 18 : 38 + n * 30;
    return [v, v * 1.02, v * 1.1, edge ? 0 : 0.6 + n * 0.4];
  } });

  const stoneOf = (pic, color = 0xffffff, rough = 0.9) => pbr(color, { map: pic.map, bumpMap: pic.bump, bumpScale: 0.08, roughness: rough, env: 0.7 });
  const graveStones = [0xffffff, 0xd8d4e0, 0xc4bcb0, 0xa8a8b4].map(c => stoneOf(stonePic, c));
  const wallStone = stoneOf(brickPic, 0xb8b4c0), slate = stoneOf(slatePic, 0xffffff, 0.55);
  const deadWood = pbr(0xffffff, { map: barkPic.map, bumpMap: barkPic.bump, bumpScale: 0.08, roughness: 0.95, env: 0.5 });
  const iron = pbr(0x2a2626, { roughness: 0.55, metalness: 0.85, env: 1.2 });
  const rust = pbr(0x4a2a1c, { roughness: 0.8, metalness: 0.5, env: 0.8 });

  // ---------- Layout ----------

  const chapelAt = polar(-1.95, half + 12);
  const cryptAt = polar(-0.85, half + 9.5);
  const gateAngle = 1.2;
  const path = [polar(gateAngle, half + 2.7), polar(gateAngle + 0.05, G + 6)];
  const chapelPath = [polar(-1.95, half + 2.7), polar(-1.95, half + 9.6)];
  const paths = [path, chapelPath];
  const pathDistance = (x, z) => Math.min(...paths.map(p => distanceToLine(x, z, p)));

  // where graves go (decided first, so the ground can rise into a mound in front of each)
  const keepOut = [[chapelAt, 4.4], [cryptAt, 2.8]];
  function free(x, z, gap = 0.4) {
    const r = Math.hypot(x, z);
    if (r < half + 2.6 + gap) return false;
    if (pathDistance(x, z) < 1 + gap) return false;
    return keepOut.every(([[cx, cz], d]) => Math.hypot(x - cx, z - cz) > d + gap);
  }
  const graves = [];
  for (let i = 0; i < 400 && graves.length < 38; i++) {
    const [x, z] = spot(half + 3.6, G - 1.2);
    if (!free(x, z, 0.3) || graves.some(([gx, gz]) => Math.hypot(gx - x, gz - z) < 1.7)) continue;
    const facing = Math.atan2(-x, -z) + between(-0.25, 0.25); // most graves face the pit
    graves.push([x, z, facing]);
  }
  const moundAt = ([x, z, facing]) => [x + Math.sin(facing) * 0.75, z + Math.cos(facing) * 0.75];

  // puddles where the rain gathers
  const puddles = [];
  for (let i = 0; i < 40 && puddles.length < 9; i++) {
    const [x, z] = spot(half + 3, G - 1);
    if (free(x, z, 0.6) && graves.every(([gx, gz]) => Math.hypot(gx - x, gz - z) > 1.6)) puddles.push([x, z, between(0.6, 1.2)]);
  }

  function height(x, z) {
    const r = Math.hypot(x, z);
    let h = smooth(half + 2.5, half + 5, r) * 0.25 * fbm(x * 0.3, z * 0.3);
    h += smooth(G, G + 18, r) * (0.5 + 2.5 * (fbm(x * 0.05 + 4, z * 0.05 - 3) + 1) / 2);
    for (const g of graves) {
      const [mx, mz] = moundAt(g);
      const d = Math.hypot(x - mx, z - mz);
      if (d < 0.9) h += 0.22 * smooth(0.9, 0.2, d);
    }
    for (const [px, pz, pr] of puddles) h -= 0.12 * smooth(pr + 0.3, pr * 0.5, Math.hypot(x - px, z - pz));
    h *= 1 - 0.7 * smooth(1.2, 0.4, pathDistance(x, z));
    return h - 0.06;
  }

  const soil = new THREE.Color(0x3a3430), soilLight = new THREE.Color(0x4e463c), deadGrass = new THREE.Color(0x5a5440);
  const mound = new THREE.Color(0x2a2420), far = new THREE.Color(0x1a1a1c), mud = new THREE.Color(0x221e1c);
  k.ground({
    radius: R, rings: 80, sectors: 200, height, uvScale: 0.35,
    material: pbr(0xffffff, { vertexColors: true, map: soilPic.map, bumpMap: soilPic.bump, bumpScale: 0.06, roughness: 0.85, env: 0.6 }),
    paint(x, z) {
      const r = Math.hypot(x, z);
      const n = (fbm(x * 0.3, z * 0.3, 2) + 1) / 2;
      const c = soil.clone().lerp(soilLight, n);
      c.lerp(deadGrass, smooth(0.5, 0.72, (fbm(x * 0.15 + 5, z * 0.15, 2) + 1) / 2) * 0.8);
      for (const g of graves) {
        const [mx, mz] = moundAt(g);
        if (Math.hypot(x - mx, z - mz) < 0.85) c.lerp(mound, 0.7);
      }
      for (const [px, pz, pr] of puddles) c.lerp(mud, smooth(pr + 0.5, pr, Math.hypot(x - px, z - pz)));
      c.lerp(mud, smooth(1.1, 0.5, pathDistance(x, z)) * 0.5);
      c.lerp(far, smooth(G + 3, G + 25, r));
      return c;
    },
  });
  const standOn = (object, x, z) => object.position.set(x, height(x, z) - 0.05, z);

  // Raindrops hitting a puddle: little rings that spread and fade, drawn in a shader.
  const rippleMaterial = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { time: { value: 0 }, flash: { value: 0 }, radius: { value: 1 } },
    vertexShader: 'varying vec2 vPos; void main() { vPos = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float time; uniform float flash; uniform float radius;
      varying vec2 vPos;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec2 cell = floor(vPos * 3.0);
        float light = 0.0;
        for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
          vec2 c = cell + vec2(float(i), float(j));
          float seed = hash(c);
          float t = fract(time * (0.6 + seed * 0.5) + seed * 7.0);
          vec2 center = (c + 0.2 + 0.6 * vec2(hash(c + 3.1), hash(c + 7.7))) / 3.0;
          float d = length(vPos - center);
          float ring = smoothstep(0.02, 0.0, abs(d - t * 0.3)) * (1.0 - t);
          light += ring;
        }
        float edge = smoothstep(1.0, 0.8, length(vPos) / radius);
        gl_FragColor = vec4(vec3(0.55, 0.62, 0.8) * (0.5 + flash), light * 0.35 * edge);
      }`,
  });
  function rippleSheet(r) {
    const m = rippleMaterial.clone();
    m.uniforms.radius.value = r;
    const sheet = new THREE.Mesh(new THREE.CircleGeometry(r, 24), m);
    sheet.position.z = 0.01;
    ripples.push(m);
    return sheet;
  }
  const ripples = [];

  // rain puddles: dark, still water that mirrors the sky
  const puddleLook = pbr(0x0c0e12, { roughness: 0.04, metalness: 0.2, env: 2.2 });
  for (const [x, z, r] of puddles) {
    const p = mesh(new THREE.CircleGeometry(r, 24), puddleLook, x, height(x, z) + 0.05, z);
    p.rotation.x = -Math.PI / 2;
    p.scale.y = between(0.6, 0.9);
    p.rotation.z = random() * 6;
    p.add(rippleSheet(r));
  }

  // flagstones along the paths and around the pit
  const flag = lumpy(0.42, 0.15, 2, 0.22);
  const flagSpots = [];
  for (const p of paths) {
    const [ax, az] = p[0], [bx, bz] = p[1];
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.95);
    for (let i = 0; i <= n; i++) flagSpots.push([ax + (bx - ax) * i / n + between(-0.15, 0.15), az + (bz - az) * i / n + between(-0.15, 0.15)]);
  }
  for (let i = 0; i < 34; i++) flagSpots.push(polar(i / 34 * Math.PI * 2, half * 1.42 + 0.65));
  scatter(flag, stoneOf(stonePic, 0xffffff, 0.6), flagSpots.length, (d, i) => {
    const [x, z] = flagSpots[i];
    d.position.set(x, height(x, z) + 0.03, z);
    d.rotation.y = random() * 6;
    d.scale.set(between(0.9, 1.2), 1, between(0.8, 1.1));
    return pick([0x8a8890, 0x7a7680, 0x9a96a0]);
  });

  // dead grass in tufts
  const blades = [];
  for (let i = 0; i < 9000; i++) {
    const [x, z] = spot(half + 2.4, G + 6);
    if (!free(x, z, -0.2)) continue;
    if ((fbm(x * 0.35 + 2, z * 0.35, 2) + 1) / 2 < 0.45) continue;
    blades.push([x, height(x, z) - 0.03, z, between(0.5, 1.3)]);
  }
  k.grass(blades, { base: 0x2a2620, tip: 0x8a8068, height: 0.42, width: 0.06, wind: 1.4 });

  // ---------- Graves ----------

  // Shapes are chipped a little, so the stones look old.
  function weathered(geometry, amount = 0.025) {
    const p = geometry.attributes.position, ox = random() * 9;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const n = Math.sin(x * 7 + ox) * Math.sin(y * 9 + ox) * Math.sin(z * 11 + ox);
      p.setXYZ(i, x * (1 + n * amount), y + n * amount * 0.5, z);
    }
    geometry.computeVertexNormals();
    return geometry;
  }
  // Box-like faces get picture coordinates from their position, so the stone picture fits every side.
  function wrapFromPosition(geometry, scale = 0.8) {
    const p = geometry.attributes.position, n = geometry.attributes.normal, uv = [];
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
      const [u, v] = ax > 0.6 ? [p.getZ(i), p.getY(i)] : ay > 0.6 ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)];
      uv.push(u * scale, v * scale);
    }
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return geometry;
  }
  const extrude = (shape, depth = 0.16) => {
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 2, curveSegments: 14 });
    g.translate(0, 0, -depth / 2);
    return wrapFromPosition(weathered(g));
  };
  const archShape = new THREE.Shape();
  archShape.moveTo(-0.4, 0); archShape.lineTo(0.4, 0); archShape.lineTo(0.4, 0.75);
  archShape.absarc(0, 0.75, 0.4, 0, Math.PI, false); archShape.lineTo(-0.4, 0);
  const shoulderShape = new THREE.Shape();
  shoulderShape.moveTo(-0.45, 0); shoulderShape.lineTo(0.45, 0); shoulderShape.lineTo(0.45, 0.8);
  shoulderShape.quadraticCurveTo(0.45, 0.95, 0.25, 0.95); shoulderShape.quadraticCurveTo(0, 1.25, -0.25, 0.95);
  shoulderShape.quadraticCurveTo(-0.45, 0.95, -0.45, 0.8); shoulderShape.lineTo(-0.45, 0);
  const brokenShape = new THREE.Shape();              // a stone with its top snapped off
  brokenShape.moveTo(-0.4, 0); brokenShape.lineTo(0.4, 0); brokenShape.lineTo(0.4, 0.55);
  brokenShape.lineTo(0.22, 0.68); brokenShape.lineTo(0.1, 0.5); brokenShape.lineTo(-0.08, 0.74);
  brokenShape.lineTo(-0.25, 0.58); brokenShape.lineTo(-0.4, 0.66); brokenShape.lineTo(-0.4, 0);
  const shapes = [extrude(archShape), extrude(shoulderShape), extrude(brokenShape, 0.14)];
  const crossPost = wrapFromPosition(weathered(new THREE.BoxGeometry(0.16, 1.35, 0.16, 2, 6, 2)));
  const crossBeam = wrapFromPosition(weathered(new THREE.BoxGeometry(0.7, 0.16, 0.16, 6, 2, 2)));
  const obelisk = wrapFromPosition(new THREE.CylinderGeometry(0.16, 0.26, 1.7, 4, 4));
  const plinth = wrapFromPosition(weathered(new THREE.BoxGeometry(0.9, 0.18, 0.5, 4, 2, 2)));
  const slab = wrapFromPosition(weathered(new THREE.BoxGeometry(0.75, 0.12, 1.6, 4, 2, 6), 0.02));
  const candleFlames = [];
  const wax = pbr(0xe8dcc0, { roughness: 0.5, env: 0.3 });
  for (const g of graves) {
    const [x, z, facing] = g;
    const grave = group();
    standOn(grave, x, z);
    grave.rotation.set(between(-0.15, 0.15), facing, between(-0.18, 0.18));
    const stone = pick(graveStones), kind = random();
    const parts = [];
    if (kind < 0.62) parts.push(mesh(pick(shapes), stone, 0, 0.03, 0, grave));
    else if (kind < 0.82) {
      parts.push(mesh(crossPost, stone, 0, 0.7, 0, grave), mesh(crossBeam, stone, 0, 1.0, 0, grave));
      if (random() < 0.3) parts[0].parent.rotation.z += 0.25;   // a cross that has started to fall
    } else {
      parts.push(mesh(plinth, stone, 0, 0.09, 0, grave), mesh(obelisk, stone, 0, 1.03, 0, grave));
      parts[1].rotation.y = Math.PI / 4;
    }
    if (random() < 0.3) parts.push(mesh(slab, stone, 0, 0.08, 0.95, grave));      // a flat stone over the grave
    parts.forEach(p => { p.castShadow = true; p.receiveShadow = true; });
    grave.scale.setScalar(between(0.85, 1.2));
    if (random() < 0.25) {
      const side = random() < 0.5 ? -0.35 : 0.35, length = between(0.1, 0.22);
      mesh(new THREE.CylinderGeometry(0.035, 0.04, length, 8), wax, side, length / 2, 0.3, grave);
      const flame = k.dot(0xffa040, 0.45, side, length + 0.08, 0.3, 0.9, grave);
      candleFlames.push([flame, random() * 9]);
    }
    contact(x, height(x, z), z, 1.6, 0.45);
  }
  animate(() => {
    const t = k.now();
    for (const [flame, phase] of candleFlames) flame.material.opacity = 0.65 + 0.3 * Math.sin(t * 13 + phase) * Math.sin(t * 5.3 + phase);
  });

  // ---------- The chapel ----------

  const chapel = group();
  standOn(chapel, ...chapelAt);
  chapel.rotation.set(0, Math.atan2(-chapelAt[0], -chapelAt[1]), 0.03);
  const block = (w, h, d, x, y, z, material = wallStone) => {
    const b = mesh(wrapFromPosition(new THREE.BoxGeometry(w, h, d), 0.5), material, x, y, z, chapel);
    b.castShadow = b.receiveShadow = true;
    return b;
  };
  block(3.2, 2.8, 5, 0, 1.4, -1);
  for (const z of [-3.4, -1.8, -0.2, 1.3]) for (const side of [-1, 1]) block(0.35, 2.2, 0.4, side * 1.7, 1.1, z);   // buttresses
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-1.95, 0); roofShape.lineTo(0, 2.1); roofShape.lineTo(1.95, 0); roofShape.lineTo(-1.95, 0);
  const roof = mesh(wrapFromPosition(new THREE.ExtrudeGeometry(roofShape, { depth: 5.4, bevelEnabled: false }), 0.6), slate, 0, 2.8, -3.7, chapel);
  roof.castShadow = true;
  block(1.6, 5.6, 1.6, 0, 2.8, 2.1);
  const spire = mesh(new THREE.ConeGeometry(1.25, 3.4, 4, 3), slate, 0, 7.3, 2.1, chapel);
  spire.rotation.y = Math.PI / 4;
  spire.castShadow = true;
  mesh(new THREE.BoxGeometry(0.1, 1.1, 0.1), iron, 0, 9.5, 2.1, chapel);
  mesh(new THREE.BoxGeometry(0.55, 0.1, 0.1), iron, 0, 9.65, 2.1, chapel);
  const windowShape = new THREE.Shape();
  windowShape.moveTo(-0.28, 0); windowShape.lineTo(0.28, 0); windowShape.lineTo(0.28, 0.6);
  windowShape.quadraticCurveTo(0.28, 0.95, 0, 1.15); windowShape.quadraticCurveTo(-0.28, 0.95, -0.28, 0.6); windowShape.lineTo(-0.28, 0);
  const windowPane = new THREE.ShapeGeometry(windowShape, 8);
  // stained glass lit from inside by candles
  const glassPicture = cardPicture(64, (g, s) => {
    for (let y = 0; y < s; y += 8) for (let x = 0; x < s; x += 8) {
      g.fillStyle = pick(['#ffb050', '#ff7a30', '#e8c060', '#c84a2a', '#ffd080']);
      g.fillRect(x, y, 8, 8);
    }
    g.strokeStyle = '#1a1008';
    g.lineWidth = 2;
    for (let i = 0; i <= s; i += 8) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.stroke();
      g.beginPath(); g.moveTo(0, i); g.lineTo(s, i); g.stroke();
    }
  });
  const glowWindow = new THREE.MeshBasicMaterial({ map: glassPicture, color: 0xffffff, side: THREE.DoubleSide });
  for (const z of [-2.6, -1, 0.6]) {
    for (const side of [-1, 1]) {
      const w = mesh(windowPane, glowWindow, side * 1.61, 0.9, z, chapel);
      w.rotation.y = side * Math.PI / 2;
      k.dot(0xff7a2a, 2.2, side * 2.0, 1.4, z, 0.25, chapel);
    }
  }
  const towerWindow = mesh(windowPane, glowWindow, 0, 3.6, 2.91, chapel);
  towerWindow.scale.setScalar(1.2);
  const door = mesh(new THREE.ShapeGeometry(windowShape, 8), pbr(0x2a1810, { roughness: 0.8 }), 0, 0, 2.92, chapel);
  door.scale.set(2, 1.5, 1);
  const chapelLight = new THREE.PointLight(0xff8a40, 1.4, 9, 1.8);
  chapelLight.position.set(0, 1.6, 4.2);
  if (QUALITY.extraLights) chapel.add(chapelLight);
  animate(() => {
    const t = k.now(), f = 0.85 + 0.1 * Math.sin(t * 9) * Math.sin(t * 3.1);
    glowWindow.color.setScalar(f);
    chapelLight.intensity = 1.3 * f;
  });
  contact(chapelAt[0], height(...chapelAt), chapelAt[1], 7.5, 0.45);
  tall.push(chapel);

  // ---------- The crypt ----------

  const crypt = group();
  standOn(crypt, ...cryptAt);
  crypt.rotation.y = Math.atan2(-cryptAt[0], -cryptAt[1]);
  const marble = stoneOf(stonePic, 0xd0ccd8, 0.7);
  const piece = (geometry, x, y, z, material = marble) => {
    const m = mesh(wrapFromPosition(geometry, 0.6), material, x, y, z, crypt);
    m.castShadow = m.receiveShadow = true;
    return m;
  };
  piece(new THREE.BoxGeometry(2.6, 0.3, 3), 0, 0.15, 0);
  piece(new THREE.BoxGeometry(2.1, 1.9, 2.4), 0, 1.25, -0.2);
  for (const side of [-0.85, 0.85]) piece(new THREE.CylinderGeometry(0.13, 0.15, 1.9, 14), side, 1.25, 1.2);
  const pediment = new THREE.Shape();
  pediment.moveTo(-1.25, 0); pediment.lineTo(0, 0.7); pediment.lineTo(1.25, 0); pediment.lineTo(-1.25, 0);
  piece(new THREE.ExtrudeGeometry(pediment, { depth: 2.9, bevelEnabled: false }), 0, 2.2, -1.5, slate);
  piece(new THREE.BoxGeometry(2.5, 0.12, 2.9), 0, 2.2, 0);
  const cryptDoor = mesh(new THREE.BoxGeometry(0.8, 1.3, 0.05), new THREE.MeshBasicMaterial({ color: 0x6aff9a }), 0, 0.95, 1.0, crypt);
  for (let i = -3; i <= 3; i++) mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.3, 5), rust, i * 0.11, 0.95, 1.05, crypt);
  const cryptGlow = k.dot(0x5aff8a, 3.2, 0, 1, 1.4, 0.25, crypt);
  const cryptLight = new THREE.PointLight(0x4aff7a, 0.9, 6, 2);
  cryptLight.position.set(0, 1, 1.8);
  if (QUALITY.extraLights) crypt.add(cryptLight);
  animate(() => {
    const pulse = Math.sin(k.now() * 1.7);
    cryptGlow.material.opacity = 0.2 + 0.1 * pulse;
    cryptLight.intensity = 0.8 + 0.25 * pulse;
    cryptDoor.material.color.setRGB(0.35 + 0.08 * pulse, 1, 0.55);
  });
  contact(cryptAt[0], height(...cryptAt), cryptAt[1], 5, 0.45);
  tall.push(crypt);

  // ---------- The iron fence and gate ----------

  const bar = new THREE.CylinderGeometry(0.03, 0.03, 1.4, 6);
  bar.translate(0, 0.7, 0);
  const spike = new THREE.ConeGeometry(0.06, 0.22, 6);
  const gap = 0.12;
  const barSpots = [];
  for (let i = 0; i < 260; i++) {
    const a = i / 260 * Math.PI * 2;
    const off = Math.abs(((a - gateAngle + Math.PI) % (Math.PI * 2)) - Math.PI);
    if (off < gap) continue;
    if (random() < 0.04) continue;                       // a few bars are missing
    barSpots.push(polar(a, G));
  }
  scatter(bar, iron, barSpots.length, (d, i) => {
    const [x, z] = barSpots[i];
    d.position.set(x, height(x, z) - 0.05, z);
    d.rotation.z = Math.sin(i * 0.7) * 0.05;
    return pick([0xffffff, 0xc89080, 0xffffff]);
  });
  scatter(spike, iron, barSpots.length, (d, i) => {
    const [x, z] = barSpots[i];
    d.position.set(x, height(x, z) + 1.45, z);
  });
  for (const y of [0.35, 1.15]) {
    const rail = mesh(new THREE.TorusGeometry(G, 0.03, 5, 260, Math.PI * 2 - gap * 2), rust, 0, y + 0.2, 0);
    rail.rotation.set(Math.PI / 2, 0, gateAngle + gap);
  }
  const lampSpots = [];
  for (const side of [-1, 1]) {
    const [x, z] = polar(gateAngle + side * (gap + 0.04), G);
    const pillar = mesh(wrapFromPosition(new THREE.BoxGeometry(0.55, 2.2, 0.55), 0.5), wallStone, x, height(x, z) + 1.05, z);
    pillar.castShadow = true;
    mesh(new THREE.BoxGeometry(0.7, 0.15, 0.7), marble, x, height(x, z) + 2.22, z);
    lampSpots.push([x, height(x, z) + 2.5, z]);
  }

  // ---------- Lanterns along the paths ----------

  const lanternGlass = new THREE.MeshBasicMaterial({ color: 0xffb060 });
  for (const p of paths) {
    const [ax, az] = p[0], [bx, bz] = p[1];
    for (let i = 1; i < 4; i++) {
      const t = i / 4;
      const nx = -(bz - az), nz = bx - ax, nl = Math.hypot(nx, nz);
      const side = i % 2 ? 1 : -1;
      const x = ax + (bx - ax) * t + nx / nl * side * 1.1, z = az + (bz - az) * t + nz / nl * side * 1.1;
      if (Math.hypot(x, z) > G - 0.5) continue;
      const lantern = group();
      standOn(lantern, x, z);
      mesh(new THREE.CylinderGeometry(0.04, 0.06, 1.8, 8), iron, 0, 0.9, 0, lantern).castShadow = true;
      mesh(new THREE.BoxGeometry(0.3, 0.04, 0.3), iron, 0, 1.76, 0, lantern);
      mesh(new THREE.BoxGeometry(0.22, 0.3, 0.22), lanternGlass, 0, 1.95, 0, lantern);
      for (const [cx, cz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) mesh(new THREE.BoxGeometry(0.03, 0.34, 0.03), iron, cx * 0.12, 1.95, cz * 0.12, lantern);
      mesh(new THREE.ConeGeometry(0.22, 0.2, 4), iron, 0, 2.2, 0, lantern).rotation.y = Math.PI / 4;
      lampSpots.push([x, height(x, z) + 1.95, z]);
      contact(x, height(x, z), z, 3, 0.25);
      tall.push(lantern);
    }
  }
  const lampGlows = lampSpots.map(([x, y, z]) => [k.dot(0xff9a40, 2.0, x, y, z, 0.4), random() * 9]);
  animate(() => {
    const t = k.now();
    for (const [glow, phase] of lampGlows) glow.material.opacity = 0.35 + 0.12 * Math.sin(t * 9 + phase) * Math.sin(t * 4.1 + phase);
  });

  // ---------- Atmospheric light ----------

  // A soft pool of light lying on the ground, under a lamp, candle or window.
  const poolPicture = cardPicture(128, (g, s) => {
    const fade = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    fade.addColorStop(0, 'rgba(255,255,255,1)');
    fade.addColorStop(0.35, 'rgba(255,255,255,0.45)');
    fade.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, s, s);
  });
  const poolShape = new THREE.PlaneGeometry(1, 1);
  poolShape.rotateX(-Math.PI / 2);
  function pool(color, x, z, size, opacity) {
    const material = new THREE.MeshBasicMaterial({
      map: poolPicture, color, transparent: true, opacity, depthWrite: false,
      blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2,
    });
    const m = mesh(poolShape, material, x, height(x, z) + 0.06, z);
    m.scale.set(size, 1, size);
    return m;
  }
  const lampPools = lampSpots.map(([x, , z]) => [pool(0xff8a30, x, z, 4.5, 0.45), random() * 9]);

  // The lamps nearest the pit really light up the blocks: warm against the cold moon.
  // (fewer on lower Graphics settings: every light makes every surface cost more to draw)
  const nearest = [...lampSpots].sort((a, b) => Math.hypot(a[0], a[2]) - Math.hypot(b[0], b[2])).slice(0, QUALITY.lamps);
  const lampLights = nearest.map(([x, y, z]) => {
    const light = new THREE.PointLight(0xff9a50, 1.3, 11, 1.6);
    light.position.set(x, y, z);
    root.add(light);
    return [light, random() * 9];
  });

  // A cold light from the moon's side hangs over the pit, so the blocks stay easy to read.
  const pitLight = new THREE.SpotLight(0xb4c4ff, 0.75, 60, 0.42, 0.9, 1);
  pitLight.position.copy(moonDir).multiplyScalar(26).setY(24);
  pitLight.target.position.set(0, 1.5, 0);
  root.add(pitLight, pitLight.target);
  // and a faint warm glow from below and behind, like a fire somewhere in the graveyard
  const emberLight = new THREE.PointLight(0xff6a30, 0.7, 30, 1.2);
  emberLight.position.set(-moonDir.x * 12, 1.2, -moonDir.z * 12);
  if (QUALITY.extraLights) root.add(emberLight);

  // Light spilling out of the chapel windows and the crypt door.
  const chapelPool = pool(0xff9a40, chapelAt[0] * 0.86, chapelAt[1] * 0.86, 7, 0.28);
  const cryptPool = pool(0x5aff8a, cryptAt[0] * 0.9, cryptAt[1] * 0.9, 5, 0.22);

  // Moonbeams slanting down through the clouds and fog.
  const beams = [];
  for (let i = 0; i < 6; i++) {
    const [x, z] = spot(half + 3, half + 16);
    const beam = k.ray(0x8ea0d8, x, 16 + random() * 4, z, between(1.2, 2.6), between(20, 26), 0.32,
      Math.atan2(moonDir.z, moonDir.x) + Math.PI / 2, between(0.035, 0.06));
    beams.push([beam, random() * 9]);
  }

  animate(() => {
    const t = k.now();
    for (const [p, phase] of lampPools) p.material.opacity = 0.42 + 0.08 * Math.sin(t * 9 + phase) * Math.sin(t * 4.1 + phase);
    for (const [light, phase] of lampLights) light.intensity = 1.25 + 0.2 * Math.sin(t * 9 + phase) * Math.sin(t * 4.1 + phase);
    chapelPool.material.opacity = 0.38 + 0.06 * Math.sin(t * 7) * Math.sin(t * 3.3);
    cryptPool.material.opacity = 0.3 + 0.08 * (0.5 + 0.5 * Math.sin(t * 1.3));
    emberLight.intensity = 0.65 + 0.12 * Math.sin(t * 5) * Math.sin(t * 2.3);
    for (const [beam, phase] of beams) { // beams fade in and out as clouds drift past
      const o = 0.025 + 0.035 * (0.5 + 0.5 * Math.sin(t * 0.25 + phase));
      beam.children[0].material.opacity = o;
    }
  });

  // ---------- Dead trees ----------

  const up = new THREE.Vector3(0, 1, 0);
  const limbs = [trunkShape(1, 1, 0.6, 0.25, 0.1, 7), trunkShape(1, 1, 0.55, 0.35, 0.12, 7), trunkShape(1, 1, 0.6, 0.15, 0.08, 7)];
  function branch(parent, length, thickness, depth, shadow) {
    const piece = mesh(pick(limbs), deadWood, 0, 0, 0, parent);
    piece.scale.set(thickness, length, thickness);
    piece.castShadow = shadow;
    if (depth === 0) return;
    const count = depth > 2 ? 2 + (random() < 0.5 ? 1 : 0) : 2;
    for (let i = 0; i < count; i++) {
      const joint = group(0, length * between(0.55, 0.95), 0, parent);
      joint.rotation.set(between(-1, 1), random() * 7, between(-1, 1));
      branch(joint, length * between(0.6, 0.75), thickness * 0.55, depth - 1, shadow);
    }
  }
  for (let i = 0; i < 30; i++) {
    const near = i < 9;
    const [x, z] = near ? spot(half + 5, G - 1) : spot(G + 2, 55);
    if (near && !free(x, z, 0.8)) continue;
    const tree = group();
    standOn(tree, x, z);
    tree.rotation.set(between(-0.1, 0.1), 0, between(-0.1, 0.1));
    branch(tree, between(1.8, 2.8), 0.3, near ? 4 : 3, near);
    tree.scale.setScalar(near ? 1 : between(1.2, 1.8));
    if (near) contact(x, height(x, z), z, 3, 0.4);
    tall.push(tree);
  }

  // ---------- Jack-o'-lanterns, rotting in the rain ----------

  const pumpkinShape = new THREE.SphereGeometry(0.45, 32, 18);
  const pp = pumpkinShape.attributes.position;
  for (let i = 0; i < pp.count; i++) {
    const a = Math.atan2(pp.getZ(i), pp.getX(i));
    const ribs = 1 - 0.06 * Math.pow(Math.abs(Math.cos(a * 5)), 6);
    pp.setXYZ(i, pp.getX(i) * ribs, pp.getY(i) * 0.72, pp.getZ(i) * ribs);
  }
  pumpkinShape.computeVertexNormals();
  const pumpkinSkin = pbr(0xb85a14, { roughness: 0.55, env: 0.5, emissive: 0x200800 });
  const fire = new THREE.MeshBasicMaterial({ color: 0xffb030 });
  const eye = new THREE.ConeGeometry(0.1, 0.16, 3);
  for (let i = 0; i < 6; i++) {
    const [x, z] = spot(half * 1.42 + 1.5, half + 7);
    if (!free(x, z, 0.2)) continue;
    const pumpkin = group();
    standOn(pumpkin, x, z);
    pumpkin.position.y += 0.3;
    mesh(pumpkinShape, pumpkinSkin, 0, 0, 0, pumpkin).castShadow = true;
    mesh(new THREE.CylinderGeometry(0.04, 0.07, 0.2, 6), pbr(0x3a3a22), 0, 0.36, 0, pumpkin).rotation.z = 0.3;
    for (const side of [-0.15, 0.15]) mesh(eye, fire, side, 0.08, 0.42, pumpkin).rotation.x = -0.2;
    mesh(new THREE.BoxGeometry(0.36, 0.07, 0.05), fire, 0, -0.1, 0.41, pumpkin);
    pumpkin.rotation.y = Math.atan2(-x, -z);
    const light = k.dot(0xff7a18, 1.8, 0, 0, 0.3, 0.4, pumpkin);
    const glowPool = pool(0xff7a18, x, z, 2.4, 0.25);
    const phase = random() * 9;
    animate(() => {
      const flicker = Math.sin(k.now() * 11 + phase) * Math.sin(k.now() * 7);
      light.material.opacity = 0.3 + 0.15 * flicker;
      glowPool.material.opacity = 0.35 + 0.1 * flicker;
    });
    contact(x, height(x, z), z, 1.4, 0.45);
  }

  // ---------- Mist creeping over the ground ----------

  const fogPicture = cardPicture(256, (g) => {
    for (let i = 0; i < 70; i++) {
      const x = random() * 256, y = random() * 256, r = between(20, 60);
      for (const [dx, dy] of [[0, 0], [256, 0], [-256, 0], [0, 256], [0, -256]]) {
        const puff = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        puff.addColorStop(0, 'rgba(255,255,255,0.3)');
        puff.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = puff;
        g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
      }
    }
  });
  fogPicture.wrapS = fogPicture.wrapT = THREE.RepeatWrapping;
  [[0.3, 0.28, 0.02, 0.012], [0.75, 0.18, -0.015, 0.02], [1.4, 0.1, 0.01, -0.01]].forEach(([y, opacity, sx, sz]) => {
    const map = fogPicture.clone();
    map.needsUpdate = true;
    map.repeat.set(6, 6);
    const layer = mesh(new THREE.RingGeometry(half * 1.42 + 1.2, 60, 64, 4), new THREE.MeshBasicMaterial({
      map, color: 0x8a94aa, transparent: true, opacity, depthWrite: false,
    }), 0, y, 0);
    layer.rotation.x = -Math.PI / 2;
    layer.renderOrder = 3;
    animate(dt => { map.offset.x += dt * sx; map.offset.y += dt * sz; });
  });
  for (let i = 0; i < 22; i++) {
    const [x, z] = spot(half + 4, G + 10);
    const mist = k.dot(0x58607a, between(5, 9), x, 0.6, z, 0.12, root, false);
    const phase = random() * 9;
    animate(() => { mist.position.x = x + Math.sin(k.now() * 0.15 + phase) * 2.5; });
  }

  // ---------- Rain ----------

  const drops = [];
  for (let i = 0; i < 2600 * QUALITY.detail; i++) {
    const [x, z] = spot(half * 1.5 + 1.5, 34);
    const y = between(0, 22), length = between(0.35, 0.6);
    drops.push(x, y, z, x - 0.06, y + length, z);
  }
  const rainGeometry = new THREE.BufferGeometry();
  rainGeometry.setAttribute('position', new THREE.Float32BufferAttribute(drops, 3));
  const rain = new THREE.LineSegments(rainGeometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { time: { value: 0 }, flash: { value: 0 } },
    vertexShader: `
      uniform float time;
      varying float vFade;
      void main() {
        vec3 p = position;
        p.y = mod(p.y - time * 16.0, 22.0) - 1.0;
        vFade = smoothstep(-1.0, 2.0, p.y) * (1.0 - smoothstep(16.0, 21.0, p.y));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      uniform float flash;
      varying float vFade;
      void main() { gl_FragColor = vec4(vec3(0.62, 0.68, 0.8) + flash * 0.4, (0.16 + flash * 0.35) * vFade); }`,
  }));
  rain.frustumCulled = false;
  root.add(rain);

  // ---------- Eyes watching from the dark ----------

  for (let i = 0; i < 7; i++) {
    const [x, z] = spot(G + 2, G + 12);
    const pair = group(x, height(x, z) + between(0.5, 1.6), z);
    k.dot(0xff2010, 0.32, -0.16, 0, 0, 0.9, pair);
    k.dot(0xff2010, 0.32, 0.16, 0, 0, 0.9, pair);
    const phase = random() * 20;
    animate(() => {
      const t = k.now();
      pair.visible = (t + phase) % 6.3 > 0.18 && Math.sin(t * 0.25 + phase) > 0;
      pair.rotation.y = Math.atan2(camera.position.x - x, camera.position.z - z);
    });
  }

  // ---------- Bats ----------

  const batShape = new THREE.Shape();
  [[0, 0.08], [0.4, 0.25], [0.9, 0.1], [0.7, -0.02], [0.55, -0.18], [0.35, -0.05], [0.18, -0.2], [0, -0.1]]
    .forEach(([x, y], i) => i ? batShape.lineTo(x, y) : batShape.moveTo(x, y));
  const batWing = new THREE.ShapeGeometry(batShape);
  batWing.rotateX(-Math.PI / 2);
  const black = new THREE.MeshBasicMaterial({ color: 0x07070a, side: THREE.DoubleSide });
  for (let i = 0; i < 9; i++) {
    const bat = group();
    const left = mesh(batWing, black, 0, 0, 0, bat), right = mesh(batWing, black, 0, 0, 0, bat);
    right.scale.x = -1;
    mesh(new THREE.SphereGeometry(0.12, 8, 6), black, 0, 0, 0, bat);
    bat.scale.setScalar(0.8);
    const r = between(half + 5, half + 16), h = between(5, 12), phase = random() * 7, speed = between(0.35, 0.7);
    animate(() => {
      const t = k.now(), a = t * speed + phase;
      bat.position.set(Math.cos(a) * r, h + Math.sin(a * 3) * 0.9, Math.sin(a) * r);
      bat.rotation.y = -a;
      left.rotation.z = Math.sin(t * 14 + phase) * 0.8;
      right.rotation.z = -left.rotation.z;
    });
  }

  // ---------- The moon behind the clouds ----------

  const moonAt = moonDir.clone().multiplyScalar(200);
  const halo = k.dot(0x8a9ac8, 70, moonAt.x, moonAt.y, moonAt.z, 0.35);
  halo.material.fog = false;
  const moonPicture = cardPicture(256, (g) => {
    const fill = g.createRadialGradient(110, 100, 10, 128, 128, 128);
    fill.addColorStop(0, '#f4f6ff');
    fill.addColorStop(1, '#b8c0d8');
    g.fillStyle = fill;
    g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill();
    g.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 45; i++) {
      g.fillStyle = `rgba(90,96,120,${between(0.1, 0.3)})`;
      g.beginPath(); g.arc(random() * 256, random() * 256, between(4, 26), 0, 7); g.fill();
    }
  });
  const disc = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonPicture, fog: false, depthWrite: false }));
  disc.position.copy(moonAt).multiplyScalar(0.99);
  disc.scale.set(16, 16, 1);
  disc.renderOrder = -1;
  root.add(disc);

  // ---------- Lightning, with thunder ----------

  // A jagged line from the clouds to the ground, with smaller forks.
  function jagged(from, to, roughness, steps) {
    const points = [from.clone()];
    const side = new THREE.Vector3();
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      side.set(between(-1, 1), between(-0.3, 0.3), between(-1, 1)).multiplyScalar(roughness * Math.sin(t * Math.PI) + roughness * 0.3);
      points.push(from.clone().lerp(to, t).add(side));
    }
    points.push(to.clone());
    return points;
  }
  const boltCore = new THREE.MeshBasicMaterial({ color: 0xf4f0ff, transparent: true, fog: false });
  const boltGlow = new THREE.MeshBasicMaterial({ color: 0x8a9aff, transparent: true, opacity: 0.35, fog: false, depthWrite: false, blending: THREE.AdditiveBlending });
  const tubeOf = (points, radius) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.1), points.length * 3, radius, 5, false);
  function makeBolt() {
    const holder = group();
    const angle = random() * Math.PI * 2, distance = between(half + 18, half + 40);
    const ground = new THREE.Vector3(Math.cos(angle) * distance, 0, Math.sin(angle) * distance);
    ground.y = height(ground.x, ground.z);
    const top = ground.clone().add(new THREE.Vector3(between(-8, 8), 45, between(-8, 8)));
    const main = jagged(top, ground, 2.4, 22);
    const parts = [[main, 0.14]];
    for (let i = 0; i < 4; i++) {                                     // forks
      const at = Math.floor(between(3, main.length - 6));
      const start = main[at];
      const end = start.clone().add(new THREE.Vector3(between(-7, 7), -between(6, 14), between(-7, 7)));
      const fork = jagged(start, end, 1.4, 10);
      parts.push([fork, 0.06]);
      if (random() < 0.5) {
        const s2 = fork[Math.floor(between(2, 7))];
        parts.push([jagged(s2, s2.clone().add(new THREE.Vector3(between(-4, 4), -between(3, 7), between(-4, 4))), 0.8, 6), 0.035]);
      }
    }
    for (const [points, radius] of parts) {
      mesh(tubeOf(points, radius), boltCore, 0, 0, 0, holder);
      mesh(tubeOf(points, radius * 6), boltGlow, 0, 0, 0, holder);
    }
    const strikeGlow = k.dot(0xb0b8ff, 14, ground.x, ground.y + 1, ground.z, 0.6, holder);
    strikeGlow.material.fog = false;
    return { holder, ground };
  }

  // the flash lights the whole graveyard from the direction of the strike
  const flashLight = new THREE.DirectionalLight(0xc8d0ff, 0);
  root.add(flashLight, flashLight.target);
  let wait = 4, bolt = null, boltAge = 0, glowLevel = 0, thunderIn = -1;
  const flickers = [1, 0.25, 0.9, 0.1, 0.6, 0];                     // a real strike flickers a few times
  animate(dt => {
    wait -= dt;
    if (wait <= 0) {
      const sheet = random() < 0.3;                                  // sometimes only a flash inside the clouds
      wait = sheet ? between(3, 7) : between(7, 15);
      lightning();
      if (!sheet) {
        bolt = makeBolt();
        boltAge = 0;
        flashLight.position.copy(bolt.ground).setY(30);
        thunderIn = bolt.ground.length() / 60;                       // sound travels slower than light
      } else {
        glowLevel = 0.5;
        thunderIn = between(1, 2);
      }
    }
    if (thunderIn > 0 && (thunderIn -= dt) <= 0) Sound.thunder();
    let level = Math.max(0, glowLevel -= dt * 1.5);
    if (bolt) {
      boltAge += dt;
      const step = Math.floor(boltAge / 0.07);
      level = Math.max(level, flickers[Math.min(step, flickers.length - 1)]);
      bolt.holder.visible = level > 0.2;
      boltCore.opacity = level;
      if (step >= flickers.length) {
        bolt.holder.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isSprite) o.material.dispose(); });
        root.remove(bolt.holder);
        bolt = null;
      }
    }
    flashLight.intensity = level * 1.8;
    skyDome.material.uniforms.flash.value = level * 0.55;
    rain.material.uniforms.flash.value = level;
    rain.material.uniforms.time.value = k.now();
    for (const m of ripples) { m.uniforms.time.value = k.now(); m.uniforms.flash.value = level; }
  });

  k.finishShadows();
}
