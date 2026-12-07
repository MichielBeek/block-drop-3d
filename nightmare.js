// The Nightmare world: a haunted graveyard under a blood moon.
// A crooked chapel with glowing windows, a crypt, an iron fence with a gate,
// rows of graves with candles, dead trees, lanterns, jack-o'-lanterns,
// creeping ground fog, will-o'-wisps, bats, watching eyes and lightning.

function buildNightmare(half, base) {
  const { root, random, between, pick, animate, tall, mesh, group, spot, stars, lightning } = base;
  const k = World.kit(base);
  const { toon, smooth, fbm, distanceToLine, contact, lumpy, scatter } = k;
  const polar = (angle, r) => [Math.cos(angle) * r, Math.sin(angle) * r];
  const G = half + 14;    // the graveyard fence
  const R = 80;
  const MOON = 0xff5a48;
  const stoneLook = c => toon(c, { rim: MOON, rimStrength: 0.45 });

  const moonDir = new THREE.Vector3(-0.45, 0.38, -0.8).normalize();
  k.sky({ top: 0x07040e, horizon: 0x3c0f1f, bottom: 0x0a0508, sun: moonDir.toArray(), sunColor: 0xff4a32, sunSize: 0.0001, haze: 0.55 });
  stars(0xbba0a8, 260, 0.25);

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

  function height(x, z) {
    const r = Math.hypot(x, z);
    let h = smooth(half + 2.5, half + 5, r) * 0.25 * fbm(x * 0.3, z * 0.3);
    h += smooth(G, G + 18, r) * (0.5 + 2.5 * (fbm(x * 0.05 + 4, z * 0.05 - 3) + 1) / 2);
    for (const g of graves) {
      const [mx, mz] = moundAt(g);
      const d = Math.hypot(x - mx, z - mz);
      if (d < 0.9) h += 0.22 * smooth(0.9, 0.2, d);
    }
    h *= 1 - 0.7 * smooth(1.2, 0.4, pathDistance(x, z));
    return h - 0.06;
  }

  const soil = new THREE.Color(0x352529), soilLight = new THREE.Color(0x4a3438), deadGrass = new THREE.Color(0x4e4632);
  const mound = new THREE.Color(0x2a1b1f), far = new THREE.Color(0x221419);
  k.ground({
    radius: R, rings: 70, sectors: 180, height,
    material: toon(0xffffff, { vertexColors: true, rim: MOON, rimStrength: 0.12 }),
    paint(x, z, h) {
      const r = Math.hypot(x, z);
      const n = (fbm(x * 0.3, z * 0.3, 2) + 1) / 2;
      const c = soil.clone().lerp(soilLight, n);
      c.lerp(deadGrass, smooth(0.55, 0.75, (fbm(x * 0.15 + 5, z * 0.15, 2) + 1) / 2) * 0.8);
      for (const g of graves) {
        const [mx, mz] = moundAt(g);
        if (Math.hypot(x - mx, z - mz) < 0.85) c.lerp(mound, 0.7);
      }
      c.lerp(far, smooth(G + 3, G + 25, r));
      return c;
    },
  });
  const standOn = (object, x, z) => object.position.set(x, height(x, z) - 0.05, z);

  // flagstones along the paths and around the pit
  const flag = lumpy(0.42, 0.15, 1, 0.22);
  const flagSpots = [];
  for (const p of paths) {
    const [ax, az] = p[0], [bx, bz] = p[1];
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.95);
    for (let i = 0; i <= n; i++) flagSpots.push([ax + (bx - ax) * i / n + between(-0.15, 0.15), az + (bz - az) * i / n + between(-0.15, 0.15)]);
  }
  for (let i = 0; i < 34; i++) flagSpots.push(polar(i / 34 * Math.PI * 2, half * 1.42 + 0.65));
  scatter(flag, toon(0x5e5866, { rim: MOON, rimStrength: 0.2 }), flagSpots.length, (d, i) => {
    const [x, z] = flagSpots[i];
    d.position.set(x, height(x, z) + 0.03, z);
    d.rotation.y = random() * 6;
    d.scale.set(between(0.9, 1.2), 1, between(0.8, 1.1));
    return pick([0x5e5866, 0x534d5a, 0x6a6470]);
  });

  // ---------- Graves ----------

  const stones = [0x6f6976, 0x5c5664, 0x7a7270, 0x4f4a56].map(stoneLook);
  const archShape = new THREE.Shape();
  archShape.moveTo(-0.4, 0); archShape.lineTo(0.4, 0); archShape.lineTo(0.4, 0.75);
  archShape.absarc(0, 0.75, 0.4, 0, Math.PI, false); archShape.lineTo(-0.4, 0);
  const arch = new THREE.ExtrudeGeometry(archShape, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2, curveSegments: 12 });
  arch.translate(0, 0, -0.08);
  const shoulderShape = new THREE.Shape();
  shoulderShape.moveTo(-0.45, 0); shoulderShape.lineTo(0.45, 0); shoulderShape.lineTo(0.45, 0.8);
  shoulderShape.quadraticCurveTo(0.45, 0.95, 0.25, 0.95); shoulderShape.quadraticCurveTo(0, 1.25, -0.25, 0.95);
  shoulderShape.quadraticCurveTo(-0.45, 0.95, -0.45, 0.8); shoulderShape.lineTo(-0.45, 0);
  const shoulder = new THREE.ExtrudeGeometry(shoulderShape, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 });
  shoulder.translate(0, 0, -0.08);
  const post = new THREE.BoxGeometry(0.16, 1.35, 0.16), beam = new THREE.BoxGeometry(0.7, 0.16, 0.16);
  const obelisk = new THREE.CylinderGeometry(0.16, 0.26, 1.7, 4);
  const plinth = new THREE.BoxGeometry(0.9, 0.18, 0.5);
  const candleFlames = [];
  for (const g of graves) {
    const [x, z, facing] = g;
    const grave = group();
    standOn(grave, x, z);
    grave.rotation.set(between(-0.12, 0.12), facing, between(-0.14, 0.14));
    const stone = pick(stones), kind = random();
    const parts = [];
    if (kind < 0.35) parts.push(mesh(arch, stone, 0, 0.05, 0, grave));
    else if (kind < 0.65) parts.push(mesh(shoulder, stone, 0, 0.05, 0, grave));
    else if (kind < 0.85) {
      parts.push(mesh(post, stone, 0, 0.72, 0, grave), mesh(beam, stone, 0, 1.0, 0, grave));
    } else {
      parts.push(mesh(plinth, stone, 0, 0.09, 0, grave), mesh(obelisk, stone, 0, 1.03, 0, grave));
      parts[1].rotation.y = Math.PI / 4;
    }
    parts.forEach(p => { p.castShadow = true; p.receiveShadow = true; });
    grave.scale.setScalar(between(0.85, 1.2));
    if (random() < 0.3) {
      const side = random() < 0.5 ? -0.35 : 0.35;
      mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.22, 6), toon(0xf3e6c8), side, 0.11, 0.3, grave);
      const flame = k.dot(0xffa040, 0.55, side, 0.3, 0.3, 0.9, grave);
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
  const wallStone = stoneLook(0x5a5260), slate = toon(0x262030, { rim: MOON, rimStrength: 0.5 });
  const nave = mesh(new THREE.BoxGeometry(3.2, 2.8, 5), wallStone, 0, 1.4, -1, chapel);
  nave.castShadow = nave.receiveShadow = true;
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-1.9, 0); roofShape.lineTo(0, 2); roofShape.lineTo(1.9, 0); roofShape.lineTo(-1.9, 0);
  const roof = mesh(new THREE.ExtrudeGeometry(roofShape, { depth: 5.4, bevelEnabled: false }), slate, 0, 2.8, -3.7, chapel);
  roof.castShadow = true;
  const tower = mesh(new THREE.BoxGeometry(1.6, 5.6, 1.6), wallStone, 0, 2.8, 2.1, chapel);
  tower.castShadow = true;
  const spire = mesh(new THREE.ConeGeometry(1.25, 3.2, 4), slate, 0, 7.2, 2.1, chapel);
  spire.rotation.y = Math.PI / 4;
  spire.castShadow = true;
  mesh(new THREE.BoxGeometry(0.12, 1.1, 0.12), toon(0x2a2430), 0, 9.3, 2.1, chapel);
  mesh(new THREE.BoxGeometry(0.6, 0.12, 0.12), toon(0x2a2430), 0, 9.45, 2.1, chapel);
  const windowShape = new THREE.Shape();
  windowShape.moveTo(-0.28, 0); windowShape.lineTo(0.28, 0); windowShape.lineTo(0.28, 0.6);
  windowShape.quadraticCurveTo(0.28, 0.95, 0, 1.15); windowShape.quadraticCurveTo(-0.28, 0.95, -0.28, 0.6); windowShape.lineTo(-0.28, 0);
  const windowPane = new THREE.ShapeGeometry(windowShape, 8);
  const glowWindow = new THREE.MeshBasicMaterial({ color: 0xff8a3a, side: THREE.DoubleSide });
  for (const z of [-2.6, -1, 0.6]) {
    for (const side of [-1, 1]) {
      const w = mesh(windowPane, glowWindow, side * 1.61, 0.9, z, chapel);
      w.rotation.y = side * Math.PI / 2;
      k.dot(0xff6a2a, 2.6, side * 2.0, 1.4, z, 0.35, chapel);
    }
  }
  const towerWindow = mesh(windowPane, glowWindow, 0, 3.6, 2.91, chapel);
  towerWindow.scale.setScalar(1.2);
  k.dot(0xff6a2a, 3, 0, 4.1, 3.2, 0.4, chapel);
  const doorShape = windowShape.clone();
  const door = mesh(new THREE.ShapeGeometry(doorShape, 8), new THREE.MeshBasicMaterial({ color: 0x1a0c0c }), 0, 0, 2.92, chapel);
  door.scale.set(2, 1.5, 1);
  animate(() => { glowWindow.color.setRGB(1, 0.5 + 0.08 * Math.sin(k.now() * 9) * Math.sin(k.now() * 3.1), 0.2); });
  contact(chapelAt[0], height(...chapelAt), chapelAt[1], 7.5, 0.45);
  tall.push(chapel);

  // ---------- The crypt ----------

  const crypt = group();
  standOn(crypt, ...cryptAt);
  crypt.rotation.y = Math.atan2(-cryptAt[0], -cryptAt[1]);
  const marble = stoneLook(0x77707c);
  mesh(new THREE.BoxGeometry(2.6, 0.3, 3), marble, 0, 0.15, 0, crypt);
  const vault = mesh(new THREE.BoxGeometry(2.1, 1.9, 2.4), marble, 0, 1.25, -0.2, crypt);
  vault.castShadow = true;
  for (const side of [-0.85, 0.85]) mesh(new THREE.CylinderGeometry(0.13, 0.15, 1.9, 10), marble, side, 1.25, 1.2, crypt).castShadow = true;
  const pediment = new THREE.Shape();
  pediment.moveTo(-1.25, 0); pediment.lineTo(0, 0.7); pediment.lineTo(1.25, 0); pediment.lineTo(-1.25, 0);
  mesh(new THREE.ExtrudeGeometry(pediment, { depth: 2.9, bevelEnabled: false }), slate, 0, 2.2, -1.5, crypt).castShadow = true;
  mesh(new THREE.BoxGeometry(2.5, 0.12, 2.9), marble, 0, 2.2, 0, crypt);
  const eerie = new THREE.MeshBasicMaterial({ color: 0x47ff9a });
  mesh(new THREE.BoxGeometry(0.8, 1.3, 0.05), eerie, 0, 0.95, 1.0, crypt);
  const cryptGlow = k.dot(0x47ff9a, 3.5, 0, 1, 1.4, 0.35, crypt);
  animate(() => { cryptGlow.material.opacity = 0.25 + 0.12 * Math.sin(k.now() * 1.7); });
  contact(cryptAt[0], height(...cryptAt), cryptAt[1], 5, 0.45);
  tall.push(crypt);

  // ---------- The iron fence and gate ----------

  const bar = new THREE.CylinderGeometry(0.035, 0.035, 1.4, 5);
  bar.translate(0, 0.7, 0);
  const spike = new THREE.ConeGeometry(0.07, 0.25, 4);
  const iron = toon(0x1c1820, { rim: MOON, rimStrength: 0.55 });
  const gap = 0.12;
  const barSpots = [];
  for (let i = 0; i < 240; i++) {
    const a = i / 240 * Math.PI * 2;
    const off = Math.abs(((a - gateAngle + Math.PI) % (Math.PI * 2)) - Math.PI);
    if (off < gap) continue;
    barSpots.push(polar(a, G));
  }
  scatter(bar, iron, barSpots.length, (d, i) => {
    const [x, z] = barSpots[i];
    d.position.set(x, height(x, z) - 0.05, z);
    d.rotation.z = Math.sin(i * 0.7) * 0.04;
  });
  scatter(spike, iron, barSpots.length, (d, i) => {
    const [x, z] = barSpots[i];
    d.position.set(x, height(x, z) + 1.45, z);
  });
  for (const y of [0.35, 1.15]) {
    const rail = mesh(new THREE.TorusGeometry(G, 0.03, 4, 240, Math.PI * 2 - gap * 2), iron, 0, y + 0.2, 0);
    rail.rotation.set(Math.PI / 2, 0, gateAngle + gap);
  }
  const lampSpots = [];
  for (const side of [-1, 1]) {
    const [x, z] = polar(gateAngle + side * (gap + 0.04), G);
    const pillar = mesh(new THREE.BoxGeometry(0.55, 2.2, 0.55), wallStone, x, height(x, z) + 1.05, z);
    pillar.castShadow = true;
    mesh(new THREE.BoxGeometry(0.7, 0.15, 0.7), wallStone, x, height(x, z) + 2.22, z);
    lampSpots.push([x, height(x, z) + 2.5, z]);
  }

  // ---------- Lanterns along the paths ----------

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
      mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.8, 6), iron, 0, 0.9, 0, lantern).castShadow = true;
      mesh(new THREE.BoxGeometry(0.3, 0.38, 0.3), iron, 0, 1.95, 0, lantern);
      mesh(new THREE.BoxGeometry(0.22, 0.3, 0.22), new THREE.MeshBasicMaterial({ color: 0xffb050 }), 0, 1.95, 0, lantern);
      mesh(new THREE.ConeGeometry(0.24, 0.2, 4), iron, 0, 2.24, 0, lantern).rotation.y = Math.PI / 4;
      lampSpots.push([x, height(x, z) + 1.95, z]);
      contact(x, height(x, z), z, 3, 0.25);
      tall.push(lantern);
    }
  }
  const lampGlows = lampSpots.map(([x, y, z]) => [k.dot(0xff9a40, 2.4, x, y, z, 0.55), random() * 9]);
  animate(() => {
    const t = k.now();
    for (const [glow, phase] of lampGlows) glow.material.opacity = 0.45 + 0.15 * Math.sin(t * 9 + phase) * Math.sin(t * 4.1 + phase);
  });

  // ---------- Dead trees ----------

  const limb = new THREE.CylinderGeometry(0.55, 1, 1, 6);
  limb.translate(0, 0.5, 0);
  const deadWood = toon(0x2b1f25, { rim: MOON, rimStrength: 0.55, flatShading: true });
  function branch(parent, length, thickness, depth, shadow) {
    const piece = mesh(limb, deadWood, 0, 0, 0, parent);
    piece.scale.set(thickness, length, thickness);
    piece.castShadow = shadow;
    if (depth === 0) return;
    for (let i = 0; i < 2 + (random() < 0.4 ? 1 : 0); i++) {
      const joint = group(0, length * between(0.7, 1), 0, parent);
      joint.rotation.set(between(-0.9, 0.9), random() * 7, between(-0.9, 0.9));
      branch(joint, length * 0.68, thickness * 0.55, depth - 1, shadow);
    }
  }
  for (let i = 0; i < 30; i++) {
    const near = i < 9;
    const [x, z] = near ? spot(half + 5, G - 1) : spot(G + 2, 55);
    if (near && !free(x, z, 0.8)) continue;
    const tree = group();
    standOn(tree, x, z);
    branch(tree, between(1.8, 2.8), 0.32, 3, near);
    tree.scale.setScalar(near ? 1 : between(1.2, 1.8));
    if (near) contact(x, height(x, z), z, 3, 0.4);
    tall.push(tree);
  }

  // ---------- Jack-o'-lanterns ----------

  const pumpkinShape = new THREE.SphereGeometry(0.45, 24, 14);
  const pp = pumpkinShape.attributes.position;
  for (let i = 0; i < pp.count; i++) {
    const a = Math.atan2(pp.getZ(i), pp.getX(i));
    const ribs = 1 + 0.07 * Math.cos(a * 8);
    pp.setXYZ(i, pp.getX(i) * ribs, pp.getY(i) * 0.75, pp.getZ(i) * ribs);
  }
  pumpkinShape.computeVertexNormals();
  const orange = toon(0xd96a10, { emissive: 0x401400, rim: 0xffb060, rimStrength: 0.4 });
  const fire = new THREE.MeshBasicMaterial({ color: 0xffd23a });
  const eye = new THREE.ConeGeometry(0.1, 0.16, 3);
  for (let i = 0; i < 9; i++) {
    const [x, z] = spot(half * 1.42 + 1.5, half + 7);
    if (!free(x, z, 0.2)) continue;
    const pumpkin = group();
    standOn(pumpkin, x, z);
    pumpkin.position.y += 0.33;
    mesh(pumpkinShape, orange, 0, 0, 0, pumpkin).castShadow = true;
    mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.2, 5), toon(0x3d5a22), 0, 0.38, 0, pumpkin);
    for (const side of [-0.15, 0.15]) mesh(eye, fire, side, 0.08, 0.43, pumpkin).rotation.x = -0.2;
    mesh(new THREE.BoxGeometry(0.36, 0.07, 0.05), fire, 0, -0.12, 0.43, pumpkin);
    pumpkin.rotation.y = Math.atan2(-x, -z);
    const light = k.dot(0xff7a18, 2.2, 0, 0, 0.3, 0.5, pumpkin);
    const phase = random() * 9;
    animate(() => { light.material.opacity = 0.35 + 0.2 * Math.sin(k.now() * 11 + phase) * Math.sin(k.now() * 7); });
    contact(x, height(x, z), z, 1.4, 0.45);
  }

  // ---------- Ground fog ----------

  const fogPicture = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    for (let i = 0; i < 60; i++) {
      const x = random() * 256, y = random() * 256, r = between(20, 60);
      for (const [dx, dy] of [[0, 0], [256, 0], [-256, 0], [0, 256], [0, -256]]) {
        const puff = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        puff.addColorStop(0, 'rgba(255,255,255,0.35)');
        puff.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = puff;
        g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  })();
  [[0.35, 0.32, 0.02, 0.012], [0.9, 0.2, -0.015, 0.02]].forEach(([y, opacity, sx, sz]) => {
    const map = fogPicture.clone();
    map.needsUpdate = true;
    map.repeat.set(6, 6);
    const layer = mesh(new THREE.RingGeometry(half * 1.42 + 1.2, 60, 64, 4), new THREE.MeshBasicMaterial({
      map, color: 0x6e5272, transparent: true, opacity, depthWrite: false,
    }), 0, y, 0);
    layer.rotation.x = -Math.PI / 2;
    layer.renderOrder = 3;
    animate(dt => { map.offset.x += dt * sx; map.offset.y += dt * sz; });
  });
  for (let i = 0; i < 26; i++) {
    const [x, z] = spot(half + 4, G + 10);
    const mist = k.dot(0x5a3a56, between(5, 9), x, 0.5, z, 0.14, root, false);
    const phase = random() * 9;
    animate(() => { mist.position.x = x + Math.sin(k.now() * 0.15 + phase) * 2.5; });
  }

  // ---------- Will-o'-wisps ----------

  for (let i = 0; i < 6; i++) {
    const [x, z] = spot(half + 4, G);
    const wisp = k.dot(0x6affc8, 0.9, x, 1, z, 0.9);
    const halo = k.dot(0x2aff9a, 2.6, x, 1, z, 0.3);
    const phase = random() * 20;
    animate(() => {
      const t = k.now() * 0.4 + phase;
      const wx = x + Math.sin(t) * 2, wz = z + Math.cos(t * 0.7) * 2, wy = 1 + Math.sin(t * 2.3) * 0.4;
      wisp.position.set(wx, wy, wz);
      halo.position.set(wx, wy, wz);
      halo.material.opacity = 0.2 + 0.15 * Math.sin(t * 5);
    });
  }

  // ---------- Eyes watching from the dark ----------

  for (let i = 0; i < 12; i++) {
    const [x, z] = spot(G + 2, G + 12);
    const pair = group(x, height(x, z) + between(0.6, 2.4), z);
    const color = random() < 0.7 ? 0xff2010 : 0xd8ff20;
    k.dot(color, 0.5, -0.26, 0, 0, 1, pair);
    k.dot(color, 0.5, 0.26, 0, 0, 1, pair);
    const phase = random() * 20;
    animate(() => {
      const t = k.now();
      pair.visible = (t + phase) % 5.3 > 0.18 && Math.sin(t * 0.35 + phase) > -0.5;
      pair.rotation.y = Math.atan2(camera.position.x - x, camera.position.z - z);
    });
  }

  // ---------- Bats ----------

  const batShape = new THREE.Shape();
  [[0, 0.08], [0.4, 0.25], [0.9, 0.1], [0.7, -0.02], [0.55, -0.18], [0.35, -0.05], [0.18, -0.2], [0, -0.1]]
    .forEach(([x, y], i) => i ? batShape.lineTo(x, y) : batShape.moveTo(x, y));
  const batWing = new THREE.ShapeGeometry(batShape);
  batWing.rotateX(-Math.PI / 2);
  const black = new THREE.MeshBasicMaterial({ color: 0x12070b, side: THREE.DoubleSide, fog: false });
  for (let i = 0; i < 14; i++) {
    const bat = group();
    const left = mesh(batWing, black, 0, 0, 0, bat), right = mesh(batWing, black, 0, 0, 0, bat);
    right.scale.x = -1;
    mesh(new THREE.SphereGeometry(0.14, 8, 6), black, 0, 0, 0, bat);
    for (const side of [-0.05, 0.05]) k.dot(0xff2010, 0.14, side, 0.05, 0.14, 1, bat);
    const r = between(half + 3, half + 13), h = between(3, 11), phase = random() * 7, speed = between(0.35, 0.8);
    animate(() => {
      const t = k.now(), a = t * speed + phase;
      bat.position.set(Math.cos(a) * r, h + Math.sin(a * 3) * 0.9, Math.sin(a) * r);
      bat.rotation.y = -a;
      left.rotation.z = Math.sin(t * 12 + phase) * 0.8;
      right.rotation.z = -left.rotation.z;
    });
  }

  // ---------- The blood moon and clouds drifting past it ----------

  const moonAt = moonDir.clone().multiplyScalar(200);
  k.dot(0xff3020, 90, moonAt.x, moonAt.y, moonAt.z, 0.5).material.fog = false;
  const moonPicture = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    const fill = g.createRadialGradient(110, 100, 10, 128, 128, 128);
    fill.addColorStop(0, '#ffe2cf');
    fill.addColorStop(1, '#ff8a6a');
    g.fillStyle = fill;
    g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill();
    g.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(150,60,55,${between(0.15, 0.35)})`;
      g.beginPath(); g.arc(random() * 256, random() * 256, between(4, 22), 0, 7); g.fill();
    }
    return new THREE.CanvasTexture(c);
  })();
  const disc = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonPicture, fog: false }));
  disc.position.copy(moonAt).multiplyScalar(0.99);
  disc.scale.set(30, 30, 1);
  root.add(disc);
  const cloudDark = new THREE.MeshBasicMaterial({ color: 0x1a0c14, fog: false, transparent: true, opacity: 0.9 });
  const puffs = [lumpy(1, 0.2, 2), lumpy(1, 0.25, 2)];
  const sky = group();
  for (let i = 0; i < 10; i++) {
    const a = Math.atan2(moonDir.z, moonDir.x) + between(-0.5, 0.5);
    const c = group(Math.cos(a) * 170, moonAt.y * 0.85 + between(-25, 15), Math.sin(a) * 170, sky);
    for (let b = 0; b < 6; b++) mesh(pick(puffs), cloudDark, (b - 3) * 6, between(-1, 2), between(-3, 3), c).scale.setScalar(between(4, 7));
    c.lookAt(0, c.position.y, 0);
  }
  animate(dt => { sky.rotation.y += dt * 0.008; });

  // ---------- Lightning, with thunder ----------

  let wait = 6, bolt = null, boltAge = 0;
  animate(dt => {
    wait -= dt;
    if (wait <= 0) {
      wait = between(7, 18);
      lightning();
      Sound.thunder();
      const [x, z] = spot(half + 16, half + 32);
      const points = [];
      for (let y = 32, px = x; y >= 0; y -= 2.5) {
        points.push(new THREE.Vector3(px, y, z));
        px += between(-1.8, 1.8);
      }
      bolt = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: 0xffe0ff, fog: false }));
      root.add(bolt);
      boltAge = 0;
    }
    if (bolt && (boltAge += dt) > 0.25) {
      root.remove(bolt);
      bolt.geometry.dispose();
      bolt.material.dispose();
      bolt = null;
    }
  });

  k.finishShadows();
}
