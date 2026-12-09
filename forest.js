// Forest world: clearing at golden hour.
//
// The Forest world: a quiet clearing in an old wood at golden hour.
// The low evening sun shines through spruces, beeches and birches. Tall grass waves
// in the wind, ferns grow between mossy rocks, a campfire crackles beside a log,
// a small pond mirrors the sky, and dust and leaves drift through the warm light.

function buildForest(half, base) {
  const { random, between, pick, animate, tall, mesh, group, spot } = base;
  const k = World.kit(base);
  const { smooth, fbm, distanceToLine, lumpy, scatter, pbr, surface, cardPicture, cardMaterial, cards, trunkShape } = k;
  const polar = (angle, r) => [Math.cos(angle) * r, Math.sin(angle) * r];
  const C = half + 7;     // the clearing
  const R = 95;           // the whole ground
  const SUN = new THREE.Vector3(17, 11, -13).normalize(); // same place as the theme's sun light

  // ---------- Sky and reflections ----------

  k.sky({
    top: 0x3f5f9e, horizon: 0xf4b066, bottom: 0x3a3424, sun: [SUN.x, SUN.y, SUN.z],
    sunColor: 0xffc46e, sunSize: 0.35, haze: 0.5, band: 0.18,
    clouds: 0.4, cloudColor: 0xffc9a0, cloudShade: 0x8f7488, cloudScale: 1.1,
  });
  k.environment({ top: 0x5a76b0, horizon: 0xe8a868, bottom: 0x3e3622, sun: [SUN.x, SUN.y, SUN.z], sunColor: 0xffa858, strength: 2 });

  // ---------- Painted surfaces ----------

  const groundDetail = surface({ size: 256, cells: 7, shade(n, m) {
    const v = 0.72 + 0.28 * (n * 0.65 + m * 0.35);
    return [255 * v, 250 * v, 235 * v, n * 0.6 + m * 0.4];
  } });
  const spruceBark = surface({ size: 128, cells: 3, stretchX: 5, stretchY: 0.6, repeat: [2, 3], shade(n, m) {
    const crack = smooth(0.42, 0.3, n);
    const v = 0.55 + 0.45 * n;
    return [(120 + m * 30) * v * (1 - crack * 0.6), (84 + m * 18) * v * (1 - crack * 0.65), (62 + m * 10) * v * (1 - crack * 0.7), n * 0.8 + m * 0.2];
  } });
  const beechBark = surface({ size: 128, cells: 4, stretchX: 1.5, stretchY: 1, repeat: [2, 2], shade(n, m) {
    const v = 0.75 + 0.25 * n, moss = smooth(0.62, 0.8, m) * 0.5;
    return [(150 - moss * 60) * v, (148 - moss * 30) * v, (136 - moss * 70) * v, n * 0.4 + m * 0.3];
  } });
  const birchBark = surface({ size: 128, cells: 3, stretchX: 0.7, stretchY: 6, repeat: [1, 2], shade(n, m) {
    const mark = Math.min(1, smooth(0.3, 0.22, n) + smooth(0.83, 0.9, m) * 0.6);
    const v = (232 - m * 25) * (1 - mark * 0.82);
    return [v, v * 0.98, v * 0.93, 1 - mark];
  } });
  const stone = surface({ size: 128, cells: 5, shade(n, m) {
    const v = 105 + n * 70 + m * 30, lichen = smooth(0.7, 0.82, m) * 0.35;
    return [v * (1 + lichen * 0.2), v * (0.98 + lichen * 0.1), v * (0.92 - lichen * 0.3), n * 0.7 + m * 0.3];
  } });

  const barkOf = picture => pbr(0xffffff, { map: picture.map, bumpMap: picture.bump, bumpScale: 0.06, roughness: 0.95, env: 0.4 });
  const spruceWood = barkOf(spruceBark), beechWood = barkOf(beechBark), birchWood = barkOf(birchBark);
  const rockMaterial = pbr(0xffffff, { map: stone.map, bumpMap: stone.bump, bumpScale: 0.08, roughness: 0.9, vertexColors: true, env: 0.5 });

  const rings = cardPicture(128, (g, s) => {           // the cut end of a log
    g.fillStyle = '#b08a5c';
    g.fillRect(0, 0, s, s);
    for (let r = s / 2; r > 2; r -= between(3, 6)) {
      g.strokeStyle = `rgba(110,72,40,${between(0.25, 0.6)})`;
      g.lineWidth = between(0.6, 1.6);
      g.beginPath();
      g.arc(s / 2 + between(-1, 1), s / 2 + between(-1, 1), r, 0, Math.PI * 2);
      g.stroke();
    }
    g.strokeStyle = '#6a4a2a';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(s / 2, s / 2, s / 2 - 3, 0, Math.PI * 2);
    g.stroke();
  });
  const woodEnd = pbr(0xffffff, { map: rings, roughness: 0.9, env: 0.3 });

  // Bends a flat card along its length (x), e.g. a drooping branch.
  function bend(geometry, curve) {
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + curve(p.getX(i)));
    geometry.computeVertexNormals();
  }

  // A spruce branch seen from above: a twig full of short needles.
  const needles = cardPicture(256, (g, s) => {
    const twig = (x0, y0, angle, length, width) => {
      const steps = Math.floor(length / 2.2);
      for (let i = 0; i < steps; i++) {
        const t = i / steps, x = x0 + Math.cos(angle) * length * t, y = y0 + Math.sin(angle) * length * t;
        const n = 30 * (1 - t * 0.55) * width;
        for (const side of [-1, 1]) {
          const a = angle + side * between(0.9, 1.25);
          g.strokeStyle = `hsl(${between(85, 105)},${between(35, 50)}%,${between(14, 26) + t * 8}%)`;
          g.lineWidth = 2.2;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + Math.cos(a) * n, y + Math.sin(a) * n);
          g.stroke();
        }
      }
      g.strokeStyle = '#4a3220';
      g.lineWidth = 3 * width;
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x0 + Math.cos(angle) * length, y0 + Math.sin(angle) * length);
      g.stroke();
    };
    for (let i = 0; i < 10; i++) {
      const x = 20 + i * 21, side = i % 2 ? 1 : -1;
      twig(x, s / 2, side * between(0.5, 0.8), (230 - x) * 0.45, 0.7);
    }
    twig(0, s / 2, 0, s - 6, 1);
  });
  const spruceNeedles = cardMaterial(needles, { roughness: 0.8 });
  const branchCard = new THREE.PlaneGeometry(1, 0.85, 4, 1);
  branchCard.translate(0.5, 0, 0);
  branchCard.rotateX(-Math.PI / 2);
  bend(branchCard, x => -0.18 * x * x);

  // A small twig with leaves, for beeches and birches.
  const leafTwig = (hues, light) => cardPicture(256, (g, s) => {
    g.strokeStyle = '#4b3a24';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(s / 2, s);
    g.quadraticCurveTo(s * 0.45, s / 2, s / 2, 20);
    g.stroke();
    for (let i = 0; i < 11; i++) {
      const t = i / 10, y = s - 30 - t * (s - 60), x = s / 2 + Math.sin(t * 3) * 8;
      const side = i % 2 ? 1 : -1, angle = -Math.PI / 2 + side * between(0.6, 1.2);
      const length = between(48, 70) * (1 - t * 0.25), width = length * 0.45;
      g.save();
      g.translate(x, y);
      g.rotate(angle + Math.PI / 2);
      const hue = pick(hues), lit = light + between(-6, 8);
      const fill = g.createLinearGradient(0, 0, 0, -length);
      fill.addColorStop(0, `hsl(${hue},45%,${lit - 6}%)`);
      fill.addColorStop(1, `hsl(${hue + 6},50%,${lit + 6}%)`);
      g.fillStyle = fill;
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(width, -length * 0.45, 0, -length);
      g.quadraticCurveTo(-width, -length * 0.45, 0, 0);
      g.fill();
      g.strokeStyle = `hsla(${hue},40%,${lit + 14}%,0.5)`;
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -length * 0.95);
      g.stroke();
      g.restore();
    }
  });
  const beechLeaves = cardMaterial(leafTwig([78, 86, 95, 60], 30));
  const birchLeaves = cardMaterial(leafTwig([58, 66, 74, 48], 40));
  const leafCard = new THREE.PlaneGeometry(1, 1);

  // A fern frond: a curved stem with leaflets on both sides.
  const frondPicture = cardPicture(256, (g, s) => {
    for (let i = 0; i < 26; i++) {
      const t = i / 26, x = 8 + t * (s - 24), length = 64 * Math.sin(Math.PI * (0.12 + t * 0.85)) * (1 - t * 0.35);
      for (const side of [-1, 1]) {
        g.fillStyle = `hsl(${between(82, 96)},${between(40, 55)}%,${between(22, 32)}%)`;
        g.save();
        g.translate(x, s / 2);
        g.rotate(side * 1.25 - 0.15);
        g.beginPath();
        g.ellipse(length / 2, 0, length / 2, 5.5 * (1 - t * 0.5), 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    }
    g.strokeStyle = '#506a26';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, s / 2);
    g.lineTo(s - 10, s / 2);
    g.stroke();
  });
  const fernMaterial = cardMaterial(frondPicture, { roughness: 0.75 });
  const frondCard = new THREE.PlaneGeometry(1, 0.42, 6, 1);
  frondCard.translate(0.5, 0, 0);
  frondCard.rotateX(-Math.PI / 2);
  bend(frondCard, x => 0.55 * x - 0.75 * x * x);

  // A single fallen leaf.
  const oneLeaf = cardPicture(64, (g, s) => {
    g.fillStyle = '#c8782a';
    g.beginPath();
    g.moveTo(s / 2, s - 4);
    g.quadraticCurveTo(s - 6, s / 2, s / 2, 4);
    g.quadraticCurveTo(6, s / 2, s / 2, s - 4);
    g.fill();
    g.strokeStyle = '#8a4a18';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(s / 2, s - 4);
    g.lineTo(s / 2, 8);
    g.stroke();
  });

  // ---------- The shape of the land ----------

  const pond = polar(-1.05, C + 1.6), pondR = 2.8;
  const camp = polar(2.3, half + 4.9);
  const path = [polar(0.55, half + 2.6), polar(0.4, C), polar(0.75, C + 10), polar(0.45, C + 24), polar(0.6, 75)];

  function height(x, z) {
    const r = Math.hypot(x, z);
    let h = smooth(C - 1, C + 18, r) * (0.6 + 3.4 * (fbm(x * 0.04 + 7, z * 0.04 + 1) + 1) / 2);
    h += smooth(half + 2.4, half + 4.5, r) * 0.22 * fbm(x * 0.3, z * 0.3);
    h *= 1 - 0.6 * smooth(1.6, 0.4, distanceToLine(x, z, path));
    const dp = Math.hypot(x - pond[0], z - pond[1]);
    h = h * smooth(pondR - 0.4, pondR + 1.5, dp) - 0.6 * smooth(pondR + 0.3, pondR - 1, dp);
    return h - 0.06;
  }

  const grassy = new THREE.Color(0x6a7e36), lush = new THREE.Color(0x4f6a2c), litter = new THREE.Color(0x6e5a34);
  const needlesFloor = new THREE.Color(0x6a4a2c), dirt = new THREE.Color(0x92704c), mud = new THREE.Color(0x4a3a26);
  k.ground({
    radius: R, rings: 90, sectors: 220, height, uvScale: 0.3,
    material: pbr(0xffffff, { vertexColors: true, map: groundDetail.map, bumpMap: groundDetail.bump, bumpScale: 0.05, roughness: 1, env: 0.35 }),
    paint(x, z) {
      const r = Math.hypot(x, z);
      const n = (fbm(x * 0.25, z * 0.25, 2) + 1) / 2;
      const c = grassy.clone().lerp(lush, n);
      c.lerp(litter, smooth(C - 1, C + 6, r) * (0.55 + 0.45 * n));
      c.lerp(needlesFloor, smooth(C + 8, C + 20, r) * 0.7);
      c.lerp(dirt, smooth(1.0, 0.45, distanceToLine(x, z, path)));
      c.lerp(mud, smooth(pondR + 0.8, pondR - 0.2, Math.hypot(x - pond[0], z - pond[1])));
      c.lerp(mud, smooth(1.5, 0.8, Math.hypot(x - camp[0], z - camp[1])) * 0.6);
      return c;
    },
  });

  const keepOut = [[camp, 2.7]];
  function free(x, z, gap = 0.4) {
    if (Math.hypot(x, z) < half + 2.5 + gap) return false;
    if (distanceToLine(x, z, path) < 1 + gap) return false;
    if (Math.hypot(x - pond[0], z - pond[1]) < pondR + 0.6 + gap) return false;
    return keepOut.every(([[cx, cz], d]) => Math.hypot(x - cx, z - cz) > d + gap);
  }
  function freeSpot(from, to, gap) {
    for (let i = 0; i < 60; i++) {
      const [x, z] = spot(from, to);
      if (free(x, z, gap)) return [x, z];
    }
    return null;
  }
  const standOn = (object, x, z, sink = 0.05) => object.position.set(x, height(x, z) - sink, z);

  // ---------- Stones ----------

  // a rock: grey stone with moss on top
  function rockShape(size, squash) {
    const g = lumpy(size, 0.32, 3, squash);
    const nrm = g.attributes.normal, colors = [];
    const grey = new THREE.Color(0xd8d4cc), moss = new THREE.Color(0x6a7a34);
    for (let i = 0; i < nrm.count; i++) {
      const c = grey.clone().lerp(moss, smooth(0.35, 0.75, nrm.getY(i)) * between(0.6, 0.9));
      colors.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    return g;
  }
  const rockShapes = [rockShape(1, 0.6), rockShape(1, 0.75), rockShape(1, 0.5)];
  function rock(x, z, size, turn = random() * 6) {
    const r = mesh(pick(rockShapes), rockMaterial);
    standOn(r, x, z, size * 0.25);
    r.scale.set(size * between(0.9, 1.3), size, size * between(0.8, 1.1));
    r.rotation.set(between(-0.15, 0.15), turn, between(-0.15, 0.15));
    r.castShadow = r.receiveShadow = true;
    return r;
  }

  // flat stones in a ring around the pit
  const flagShape = rockShape(1, 0.22);
  for (let i = 0, count = Math.round((half + 2) * 5); i < count; i++) {
    const a = i / count * Math.PI * 2 + between(-0.05, 0.05);
    const [x, z] = polar(a, half + between(1.55, 1.9));
    const f = mesh(flagShape, rockMaterial);
    f.position.set(x, height(x, z) - 0.04, z);
    f.scale.set(between(0.42, 0.55), between(0.4, 0.6), between(0.36, 0.48));
    f.rotation.y = -a + between(-0.3, 0.3);
    f.receiveShadow = true;
  }

  for (let i = 0; i < 26; i++) {
    const s = freeSpot(half + 3.5, C + 12, 0.6);
    if (s) rock(s[0], s[1], between(0.3, 1.0));
  }
  for (let i = 0; i < 4; i++) {                      // a few big boulders at the edge
    const s = freeSpot(C + 1, C + 7, 1.5);
    if (s) rock(s[0], s[1], between(1.4, 2.2));
  }

  // ---------- Trees ----------

  const up = new THREE.Vector3(0, 1, 0);

  // A spruce: a straight trunk with layers of drooping branches.
  function spruce(x, z, h) {
    const tree = group();
    standOn(tree, x, z, 0.15);
    tree.rotation.y = random() * 6;
    const radius = h * 0.028;
    const trunk = mesh(trunkShape(h * 0.96, radius, radius * 0.12, 0.05, 0.05, 9), spruceWood, 0, 0, 0, tree);
    trunk.castShadow = trunk.receiveShadow = true;
    const list = [], spread = h * between(0.26, 0.32);
    for (let y = h * between(0.15, 0.25); y < h * 0.98; y += between(0.22, 0.3)) {
      const t = y / h, length = spread * Math.pow(1 - t, 0.9) + 0.35;
      const count = Math.round(7 + length * 3.5);
      for (let i = 0; i < count; i++) {
        const a = i / count * Math.PI * 2 + between(-0.3, 0.3) + y * 2.1;
        const c = new THREE.Color(0xffffff).lerp(new THREE.Color(0x9aa278), between(0, 0.5) + (1 - t) * 0.3);
        list.push([0, y + between(-0.08, 0.08), 0, between(-0.35, 0.35), a, between(-0.45, -0.1) - (1 - t) * 0.25, length * between(0.85, 1.1), c]);
      }
    }
    for (let i = 0; i < 5; i++) list.push([0, h * 0.97, 0, 0, i * 1.26, 1.1, 0.5, 0xffffff]);  // the tip
    cards(branchCard, spruceNeedles, list, true, tree);
    return tree;
  }

  // A beech or birch: a trunk that splits into branches with leafy clumps at their ends.
  function broadleaf(x, z, h, birch) {
    const tree = group();
    standOn(tree, x, z, 0.15);
    tree.rotation.y = random() * 6;
    const wood = birch ? birchWood : beechWood, leaves = birch ? birchLeaves : beechLeaves;
    const radius = h * (birch ? 0.025 : 0.045);
    const stem = h * between(0.38, 0.48);
    const trunk = mesh(trunkShape(stem + 0.3, radius, radius * 0.75, 0.1, 0.07, 10), wood, 0, 0, 0, tree);
    trunk.castShadow = trunk.receiveShadow = true;
    const list = [];
    const clump = (cx, cy, cz, size, count) => {
      for (let i = 0; i < count; i++) {
        const v = new THREE.Vector3(between(-1, 1), between(-0.7, 1), between(-1, 1)).normalize().multiplyScalar(size * Math.cbrt(random()));
        const depth = v.length() / size;
        const c = new THREE.Color(0x707860).lerp(new THREE.Color(0xffffff), Math.min(1, 0.35 + depth * 0.65 + Math.max(0, v.y / size) * 0.2));
        list.push([cx + v.x, cy + v.y, cz + v.z, between(-1.4, 1.4), random() * 6.3, between(-1.2, 1.2), between(0.75, 1.05) * (birch ? 0.8 : 1), c]);
      }
    };
    const arms = birch ? 3 : Math.round(between(4, 6));
    for (let i = 0; i < arms; i++) {
      const a = i / arms * Math.PI * 2 + between(-0.4, 0.4);
      const lean = between(0.35, 0.75) * (birch ? 0.6 : 1);
      const dir = new THREE.Vector3(Math.cos(a) * Math.sin(lean), Math.cos(lean), Math.sin(a) * Math.sin(lean));
      const length = h * between(0.32, 0.45);
      const start = stem - between(0, 0.6);
      const arm = mesh(trunkShape(length, radius * 0.6, radius * 0.12, 0.2, 0.05, 7), wood, 0, start, 0, tree);
      arm.quaternion.setFromUnitVectors(up, dir);
      arm.castShadow = true;
      const end = dir.clone().multiplyScalar(length).add(new THREE.Vector3(0, start, 0));
      const mid = dir.clone().multiplyScalar(length * 0.55).add(new THREE.Vector3(0, start, 0));
      clump(end.x, end.y, end.z, h * 0.16, birch ? 28 : 38);
      clump(mid.x * 1.2, mid.y + 0.3, mid.z * 1.2, h * 0.12, birch ? 12 : 18);
    }
    clump(0, stem + h * 0.42, 0, h * 0.2, birch ? 26 : 46);              // the crown top
    cards(leafCard, leaves, list, true, tree);
    return tree;
  }

  // the wall of trees around the clearing
  for (let i = 0; i < 70; i++) {
    const s = freeSpot(C + 0.5, C + 22, 1.6);
    if (!s) continue;
    const r = Math.hypot(...s);
    const roll = random();
    const tree = roll < 0.55 ? spruce(s[0], s[1], between(8, 13) * (0.8 + smooth(C, C + 20, r) * 0.3))
      : broadleaf(s[0], s[1], between(6.5, 10), roll > 0.82);
    if (r < C + 14) tall.push(tree);
  }
  // far away: a dark forest that fades into the evening haze
  const farTrees = [];
  for (let i = 0; i < 420; i++) {
    const [x, z] = spot(C + 20, R - 8);
    if (distanceToLine(x, z, path) < 2) continue;
    farTrees.push([x, height(x, z) - 0.2, z, between(9, 16)]);
  }
  const silhouette = cardPicture(256, (g, s) => {
    g.strokeStyle = '#2a2016';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(s / 2, s);
    g.lineTo(s / 2, 4);
    g.stroke();
    for (let y = s - 30; y > 4; y -= 2.5) {
      const t = 1 - y / s, width = (1 - t) * s * 0.42 + 4;
      for (const side of [-1, 1]) {
        g.strokeStyle = `hsl(${between(85, 110)},${between(22, 34)}%,${between(10, 18)}%)`;
        g.lineWidth = between(2, 4);
        g.beginPath();
        g.moveTo(s / 2, y);
        const reach = width * between(0.6, 1);
        g.quadraticCurveTo(s / 2 + side * reach * 0.6, y - 4, s / 2 + side * reach, y + reach * 0.25);
        g.stroke();
      }
    }
  });
  const farMaterial = cardMaterial(silhouette, { roughness: 1, env: 0.2 });
  const farCard = new THREE.PlaneGeometry(1, 1);
  farCard.translate(0, 0.5, 0);
  for (const turn of [0, Math.PI / 2]) {
    scatter(farCard, farMaterial, farTrees.length, (d, i) => {
      const [x, y, z, h] = farTrees[i];
      d.position.set(x, y, z);
      d.scale.set(h * 0.5, h * 1.05, 1);
      d.rotation.y = i * 1.7 + turn;
      return new THREE.Color(0xffffff).lerp(new THREE.Color(0x8a8a70), (i % 7) / 10);
    });
  }

  // ---------- Grass, ferns and flowers ----------

  const blades = [];
  for (let i = 0; i < 32000 * QUALITY.detail; i++) {
    const r = half + 2.2 + Math.pow(random(), 1.4) * (C + 6 - half);
    const a = random() * Math.PI * 2;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!free(x, z, -0.25) || r < half + 2.15) continue;
    const thick = smooth(C + 6, C - 1, r) * (0.5 + 0.5 * (fbm(x * 0.4, z * 0.4, 2) + 1) / 2);
    if (random() > thick + 0.1) continue;
    blades.push([x, height(x, z) - 0.03, z, between(0.5, 1.35) * (0.6 + thick * 0.5)]);
  }
  k.grass(blades, { base: 0x4e6428, tip: 0xbcb85a, height: 0.5, width: 0.09, wind: 0.8 });

  // reeds around the pond
  const reeds = [];
  for (let i = 0; i < 500; i++) {
    const [x, z] = polar(random() * 6.3, pondR + between(-0.3, 0.7));
    reeds.push([x + pond[0], height(x + pond[0], z + pond[1]), z + pond[1], between(1.6, 2.8)]);
  }
  k.grass(reeds, { base: 0x3a4a22, tip: 0x9a9a52, height: 0.6, width: 0.05, wind: 0.5 });

  const fronds = [];
  for (let i = 0; i < 40; i++) {
    const s = freeSpot(half + 4, C + 10, 0.3);
    if (!s) continue;
    const size = between(0.7, 1.25), y = height(...s) - 0.05;
    const count = Math.round(between(6, 9));
    for (let j = 0; j < count; j++) {
      const c = new THREE.Color(0xffffff).lerp(new THREE.Color(0xb8b070), between(0, 0.6));
      fronds.push([s[0], y, s[1], between(-0.3, 0.3), j / count * 6.3 + between(-0.2, 0.2), between(-0.15, 0.2), size * between(0.8, 1.1), c]);
    }
  }
  cards(frondCard, fernMaterial, fronds, true);

  // small wildflowers in the grass
  const petals = new THREE.IcosahedronGeometry(0.05, 0);
  const flowers = [];
  for (let i = 0; i < 260; i++) {
    const s = freeSpot(half + 2.8, C + 2, 0);
    if (s) flowers.push([s[0], height(...s) + between(0.25, 0.45), s[1], pick([0xf4ecd8, 0xe8c84a, 0xb88ad0, 0xf0f0f0])]);
  }
  scatter(petals, pbr(0xffffff, { roughness: 0.7, env: 0.2 }), flowers.length, (d, i) => {
    const [x, y, z, c] = flowers[i];
    d.position.set(x, y, z);
    d.scale.set(1.2, 0.5, 1.2);
    return c;
  });

  // ---------- The pond ----------

  const water = mesh(new THREE.CircleGeometry(pondR + 0.4, 48), k.water({
    deep: 0x1c2618, shallow: 0x4a5236, sparkle: 0xffd496, opacity: 0.95, scale: 0.9, speed: 0.5, sky: 0xf0b878, mirror: 0.75,
  }), pond[0], -0.32, pond[1]);
  water.rotation.x = -Math.PI / 2;
  const pad = new THREE.CircleGeometry(0.28, 14, 0.3, Math.PI * 2 - 0.3);
  pad.rotateX(-Math.PI / 2);
  const padMaterial = pbr(0x4a6a2a, { roughness: 0.5, env: 0.8 });
  for (let i = 0; i < 9; i++) {
    const [x, z] = polar(random() * 6.3, between(0.4, pondR - 0.3));
    const p = mesh(pad, padMaterial, pond[0] + x, -0.31, pond[1] + z);
    p.rotation.y = random() * 6;
    p.scale.setScalar(between(0.7, 1.3));
  }
  for (let i = 0; i < 7; i++) {
    const [x, z] = polar(random() * 6.3, pondR + between(0.3, 1.1));
    rock(pond[0] + x, pond[1] + z, between(0.25, 0.5));
  }

  // ---------- Fallen logs and a stump ----------

  function log(x, z, length, radius, turn) {
    const holder = group();
    standOn(holder, x, z, radius * 0.3);
    holder.position.y += radius;
    holder.rotation.y = turn;
    const body = mesh(trunkShape(length, radius, radius * 0.9, 0.05, 0.06, 12), beechWood, 0, 0, 0, holder);
    body.rotation.z = Math.PI / 2;
    body.position.x = length / 2;
    body.castShadow = body.receiveShadow = true;
    for (const side of [-1, 1]) {
      const end = mesh(new THREE.CircleGeometry(radius * 0.92, 18), woodEnd, side * length / 2, 0, 0, holder);
      end.rotation.y = side * Math.PI / 2;
    }
    return holder;
  }
  log(...polar(1.75, half + 5.5), 2.8, 0.3, 0.6);
  log(...polar(2.95, half + 5.0), 2.2, 0.26, -0.5);
  const stump = mesh(trunkShape(0.6, 0.5, 0.42, 0.02, 0.12, 14), spruceWood);
  standOn(stump, ...polar(-2.3, half + 5.4), 0.05);
  stump.castShadow = stump.receiveShadow = true;
  const top = mesh(new THREE.CircleGeometry(0.43, 18), woodEnd, stump.position.x, stump.position.y + 0.6, stump.position.z);
  top.rotation.x = -Math.PI / 2;

  // ---------- The campfire ----------

  const fire = group();
  standOn(fire, ...camp, 0);
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2;
    const s = mesh(pick(rockShapes), rockMaterial, Math.cos(a) * 0.55, 0.05, Math.sin(a) * 0.55, fire);
    s.scale.set(0.2, 0.17, 0.16);
    s.rotation.y = -a;
    s.castShadow = true;
  }
  for (let i = 0; i < 4; i++) {                            // logs leaning together
    const a = i / 4 * Math.PI * 2 + 0.4;
    const l = mesh(trunkShape(0.85, 0.07, 0.05, 0.05, 0.05, 7), beechWood, Math.cos(a) * 0.34, 0, Math.sin(a) * 0.34, fire);
    l.quaternion.setFromUnitVectors(up, new THREE.Vector3(-Math.cos(a) * 0.6, 0.8, -Math.sin(a) * 0.6).normalize());
    l.castShadow = true;
  }
  const embers = mesh(new THREE.CircleGeometry(0.4, 16), k.glow(0xff5a1a), 0, 0.03, 0, fire);
  embers.rotation.x = -Math.PI / 2;
  const flamePicture = cardPicture(64, (g, s) => {
    const fade = g.createRadialGradient(s / 2, s * 0.68, 1, s / 2, s * 0.6, s / 2);
    fade.addColorStop(0, 'rgba(255,250,210,1)');
    fade.addColorStop(0.3, 'rgba(255,190,70,0.9)');
    fade.addColorStop(0.65, 'rgba(255,90,20,0.45)');
    fade.addColorStop(1, 'rgba(255,40,0,0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, s, s);
  });
  const flames = [];
  for (let i = 0; i < 7; i++) {
    const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: flamePicture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    f.userData = { phase: random() * 6, x: between(-0.12, 0.12), z: between(-0.12, 0.12) };
    fire.add(f);
    flames.push(f);
  }
  const smokes = [];
  for (let i = 0; i < 6; i++) {
    const puff = k.dot(0x6a625a, 0.6, 0, 0, 0, 0.25, fire, false);
    puff.userData.age = i / 6;
    smokes.push(puff);
  }
  const fireLight = new THREE.PointLight(0xff8a3a, 1.6, 9, 1.6);
  fireLight.position.set(0, 0.8, 0);
  fire.add(fireLight);
  animate(dt => {
    const t = k.now();
    for (const f of flames) {
      const u = f.userData, p = (t * 1.6 + u.phase) % 1;
      f.position.set(u.x, 0.2 + p * 0.55, u.z);
      const size = (1 - p) * 0.55 + 0.1;
      f.scale.set(size * 0.7, size * 1.1, 1);
      f.material.opacity = Math.sin(p * Math.PI) * 0.95;
    }
    for (const puff of smokes) {
      const age = (puff.userData.age + dt * 0.18) % 1;
      puff.userData.age = age;
      puff.position.set(Math.sin(age * 4 + t * 0.3) * 0.2 * age, 0.9 + age * 3.2, age * 0.6);
      puff.scale.setScalar(0.4 + age * 1.6);
      puff.material.opacity = Math.sin(age * Math.PI) * 0.18;
    }
    fireLight.intensity = 1.4 + Math.sin(t * 13) * 0.15 + Math.sin(t * 23.7) * 0.12 + Math.sin(t * 5.3) * 0.1;
    embers.material.color.setHSL(0.04, 1, 0.45 + Math.sin(t * 7) * 0.05);
  });

  // ---------- Small things on the forest floor ----------

  // Is this spot outside the pit (with a little gap) and on dry land?
  const clearOfPit = (x, z, gap = 0.5) => Math.max(Math.abs(x), Math.abs(z)) > half + gap &&
    Math.hypot(x - pond[0], z - pond[1]) > pondR + 0.6;

  // pine cones lying around under the trees
  const cone = new THREE.ConeGeometry(0.07, 0.2, 7, 3);
  const cp = cone.attributes.position;
  for (let i = 0; i < cp.count; i++) { // scales sticking out in rings
    const ring = Math.abs(Math.sin(cp.getY(i) * 70));
    cp.setX(i, cp.getX(i) * (1 + ring * 0.35));
    cp.setZ(i, cp.getZ(i) * (1 + ring * 0.35));
  }
  cone.computeVertexNormals();
  scatter(cone, pbr(0x6a4428, { roughness: 0.95 }), 70, d => {
    let x, z;
    do { [x, z] = spot(half + 1.2, C + 8); } while (!clearOfPit(x, z));
    d.position.set(x, height(x, z) + 0.05, z);
    d.rotation.set(Math.PI / 2 + between(-0.3, 0.3), random() * 6, between(-0.3, 0.3));
    d.scale.setScalar(between(0.8, 1.3));
    return pick([0xffffff, 0xd8c0a0, 0xb89870]);
  }, { shadow: true });

  // little clusters of mushrooms: a stem and a cap, a few together
  const stemShape = new THREE.CylinderGeometry(0.018, 0.026, 0.12, 6);
  stemShape.translate(0, 0.06, 0);
  const capShape = new THREE.SphereGeometry(0.06, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  capShape.scale(1, 0.7, 1);
  capShape.translate(0, 0.115, 0);
  const shroomSpots = [];
  for (let i = 0; i < 18; i++) {
    let x, z;
    do { [x, z] = spot(half + 1.5, C + 6); } while (!clearOfPit(x, z, 1));
    const capColor = pick([0xc8582a, 0xd8a050, 0xf0e0c0, 0xa04020]);
    for (let j = 0; j < 3 + Math.floor(random() * 4); j++) {
      const mx = x + between(-0.25, 0.25), mz = z + between(-0.25, 0.25);
      shroomSpots.push([mx, height(mx, mz), mz, between(0.6, 1.4), capColor]);
    }
  }
  scatter(stemShape, pbr(0xeee4d0, { roughness: 0.8 }), shroomSpots.length, (d, i) => {
    const [x, y, z, size] = shroomSpots[i];
    d.position.set(x, y, z);
    d.rotation.set(between(-0.15, 0.15), 0, between(-0.15, 0.15));
    d.scale.setScalar(size);
  });
  scatter(capShape, pbr(0xffffff, { roughness: 0.45, env: 0.8 }), shroomSpots.length, (d, i) => {
    const [x, y, z, size, color] = shroomSpots[i];
    d.position.set(x, y, z);
    d.rotation.set(between(-0.15, 0.15), 0, between(-0.15, 0.15));
    d.scale.setScalar(size);
    return color;
  }, { shadow: true });

  // pebbles along the edge of the pit
  scatter(lumpy(0.06, 0.4, 1, 0.6), pbr(0x8a8478, { roughness: 0.85 }), 90, d => {
    const side = Math.floor(random() * 4), t = between(-half - 0.6, half + 0.6), out = half + between(0.15, 0.7);
    const [x, z] = side === 0 ? [t, out] : side === 1 ? [t, -out] : side === 2 ? [out, t] : [-out, t];
    d.position.set(x, height(x, z) + 0.02, z);
    d.rotation.set(random() * 3, random() * 3, random() * 3);
    d.scale.setScalar(between(0.5, 1.6));
    return pick([0xffffff, 0xc8c0b0, 0xa09a90, 0xd8d0c0]);
  }, { shadow: true });

  // ---------- Light and air ----------

  // golden shafts of light falling between the trees
  const sunTurn = Math.atan2(SUN.x, SUN.z);
  for (let i = 0; i < 7; i++) {
    const [x, z] = spot(half + 3, C + 6);
    k.ray(0xffb860, x, 9 + random() * 3, z, between(0.8, 1.8), between(14, 20), 1.0, sunTurn + Math.PI / 2, between(0.05, 0.09));
  }

  // dust glittering in the sunlight
  const dust = k.specks(0xffd49a, 320, () => {
    const [x, z] = spot(half + 1, C + 5);
    return new THREE.Vector3(x, between(0.3, 5), z);
  }, 0.09, 0.7);
  animate(() => {
    dust.rotation.y = k.now() * 0.01;
    dust.position.y = Math.sin(k.now() * 0.4) * 0.15;
  });

  // fireflies waking up at the edge of the wood
  const flies = [];
  for (let i = 0; i < 26; i++) {
    const [x, z] = spot(C - 2, C + 6);
    const f = k.dot(0xd8ff70, 0.3, x, 0, z, 0);
    f.userData = { x, z, y: height(x, z) + between(0.4, 1.6), phase: random() * 10, speed: between(0.3, 0.7) };
    flies.push(f);
  }
  animate(() => {
    const t = k.now();
    for (const f of flies) {
      const u = f.userData;
      f.position.set(u.x + Math.sin(t * u.speed + u.phase) * 0.6, u.y + Math.sin(t * 0.9 + u.phase) * 0.25, u.z + Math.cos(t * u.speed * 0.8 + u.phase) * 0.6);
      f.material.opacity = Math.max(0, Math.sin(t * 1.3 + u.phase * 3)) * 0.9;
    }
  });

  // leaves twirling down from the trees
  const leafMaterial = cardMaterial(oneLeaf, { roughness: 0.8 });
  const fallingLeaves = [];
  for (let i = 0; i < 40; i++) {
    const [x, z] = spot(half + 2, C + 4);
    fallingLeaves.push({ x, z, y: between(0, 9), phase: random() * 6, speed: between(0.5, 0.9), color: pick([0xffffff, 0xffd08a, 0xd8e070, 0xf0a060]) });
  }
  const leafCopies = scatter(new THREE.PlaneGeometry(0.16, 0.16), leafMaterial, fallingLeaves.length, (d, i) => fallingLeaves[i].color);
  const dummy = new THREE.Object3D();
  animate(dt => {
    const t = k.now();
    fallingLeaves.forEach((l, i) => {
      l.y -= dt * l.speed;
      if (l.y < height(l.x, l.z)) l.y = between(7, 10);
      dummy.position.set(l.x + Math.sin(t * 1.3 + l.phase) * 0.6, l.y, l.z + Math.cos(t + l.phase) * 0.4);
      dummy.rotation.set(t * 2 + l.phase, t * 1.4, t * 0.7 + l.phase);
      dummy.updateMatrix();
      leafCopies.setMatrixAt(i, dummy.matrix);
    });
    leafCopies.instanceMatrix.needsUpdate = true;
  });

  // birds flying home far away
  const wing = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.5, 0, 0.12), new THREE.Vector3(0, 0, 0.25)]);
  const birdMaterial = new THREE.MeshBasicMaterial({ color: 0x2a2018, side: THREE.DoubleSide });
  for (let i = 0; i < 6; i++) {
    const bird = group();
    const left = mesh(wing, birdMaterial, 0, 0, 0, bird), right = mesh(wing, birdMaterial, 0, 0, 0, bird);
    right.scale.x = -1;
    const radius = between(40, 60), height0 = between(16, 24), speed = between(0.04, 0.06), phase = random() * 6;
    bird.scale.setScalar(1.6);
    animate(() => {
      const t = k.now(), a = phase + t * speed;
      bird.position.set(Math.cos(a) * radius, height0 + Math.sin(t * 0.3 + phase), Math.sin(a) * radius);
      bird.rotation.y = -a;
      const flap = Math.sin(t * 9 + phase) * 0.6;
      left.rotation.z = flap;
      right.rotation.z = -flap;
    });
  }

  k.finishShadows();
}
