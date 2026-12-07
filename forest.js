// The Forest world: a sunny clearing in a deep wood.
// Rolling mossy ground, tall pines, oaks and birches, a pond with a stream and
// stepping stones, a campfire with log seats, ferns, mossy rocks, deer,
// sun rays falling through the trees, butterflies and drifting leaves.

function buildForest(half, base) {
  const { root, random, between, pick, animate, tall, mesh, group, spot } = base;
  const k = World.kit(base);
  const { toon, smooth, fbm, distanceToLine, contact, lumpy, scatter } = k;
  const polar = (angle, r) => [Math.cos(angle) * r, Math.sin(angle) * r];
  const C = half + 7;     // the clearing
  const R = 85;           // the whole ground

  k.sky({ top: 0x4f9fe3, horizon: 0xeef3d2, bottom: 0x5e7f40, sun: [0.55, 0.4, -0.75], sunColor: 0xfff0c0, sunSize: 0.6, haze: 0.55 });

  // ---------- The shape of the land ----------

  const pond = polar(-1.0, C + 1.2), pondR = 2.6;
  const streamA = -2.75, streamB = -1.25, streamR = C + 1.2;     // an arc behind the clearing
  const camp = polar(2.25, half + 4.6);
  const path = [polar(0.55, half + 2.6), polar(0.4, C), polar(0.7, C + 10), polar(0.45, C + 24), polar(0.6, 70)];
  const angleIn = (a, from, to) => { const t = ((a - from) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2); return t <= to - from; };
  const streamDistance = (x, z) => {
    const a = Math.atan2(z, x);
    if (angleIn(a, streamA, streamB)) return Math.abs(Math.hypot(x, z) - streamR);
    const [ax, az] = polar(streamA, streamR), [bx, bz] = polar(streamB, streamR);
    return Math.min(Math.hypot(x - ax, z - az), Math.hypot(x - bx, z - bz));
  };

  function height(x, z) {
    const r = Math.hypot(x, z);
    let h = smooth(C, C + 16, r) * (1 + 3 * (fbm(x * 0.045 + 7, z * 0.045 + 1) + 1) / 2);
    h += smooth(half + 2.4, half + 4.5, r) * 0.18 * fbm(x * 0.35, z * 0.35);
    h *= 1 - 0.6 * smooth(1.6, 0.4, distanceToLine(x, z, path));
    const dp = Math.hypot(x - pond[0], z - pond[1]);
    h = h * smooth(pondR - 0.4, pondR + 1.5, dp) - 0.7 * smooth(pondR + 0.3, pondR - 1, dp);
    const ds = streamDistance(x, z);
    h = h * smooth(0.5, 1.4, ds) - 0.5 * smooth(0.75, 0.25, ds);
    return h - 0.06;
  }

  const moss = new THREE.Color(0x4a8a2e), mossLight = new THREE.Color(0x7aae40), shade = new THREE.Color(0x355f26);
  const litter = new THREE.Color(0xb27a3a), dirt = new THREE.Color(0xa07a4c), dirtEdge = new THREE.Color(0x7d6a3a), bank = new THREE.Color(0x8a7a50);
  k.ground({
    radius: R, rings: 80, sectors: 200, height,
    paint(x, z, h, slope) {
      const r = Math.hypot(x, z);
      const n = (fbm(x * 0.3, z * 0.3, 2) + 1) / 2;
      const c = moss.clone().lerp(mossLight, n * 0.9);
      c.lerp(shade, smooth(C, C + 10, r) * 0.7 + slope * 0.1);
      c.lerp(litter, smooth(0.62, 0.8, (fbm(x * 0.12 + 9, z * 0.12, 2) + 1) / 2) * smooth(C - 1, C + 3, r) * 0.8);
      const dPath = distanceToLine(x, z, path);
      c.lerp(dirtEdge, smooth(0.95, 0.7, dPath));
      c.lerp(dirt, smooth(0.75, 0.45, dPath));
      c.lerp(bank, smooth(pondR + 0.7, pondR + 0.1, Math.hypot(x - pond[0], z - pond[1])));
      c.lerp(bank, smooth(1.0, 0.6, streamDistance(x, z)));
      return c;
    },
  });

  const keepOut = [[camp, 2.6]];
  function free(x, z, gap = 0.4) {
    const r = Math.hypot(x, z);
    if (r < half + 2.5 + gap) return false;
    if (distanceToLine(x, z, path) < 1 + gap) return false;
    if (Math.hypot(x - pond[0], z - pond[1]) < pondR + 0.8 + gap) return false;
    if (streamDistance(x, z) < 1 + gap) return false;
    return keepOut.every(([[cx, cz], d]) => Math.hypot(x - cx, z - cz) > d + gap);
  }
  function freeSpot(from, to, gap) {
    for (let i = 0; i < 60; i++) {
      const [x, z] = spot(from, to);
      if (free(x, z, gap)) return [x, z];
    }
    return null;
  }
  const standOn = (object, x, z) => object.position.set(x, height(x, z) - 0.05, z);

  // a ring of flat stones around the pit
  const flat = lumpy(0.35, 0.2, 1, 0.3);
  scatter(flat, toon(0x9a9c8c, { rimStrength: 0.15 }), 36, (d, i) => {
    const [x, z] = polar(i / 36 * Math.PI * 2, half * 1.42 + 0.6);
    d.position.set(x, height(x, z) + 0.03, z);
    d.rotation.y = random() * 6;
    d.scale.set(between(0.8, 1.3), 1, between(0.8, 1.2));
    return pick([0x9a9c8c, 0x8a8f7e, 0xa8a898]);
  });

  // ---------- Water ----------

  const pondWater = mesh(new THREE.CircleGeometry(pondR + 0.5, 48), k.water({ deep: 0x1f5f6e, shallow: 0x4fa3a0, sparkle: 0xeaffd8, scale: 0.8 }), pond[0], -0.3, pond[1]);
  pondWater.rotation.x = -Math.PI / 2;
  const streamGeometry = new THREE.RingGeometry(streamR - 0.9, streamR + 0.9, 64, 1, -streamB - 0.05, streamB - streamA + 0.1);
  streamGeometry.rotateX(-Math.PI / 2);
  mesh(streamGeometry, k.water({ deep: 0x24687a, shallow: 0x5fb3ae, sparkle: 0xeaffd8, scale: 1.3, speed: 2 }), 0, -0.3, 0);
  const pad = new THREE.CircleGeometry(0.34, 14, 0.4, Math.PI * 2 - 0.5);
  pad.rotateX(-Math.PI / 2);
  scatter(pad, toon(0x4f9a3a), 9, d => {
    const a = random() * 6, r = between(0.4, pondR - 0.3);
    d.position.set(pond[0] + Math.cos(a) * r, -0.27, pond[1] + Math.sin(a) * r);
    d.rotation.y = random() * 6;
    d.scale.setScalar(between(0.8, 1.4));
  });
  // stepping stones across the stream
  const stepStone = lumpy(0.35, 0.25, 1, 0.45);
  scatter(stepStone, toon(0x8f9488, { rimStrength: 0.3 }), 4, (d, i) => {
    const [x, z] = polar(-2.0 + (i % 2) * 0.04, streamR - 0.9 + i * 0.6);
    d.position.set(x, -0.22, z);
    d.rotation.y = random() * 6;
  }, { shadow: true });
  // reeds at the water's edge
  const reed = new THREE.CylinderGeometry(0.025, 0.03, 1, 4);
  reed.translate(0, 0.5, 0);
  const reedSpots = [];
  for (let i = 0; i < 40; i++) {
    const a = random() * 6, r = pondR + between(0.1, 0.5);
    reedSpots.push([pond[0] + Math.cos(a) * r, pond[1] + Math.sin(a) * r]);
  }
  scatter(reed, toon(0x6e8f3a), reedSpots.length, (d, i) => {
    const [x, z] = reedSpots[i];
    d.position.set(x, height(x, z) - 0.1, z);
    d.rotation.set(between(-0.2, 0.2), 0, between(-0.2, 0.2));
    d.scale.set(1, between(0.7, 1.4), 1);
  });

  // ---------- Trees ----------

  const bark = toon(0x6e4a2e), birchBark = toon(0xf1eee4, { rimStrength: 0.2 });
  const trunk = new THREE.CylinderGeometry(0.2, 0.36, 2.6, 9);
  trunk.translate(0, 1.3, 0);
  const birchTrunk = new THREE.CylinderGeometry(0.11, 0.16, 4, 8, 8);
  birchTrunk.translate(0, 2, 0);
  const birchMarks = [], bt = birchTrunk.attributes.position;
  for (let i = 0; i < bt.count; i++) {
    const c = random() < 0.25 ? 0.15 : 1;
    birchMarks.push(c, c, c * 0.96);
  }
  birchTrunk.setAttribute('color', new THREE.Float32BufferAttribute(birchMarks, 3));
  birchBark.vertexColors = true;
  const crowns = [lumpy(1, 0.28), lumpy(1, 0.32), lumpy(1, 0.25)];
  const pineTiers = [0, 1, 2, 3].map(i => {
    const cone = new THREE.ConeGeometry(1, 1.5, 10, 2);
    const p = cone.attributes.position;
    for (let v = 0; v < p.count; v++) {
      if (p.getY(v) < -0.7) { // a ragged, drooping skirt
        const a = Math.atan2(p.getZ(v), p.getX(v));
        p.setY(v, p.getY(v) - 0.15 * Math.abs(Math.sin(a * 5 + i)));
      }
    }
    cone.computeVertexNormals();
    return cone;
  });
  const pineGreens = [0x2c6a3a, 0x356f3c, 0x2f5f38].map(c => toon(c, { rim: 0xe8ffc0, rimStrength: 0.3 }));
  const oakGreens = [[0x4c8a30, 0x67a33a], [0x5a9634, 0x7cb342], [0x3f7a2c, 0x5c9636], [0xc98a2e, 0xe0a63c]]
    .map(pair => pair.map(c => toon(c, { rim: 0xfff2b0, rimStrength: 0.35 })));
  const birchGreen = toon(0x8ccf5a, { rim: 0xffffd0, rimStrength: 0.35 });

  function pine(x, z, s, shadow) {
    const tree = group();
    standOn(tree, x, z);
    mesh(trunk, bark, 0, 0, 0, tree).castShadow = shadow;
    const green = pick(pineGreens);
    [[1.7, 1.6], [1.4, 2.6], [1.1, 3.5], [0.75, 4.3]].forEach(([w, y], i) => {
      const tier = mesh(pineTiers[i], green, 0, y, 0, tree);
      tier.scale.set(w, 1.2, w);
      tier.rotation.y = random() * 6;
      tier.castShadow = shadow;
    });
    tree.scale.setScalar(s);
    return tree;
  }
  function oak(x, z, s, shadow) {
    const tree = group();
    standOn(tree, x, z);
    const t = mesh(trunk, bark, 0, 0, 0, tree);
    t.scale.set(1.3, 1, 1.3);
    t.castShadow = shadow;
    const [dark, light] = oakGreens[random() < 0.12 ? 3 : Math.floor(random() * 3)];
    const crown = group(0, 3.2, 0, tree);
    [[dark, 1.5, 0, 0, 0], [light, 1.1, 0.8, 0.6, 0.3], [dark, 1.05, -0.9, 0.2, -0.4], [light, 0.9, 0.1, 1.1, -0.5], [dark, 0.85, 0.3, -0.3, 0.9]]
      .forEach(([m, r, px, py, pz]) => {
        const ball = mesh(pick(crowns), m, px, py, pz, crown);
        ball.scale.setScalar(r);
        ball.castShadow = shadow;
      });
    tree.scale.setScalar(s);
    const phase = random() * 7;
    animate(() => { crown.rotation.z = Math.sin(k.now() * 0.9 + phase) * 0.025; });
    return tree;
  }
  function birch(x, z, s, shadow) {
    const tree = group();
    standOn(tree, x, z);
    mesh(birchTrunk, birchBark, 0, 0, 0, tree).castShadow = shadow;
    [[0.9, 0, 3.8, 0], [0.7, 0.45, 4.4, 0.2], [0.65, -0.4, 4.2, -0.3]].forEach(([r, px, py, pz]) => {
      const ball = mesh(pick(crowns), birchGreen, px, py, pz, tree);
      ball.scale.set(r, r * 1.3, r);
      ball.castShadow = shadow;
    });
    tree.scale.setScalar(s);
    return tree;
  }
  for (let i = 0; i < 170; i++) {
    const near = i < 40;
    const at = near ? freeSpot(C - 1, C + 9, 1.2) : freeSpot(C + 8, 70, 1);
    if (!at) continue;
    const kind = random();
    const s = between(0.85, 1.35);
    const tree = kind < 0.45 ? pine(at[0], at[1], s, near) : kind < 0.8 ? oak(at[0], at[1], s, near) : birch(at[0], at[1], s, near);
    tree.rotation.y = random() * 6;
    if (near) contact(at[0], height(...at), at[1], 4 * s, 0.45);
    tall.push(tree);
  }

  // ---------- Rocks, ferns, mushrooms, flowers and grass ----------

  const rockShapes = [lumpy(1, 0.35, 1), lumpy(1, 0.3, 1, 0.7), lumpy(1, 0.4, 1, 0.8)];
  rockShapes.forEach(g => {
    const p = g.attributes.position, colors = [];
    const stone = new THREE.Color(0x8d9184), green = new THREE.Color(0x5f8f34);
    for (let i = 0; i < p.count; i++) {
      const c = stone.clone().lerp(green, smooth(0.1, 0.6, p.getY(i)));
      colors.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  });
  const rockMaterial = toon(0xffffff, { vertexColors: true, rimStrength: 0.25 });
  for (let i = 0; i < 26; i++) {
    const at = freeSpot(half + 3.5, C + 18, 0.5);
    if (!at) continue;
    const s = between(0.4, 1.2);
    const rock = mesh(pick(rockShapes), rockMaterial, at[0], height(...at) + s * 0.2, at[1]);
    rock.scale.setScalar(s);
    rock.rotation.y = random() * 6;
    rock.castShadow = true;
    contact(at[0], height(...at), at[1], 2.6 * s);
  }

  // ferns: drooping fronds in a rosette
  const frond = new THREE.PlaneGeometry(1.3, 0.32, 8, 1);
  const fp = frond.attributes.position;
  for (let i = 0; i < fp.count; i++) {
    const x = fp.getX(i) + 0.65;
    fp.setXYZ(i, x, 0.5 * x - 0.45 * x * x, fp.getY(i) * Math.sin(Math.min(1, x / 1.3) * Math.PI));
  }
  frond.computeVertexNormals();
  const frondSpots = [];
  for (let i = 0; i < 55; i++) {
    const at = freeSpot(half + 3, C + 14, 0.2);
    if (!at) continue;
    const s = between(0.7, 1.2), turn = random() * 6;
    for (let f = 0; f < 7; f++) frondSpots.push([at[0], height(...at) + 0.05, at[1], turn + f / 7 * Math.PI * 2, s]);
  }
  scatter(frond, toon(0x4f8f2e, { side: THREE.DoubleSide, rim: 0xe8ffb0, rimStrength: 0.3 }), frondSpots.length, (d, i) => {
    const [x, y, z, turn, s] = frondSpots[i];
    d.position.set(x, y, z);
    d.rotation.set(0, turn, between(0, 0.3));
    d.scale.setScalar(s);
    return random() < 0.5 ? 0x4f8f2e : 0x67a838;
  });

  const cap = new THREE.SphereGeometry(1, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2);
  const dot = new THREE.SphereGeometry(0.06, 8, 6);
  for (let i = 0; i < 18; i++) {
    const at = freeSpot(half + 3, C + 8, 0.2);
    if (!at) continue;
    const shroom = group();
    standOn(shroom, ...at);
    mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.36, 8), toon(0xfff3dc), 0, 0.18, 0, shroom);
    const red = random() < 0.7;
    const top = mesh(cap, toon(red ? 0xd8332b : 0xb98a4a, { rimStrength: 0.35 }), 0, 0.32, 0, shroom);
    top.scale.set(0.3, 0.22, 0.3);
    top.castShadow = true;
    if (red) for (let d = 0; d < 5; d++) mesh(dot, toon(0xffffff), Math.cos(d * 1.3) * 0.18, 0.46, Math.sin(d * 1.3) * 0.18, shroom).scale.set(1, 0.5, 1);
    shroom.scale.setScalar(between(0.8, 1.5));
  }

  const bell = new THREE.ConeGeometry(0.07, 0.12, 6, 1, true);
  const flowerSpots = [];
  for (let patch = 0; patch < 12; patch++) {
    const center = freeSpot(half + 3, C + 4, 0.2);
    if (!center) continue;
    const color = pick([0x6f8dff, 0xffffff, 0xffe066, 0xc68cff]);
    for (let i = 0; i < 12; i++) {
      const x = center[0] + between(-1, 1), z = center[1] + between(-1, 1);
      if (free(x, z, 0)) flowerSpots.push([x, z, color]);
    }
  }
  const stem = new THREE.CylinderGeometry(0.015, 0.015, 0.3, 3);
  stem.translate(0, 0.15, 0);
  scatter(stem, toon(0x3f7a2c), flowerSpots.length, (d, i) => {
    const [x, z] = flowerSpots[i];
    d.position.set(x, height(x, z) - 0.02, z);
  });
  scatter(bell, toon(0xffffff, { side: THREE.DoubleSide, rimStrength: 0.2 }), flowerSpots.length, (d, i) => {
    const [x, z, color] = flowerSpots[i];
    d.position.set(x, height(x, z) + 0.28, z);
    d.rotation.set(Math.PI + between(-0.4, 0.4), 0, between(-0.4, 0.4));
    return color;
  });

  const blade = new THREE.ConeGeometry(0.06, 0.5, 3);
  blade.translate(0, 0.25, 0);
  const tufts = [];
  for (let i = 0; i < 380; i++) {
    const at = freeSpot(half + 2.6, C + 12, 0);
    if (at) for (let b = 0; b < 3; b++) tufts.push([at[0] + between(-0.12, 0.12), at[1] + between(-0.12, 0.12)]);
  }
  scatter(blade, toon(0x5e9a36, { rimStrength: 0.2 }), tufts.length, (d, i) => {
    const [x, z] = tufts[i];
    d.position.set(x, height(x, z) - 0.03, z);
    d.rotation.set(between(-0.35, 0.35), random() * 6, between(-0.35, 0.35));
    d.scale.set(1, between(0.7, 1.5), 1);
    return pick([0x5e9a36, 0x77b041, 0x4c8a30]);
  });

  // ---------- A fallen log and a stump ----------

  const logAt = polar(-0.15, C + 2.2);
  const log = group();
  standOn(log, ...logAt);
  log.rotation.y = 0.9;
  const trunkSide = mesh(new THREE.CylinderGeometry(0.42, 0.48, 4, 12), bark, 0, 0.38, 0, log);
  trunkSide.rotation.z = Math.PI / 2;
  trunkSide.castShadow = true;
  for (const side of [-2, 2]) {
    const ring = mesh(new THREE.CircleGeometry(0.42, 16), toon(0xd8b07a), side * 1.001, 0.38, 0, log);
    ring.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
  }
  const mossCap = mesh(lumpy(1, 0.3, 1), toon(0x6fa83a), 0.3, 0.72, 0, log);
  mossCap.scale.set(1.6, 0.18, 0.4);
  for (let i = 0; i < 3; i++) mesh(cap, toon(0xe8b36a), -1.2 + i * 0.35, 0.65, 0.35, log).scale.set(0.14, 0.08, 0.14);
  contact(logAt[0], height(...logAt), logAt[1], 4.5);

  const stumpAt = freeSpot(half + 4, C, 1);
  if (stumpAt) {
    const stump = group();
    standOn(stump, ...stumpAt);
    mesh(new THREE.CylinderGeometry(0.5, 0.65, 0.6, 12), bark, 0, 0.3, 0, stump).castShadow = true;
    mesh(new THREE.CircleGeometry(0.5, 16), toon(0xd8b07a), 0, 0.61, 0, stump).rotation.x = -Math.PI / 2;
    contact(stumpAt[0], height(...stumpAt), stumpAt[1], 1.8);
  }

  // ---------- The campfire ----------

  const fire = group();
  standOn(fire, ...camp);
  const ringStone = lumpy(0.22, 0.3, 1, 0.7);
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2;
    mesh(ringStone, toon(0x8a8a82), Math.cos(a) * 0.65, 0.08, Math.sin(a) * 0.65, fire);
  }
  for (let i = 0; i < 4; i++) {
    const wood = mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.9, 6), toon(0x5a3a22), 0, 0.2, 0, fire);
    wood.rotation.set(0.9, i * Math.PI / 2, 0);
  }
  const flames = [[0xff6a1a, 0.5, 0.9], [0xffa52a, 0.36, 0.7], [0xfff07a, 0.2, 0.45]].map(([color, r, h]) => {
    const cone = mesh(new THREE.ConeGeometry(r, h, 10), k.additive(color, 0.9), 0, 0.2 + h / 2, 0, fire);
    return [cone, h];
  });
  const fireGlow = k.dot(0xff8a2a, 3.2, 0, 0.6, 0, 0.6, fire);
  animate(() => {
    const t = k.now();
    flames.forEach(([cone, h], i) => {
      const flick = 1 + Math.sin(t * 13 + i * 2) * 0.12 + Math.sin(t * 7.3 + i) * 0.08;
      cone.scale.set(1, flick, 1);
      cone.position.y = 0.2 + h * flick / 2;
      cone.rotation.y = t * (i + 1);
    });
    fireGlow.material.opacity = 0.5 + Math.sin(t * 11) * 0.1;
  });
  const sparks = k.specks(0xffb040, 24, () => new THREE.Vector3(camp[0], 0.5, camp[1]), 0.12, 1);
  animate(dt => {
    const p = sparks.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let y = p.getY(i) + dt * (1 + (i % 4) * 0.4);
      let x = camp[0] + Math.sin(k.now() * 2 + i) * 0.25 * (y - 0.4);
      if (y > 3.2) y = 0.4;
      p.setXYZ(i, x, height(...camp) + y, camp[1] + Math.cos(k.now() * 1.7 + i * 2) * 0.2 * (y - 0.4));
    }
    p.needsUpdate = true;
  });
  for (let i = 0; i < 5; i++) {
    const puff = k.dot(0xd8d4cc, 0.6, camp[0], 1.4, camp[1], 0.5, root, false);
    animate(() => {
      const life = (k.now() * 0.2 + i / 5) % 1;
      puff.position.set(camp[0] + life * 0.8, height(...camp) + 1.2 + life * 3.5, camp[1] - life * 0.4);
      const s = 0.4 + life * 1.6;
      puff.scale.set(s, s, 1);
      puff.material.opacity = 0.45 * (1 - life);
    });
  }
  // two logs to sit on
  for (const turn of [0.9, -0.7]) {
    const [sx, sz] = [camp[0] + Math.cos(turn + 2.25) * 1.7, camp[1] + Math.sin(turn + 2.25) * 1.7];
    const seat = mesh(new THREE.CylinderGeometry(0.26, 0.28, 1.6, 10), bark, sx, height(sx, sz) + 0.22, sz);
    seat.rotation.set(0, -(turn + 2.25), Math.PI / 2);
    seat.castShadow = true;
    contact(sx, height(sx, sz), sz, 2);
  }
  contact(camp[0], height(...camp), camp[1], 2.2, 0.45);

  // ---------- Deer ----------

  const fur = toon(0xa8693c, { rim: 0xffe2b0, rimStrength: 0.35 }), legs = toon(0x7a4a28);
  const body = lumpy(1, 0.12, 2);
  for (let i = 0; i < 2; i++) {
    const at = freeSpot(C + 1, C + 6, 0.5);
    if (!at) continue;
    const deer = group();
    standOn(deer, ...at);
    deer.rotation.y = Math.atan2(-at[0], -at[1]) + between(-0.8, 0.8);
    const torso = mesh(body, fur, 0, 1.05, 0, deer);
    torso.scale.set(0.32, 0.34, 0.7);
    torso.castShadow = true;
    const neck = group(0, 1.25, 0.55, deer);
    const neckPiece = mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.6, 8), fur, 0, 0.25, 0, neck);
    neckPiece.castShadow = true;
    const headPiece = mesh(body, fur, 0, 0.58, 0.12, neck);
    headPiece.scale.set(0.13, 0.13, 0.24);
    mesh(new THREE.SphereGeometry(0.04, 8, 6), toon(0x1a1410), 0, 0.56, 0.36, neck);
    for (const side of [-0.12, 0.12]) {
      const ear = mesh(new THREE.ConeGeometry(0.05, 0.18, 6), fur, side, 0.72, 0.05, neck);
      ear.rotation.z = -side * 4;
    }
    for (const [lx, lz] of [[-0.15, -0.45], [0.15, -0.45], [-0.15, 0.45], [0.15, 0.45]]) {
      mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.9, 6), legs, lx, 0.45, lz, deer);
    }
    mesh(new THREE.SphereGeometry(0.08, 8, 6), toon(0xffffff), 0, 1.2, -0.7, deer);
    contact(at[0], height(...at), at[1], 1.8, 0.45);
    const phase = random() * 9;
    animate(() => {
      const graze = Math.max(0, Math.sin(k.now() * 0.4 + phase));
      neck.rotation.x = 0.15 + graze * 1.4;
    });
    tall.push(deer);
  }

  // ---------- Light, leaves and life in the air ----------

  for (let i = 0; i < 7; i++) {
    const [x, z] = spot(C - 2, C + 6);
    k.ray(0xfff0b0, x, 14, z, between(2, 3.5), 18, 0.45, -0.6, between(0.04, 0.07));
  }
  const pollen = k.specks(0xfff4c0, 90, () => {
    const [x, z] = spot(half + 2, C + 6);
    return new THREE.Vector3(x, between(0.5, 6), z);
  }, 0.14, 0.75);
  animate(() => { pollen.rotation.y = k.now() * 0.015; });

  const leaf = new THREE.CircleGeometry(0.16, 6);
  leaf.scale(1, 0.55, 1);
  const autumn = [0xd9a33a, 0xc4672c, 0x8fbf45].map(c => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
  for (let i = 0; i < 40; i++) {
    const [x, z] = spot(half + 1.5, C + 6);
    const falling = mesh(leaf, pick(autumn), x, 0, z);
    const start = random() * 11, speed = between(0.5, 1.1), phase = random() * 7;
    animate(() => {
      const t = k.now();
      falling.position.y = 11 - ((start + t * speed) % 11);
      falling.position.x = x + Math.sin(t + phase) * 1.2;
      falling.rotation.set(t * 1.5 + phase, t + phase, 0);
    });
  }

  const wing = new THREE.CircleGeometry(0.18, 12);
  wing.translate(0.18, 0, 0);
  wing.rotateX(-Math.PI / 2);
  for (let i = 0; i < 6; i++) {
    const color = new THREE.MeshBasicMaterial({ color: pick([0xffffff, 0xffd23f, 0x7fb2ff, 0xff9f43]), side: THREE.DoubleSide });
    const fly = group();
    const left = mesh(wing, color, 0, 0, 0, fly), right = mesh(wing, color, 0, 0, 0, fly);
    right.scale.x = -1;
    const r = between(half + 2.5, C + 2), phase = random() * 7, speed = between(0.2, 0.4);
    animate(() => {
      const t = k.now(), a = t * speed + phase;
      fly.position.set(Math.cos(a) * r, 1.1 + Math.sin(a * 5) * 0.4, Math.sin(a) * r);
      fly.rotation.y = -a;
      left.rotation.z = Math.sin(t * 14 + phase) * 1.1;
      right.rotation.z = -left.rotation.z;
    });
  }

  const birdWing = new THREE.BoxGeometry(0.6, 0.04, 0.2);
  birdWing.translate(0.3, 0, 0);
  for (let i = 0; i < 5; i++) {
    const bird = group();
    const left = mesh(birdWing, toon(0x3a3020), 0, 0, 0, bird), right = mesh(birdWing, toon(0x3a3020), 0, 0, 0, bird);
    right.scale.x = -1;
    const r = between(C + 4, C + 25), h = between(11, 17), phase = random() * 7, speed = between(0.08, 0.15);
    animate(() => {
      const t = k.now(), a = t * speed + phase;
      bird.position.set(Math.cos(a) * r, h, Math.sin(a) * r);
      bird.rotation.y = -a;
      left.rotation.z = Math.sin(t * 6 + phase) * 0.6;
      right.rotation.z = -left.rotation.z;
    });
  }

  k.finishShadows();
}
