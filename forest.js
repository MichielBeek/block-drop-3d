// The Forest theme: a sunny clearing deep in the woods.
// "kit" holds the shared helper functions from scenery.js.

function buildForest(half, kit) {
  const { root, random, between, pick, animate, tall, lambert, basic,
          mesh, group, ball, glowSprite, sky } = kit;
  const px = half + 6, pz = -3, R = 3; // where the pond is, and how big
  const deerSpots = [[-(half + 5.2), -7], [-(half + 6.5), -3.8]];

  // A random spot around the pit that is not in the pond or on top of a deer.
  function spot(from, to) {
    let x, z;
    do [x, z] = kit.spot(from, to);
    while (Math.hypot(x - px, z - pz) < R + 0.8 ||
           deerSpots.some(([dx, dz]) => Math.hypot(x - dx, z - dz) < 2));
    return [x, z];
  }
  const paint = BlockLooks.paint;
  const TAU = Math.PI * 2;
  let time = 0;
  const wind = { value: 0 };
  animate(dt => { time += dt; wind.value = time; });

  // Makes a material's shape sway in the wind. With "rooted", the bottom stays put.
  function swaying(material, amount, rooted) {
    material.onBeforeCompile = shader => {
      shader.uniforms.wind = wind;
      shader.vertexShader = 'uniform float wind;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float phase = instanceMatrix[3].x * 0.9 + instanceMatrix[3].z * 0.7;
         float bend = sin(wind * 1.7 + phase) * ${amount.toFixed(3)} ${rooted ? '* position.y' : ''};
         transformed.x += bend;
         transformed.z += bend * 0.6;`);
    };
    material.customProgramCacheKey = () => `sway ${amount} ${rooted}`;
    return material;
  }

  // Many copies of one shape, drawn in one go (which is fast).
  function many(geometry, material, count, place, parent = root) {
    const copies = new THREE.InstancedMesh(geometry, material, count);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    for (let i = 0; i < count; i++) {
      dummy.position.set(0, 0, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      const tint = place(dummy, i);
      dummy.updateMatrix();
      copies.setMatrixAt(i, dummy.matrix);
      if (tint !== undefined) copies.setColorAt(i, color.set(tint));
    }
    copies.frustumCulled = false;
    parent.add(copies);
    return copies;
  }

  // Joins several shapes into one.
  function merge(shapes) {
    const position = [], normal = [], uv = [], index = [];
    let offset = 0;
    for (const shape of shapes) {
      position.push(...shape.attributes.position.array);
      normal.push(...shape.attributes.normal.array);
      uv.push(...shape.attributes.uv.array);
      index.push(...Array.from(shape.index.array, i => i + offset));
      offset += shape.attributes.position.count;
      shape.dispose();
    }
    const result = new THREE.BufferGeometry();
    result.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    result.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    result.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    result.setIndex(index);
    return result;
  }

  // ---------- Painted pictures ----------

  function leafShape(g, x, y, length, width, angle, shade) {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.fillStyle = shade;
    g.beginPath();
    g.moveTo(-length, 0);
    g.quadraticCurveTo(0, -width * 2, length, 0);
    g.quadraticCurveTo(0, width * 2, -length, 0);
    g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.25)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(-length, 0);
    g.lineTo(length, 0);
    g.stroke();
    g.restore();
  }

  // A bunch of leaves on a see-through background; the color is added later.
  const bunch = paint((g, s) => {
    for (let i = 0; i < 170; i++) {
      const a = random() * TAU, r = Math.sqrt(random()) * s * 0.4;
      const light = Math.round(between(150, 255));
      leafShape(g, s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r,
                between(10, 17), between(4, 7), random() * TAU, `rgb(${light},${light},${light})`);
    }
  }, 256);

  const frondPicture = paint((g, s) => {
    g.strokeStyle = '#c9c9c9';
    g.lineWidth = 4;
    g.beginPath(); g.moveTo(s / 2, s); g.lineTo(s / 2, 4); g.stroke();
    for (let y = s - 14; y > 8; y -= 9) {
      const reach = 8 + 48 * Math.sin((y / s) * Math.PI * 0.85);
      for (const side of [-1, 1]) {
        leafShape(g, s / 2 + side * reach / 2, y - 6, reach / 2, 4, side * -0.45 + (side < 0 ? Math.PI : 0), '#f0f0f0');
      }
    }
  }, 128);

  const needles = paint((g, s) => {
    g.fillStyle = '#b8b8b8'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 700; i++) {
      const x = random() * s, y = random() * s;
      const light = Math.round(between(110, 255));
      g.strokeStyle = `rgb(${light},${light},${light})`;
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + between(-4, 4), y + between(6, 14)); g.stroke();
    }
  }, 128);
  needles.wrapS = THREE.RepeatWrapping;
  needles.repeat.set(5, 1);

  const barkPicture = paint((g, s) => {
    g.fillStyle = '#7a5536'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 90; i++) {
      g.strokeStyle = pick(['#4d3220', '#93694a', '#5e3f28']);
      g.lineWidth = between(1, 4);
      const x = random() * s, y = random() * s;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + between(-4, 4), y + between(10, 45)); g.stroke();
    }
  }, 128);

  const shadowPicture = paint((g, s) => {
    const fade = g.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
    fade.addColorStop(0, 'rgba(10,25,5,0.6)');
    fade.addColorStop(1, 'rgba(10,25,5,0)');
    g.fillStyle = fade; g.fillRect(0, 0, s, s);
  }, 64);

  // The forest floor: one large painting with moss, a path, flowers and sun spots.
  const REACH = 45;
  const floorPicture = paint((g, s) => {
    const dot = (color, x, y, r) => {
      g.fillStyle = color;
      g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    };
    const patch = (rgb, x, y, r, alpha) => {
      const fade = g.createRadialGradient(x, y, 0, x, y, r);
      fade.addColorStop(0, `rgba(${rgb},${alpha})`);
      fade.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = fade;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    };
    const toPixel = v => (v / REACH + 1) * s / 2;
    g.fillStyle = '#4f7f33'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 260; i++) {
      patch(pick(['42,88,30', '120,160,55', '95,130,40', '60,70,30', '150,170,70']),
            random() * s, random() * s, between(25, 110), 0.55);
    }
    // winding dirt paths leading away from the pit
    for (const start of [2.2, 5.4]) {
      let angle = start;
      for (let r = half + 2; r < REACH; r += 0.35) {
        angle += Math.sin(r * 0.5) * 0.025;
        const x = toPixel(Math.cos(angle) * r), y = toPixel(Math.sin(angle) * r);
        patch('140,104,62', x, y, between(20, 28), 0.7);
        if (random() < 0.35) dot(pick(['#b59a72', '#7d5c39']), x + between(-14, 14), y + between(-14, 14), between(1, 3));
      }
    }
    // blades of grass
    for (let i = 0; i < 16000; i++) {
      const x = random() * s, y = random() * s;
      g.strokeStyle = pick(['#6fa03f', '#3d6a27', '#88b84c', '#5c8c36']);
      g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + between(-3, 3), y - between(3, 9)); g.stroke();
    }
    for (let i = 0; i < 1100; i++) { // fallen leaves
      leafShape(g, random() * s, random() * s, between(3, 6), between(1.5, 3), random() * TAU,
                pick(['#c68a2e', '#a85a25', '#d9b440', '#7c5a2a']));
    }
    for (let i = 0; i < 140; i++) { // clusters of tiny flowers
      const x = random() * s, y = random() * s, color = pick(['#ffffff', '#ffe86b', '#d7a6ff', '#ff9ac0']);
      for (let k = 0; k < 6; k++) dot(color, x + between(-16, 16), y + between(-16, 16), between(1.2, 2.6));
    }
    for (let i = 0; i < 90; i++) { // sunlight falling through the leaves
      patch('255,240,160', random() * s, random() * s, between(14, 55), 0.28);
    }
    patch('20,30,10', s / 2, s / 2, toPixel(half + 2.5) - s / 2, 0.45);
  }, 2048);

  // ---------- Sky and ground ----------

  sky(0x4f93d6, 0xd6ecc4, 0x35532a);
  mesh(new THREE.CircleGeometry(150, 48), lambert(0x47702f), 0, -0.09, 0).rotation.x = -Math.PI / 2;
  const ground = mesh(new THREE.CircleGeometry(REACH, 72), lambert(0xffffff, { map: floorPicture }), 0, -0.06, 0);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;

  const flatSquare = new THREE.PlaneGeometry(1, 1);
  flatSquare.rotateX(-Math.PI / 2);
  const shade = basic(0xffffff, { map: shadowPicture, transparent: true, depthWrite: false });
  function shadow(parent, size, x = 0, z = 0) {
    mesh(flatSquare, shade, x, 0.01, z, parent).scale.set(size, 1, size);
  }

  // ---------- Rocks ----------

  // A lumpy rock with moss on top.
  const stoneShape = new THREE.IcosahedronGeometry(1, 1);
  {
    const p = stoneShape.attributes.position;
    const colors = [];
    const grey = new THREE.Color(0x8e938a), moss = new THREE.Color(0x5d8a34);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const lump = 1 + 0.22 * Math.sin(x * 5.3 + z * 3.1) * Math.cos(y * 4.7);
      p.setXYZ(i, x * lump, y * lump, z * lump);
      const c = grey.clone().lerp(moss, Math.max(0, Math.min(1, (y - 0.25) * 2)));
      colors.push(c.r, c.g, c.b);
    }
    stoneShape.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    stoneShape.computeVertexNormals();
  }
  const stone = lambert(0xffffff, { vertexColors: true, flatShading: true });
  function boulder(x, z, size, parent = root) {
    const b = mesh(stoneShape, stone, x, size * 0.25, z, parent);
    b.scale.set(size * between(0.9, 1.3), size * between(0.6, 0.85), size * between(0.9, 1.3));
    b.rotation.y = random() * TAU;
  }
  for (let i = 0; i < 46; i++) { // the ring around the pit
    const a = i / 46 * TAU, r = half * 1.42 + 0.5;
    boulder(Math.cos(a) * r, Math.sin(a) * r, between(0.24, 0.42));
  }
  for (let i = 0; i < 26; i++) {
    const [x, z] = spot(half + 4, half + 22);
    shadow(root, 2.6, x, z);
    boulder(x, z, between(0.5, 1.1));
    boulder(x + between(-1, 1), z + between(-1, 1), between(0.2, 0.45));
  }

  // ---------- Trees ----------

  const bark = lambert(0xffffff, { map: barkPicture });
  const trunk = new THREE.CylinderGeometry(0.2, 0.38, 2.4, 9);
  trunk.translate(0, 1.2, 0);
  const card = new THREE.PlaneGeometry(1.5, 1.5);
  const foliage = [0x6fae35, 0x4e8f2c, 0x98b83a, 0xd9912b, 0xc25a28].map(color => swaying(
    lambert(color, {
      map: bunch, alphaTest: 0.45, side: THREE.DoubleSide, emissive: color, emissiveIntensity: 0.18,
    }), 0.07, false));

  function leafyTree(tree) {
    mesh(trunk, bark, 0, 0, 0, tree);
    const leaves = pick([0, 0, 1, 1, 2, 2, 3, 4]);
    for (const [dx, dy, dz, r] of [[0, 3.2, 0, 1.35], [0.9, 2.6, 0.4, 0.9], [-0.9, 2.8, -0.3, 0.95]]) {
      many(card, foliage[leaves], Math.round(r * 15), d => {
        const a = random() * TAU, up = between(-0.6, 1), out = Math.sqrt(1 - up * up) * r;
        d.position.set(dx + Math.cos(a) * out, dy + up * r * 0.75, dz + Math.sin(a) * out);
        d.rotation.set(-Math.PI / 2 + between(-0.8, 0.8), between(-0.8, 0.8), random() * TAU);
        d.scale.setScalar(between(0.7, 1.15) * r * 0.85);
      }, tree);
    }
  }

  // A pine is a stack of ragged cones.
  const tier = new THREE.ConeGeometry(1, 1, 22, 1, true);
  {
    const p = tier.attributes.position;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) > 0) continue;
      const a = Math.atan2(p.getZ(i), p.getX(i));
      const step = Math.round(a / (TAU / 22));
      const long = step % 2 === 0;
      p.setXYZ(i, p.getX(i) * (long ? 1.12 : 0.74), p.getY(i) + (long ? -0.16 : 0.06), p.getZ(i) * (long ? 1.12 : 0.74));
    }
    tier.computeVertexNormals();
  }
  const pine = [0x3f7d45, 0x2f6a3c, 0x558f44].map(color => lambert(color, {
    map: needles, side: THREE.DoubleSide, emissive: color, emissiveIntensity: 0.1,
  }));

  function pineTree(tree) {
    mesh(trunk, bark, 0, 0, 0, tree).scale.set(0.9, 0.7, 0.9);
    const color = pick(pine);
    for (let k = 0; k < 6; k++) {
      const width = 1.75 - k * 0.25;
      const cone = mesh(tier, color, 0, 1.35 + k * 0.6, 0, tree);
      cone.scale.set(width, 1.15, width);
      cone.rotation.y = k * 0.7;
    }
  }

  const planted = [];
  for (let i = 0; i < 200 && planted.length < 95; i++) {
    const [x, z] = planted.length < 34 ? spot(half + 7.5, half + 14) : spot(half + 14, half + 42);
    if (planted.some(([px, pz]) => Math.hypot(px - x, pz - z) < 2.8)) continue;
    planted.push([x, z]);
    const tree = group(x, 0, z);
    shadow(tree, 4.6);
    if (random() < 0.45) pineTree(tree); else leafyTree(tree);
    tree.scale.setScalar(between(0.8, 1.3));
    tall.push(tree);
  }

  // ---------- Undergrowth ----------

  // Bushes
  for (let i = 0; i < 34; i++) {
    const [x, z] = spot(half + 4.5, half + 24);
    const bush = group(x, 0, z);
    shadow(bush, 2.4);
    many(card, foliage[pick([0, 1, 1, 2])], 12, d => {
      d.position.set(between(-0.6, 0.6), between(0.15, 0.75), between(-0.6, 0.6));
      d.rotation.set(-Math.PI / 2 + between(-0.9, 0.9), between(-0.9, 0.9), random() * TAU);
      d.scale.setScalar(between(0.4, 0.7));
    }, bush);
  }

  // Ferns: arching fronds around a middle
  const fronds = [];
  for (let i = 0; i < 8; i++) {
    const frond = new THREE.PlaneGeometry(0.55, 1, 1, 7);
    const p = frond.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const t = p.getY(k) + 0.5; // 0 at the root, 1 at the tip
      p.setXYZ(k, p.getX(k), Math.sin(t * 2.2) * 0.75, t * 1.15);
    }
    frond.computeVertexNormals();
    frond.rotateY(i / 8 * TAU);
    fronds.push(frond);
  }
  const fern = swaying(lambert(0xffffff, {
    map: frondPicture, alphaTest: 0.4, side: THREE.DoubleSide, emissive: 0x1c3a10,
  }), 0.09, true);
  many(merge(fronds), fern, 110, d => {
    const [x, z] = spot(half * 1.45 + 1.4, half + 20);
    d.position.set(x, 0, z);
    d.rotation.y = random() * TAU;
    d.scale.setScalar(between(0.45, 1.1));
    return pick([0x5f9a35, 0x77b342, 0x4a8230]);
  });

  // Tufts of grass: five thin blades each
  const blades = [];
  for (let i = 0; i < 5; i++) {
    const blade = new THREE.PlaneGeometry(0.07, 0.5, 1, 2);
    blade.translate(0, 0.25, 0);
    const p = blade.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const t = p.getY(k) / 0.5;
      p.setXYZ(k, p.getX(k) * (1 - t * 0.9), p.getY(k), t * t * 0.18);
    }
    blade.translate(0, 0, 0.05);
    blade.rotateY(i / 5 * TAU);
    blades.push(blade);
  }
  const turf = swaying(lambert(0xffffff, { side: THREE.DoubleSide, emissive: 0x233d12 }), 0.22, true);
  many(merge(blades), turf, 2200, d => {
    const [x, z] = spot(half * 1.45 + 0.8, half + 22);
    d.position.set(x, 0, z);
    d.rotation.y = random() * TAU;
    d.scale.setScalar(between(0.45, 1.25));
    return pick([0x7fb446, 0x9acb52, 0x5f9636, 0xb5c55a]);
  });

  // Flowers on short stems
  const blossom = paint((g, s) => {
    g.fillStyle = '#ffffff';
    for (let i = 0; i < 7; i++) {
      leafShape(g, s / 2 + Math.cos(i / 7 * TAU) * 15, s / 2 + Math.sin(i / 7 * TAU) * 15,
                15, 6, i / 7 * TAU, '#ffffff');
    }
    g.fillStyle = '#d99a00';
    g.beginPath(); g.arc(s / 2, s / 2, 8, 0, TAU); g.fill();
  }, 64);
  const head = new THREE.PlaneGeometry(0.34, 0.34);
  head.rotateX(-Math.PI / 2);
  const petals = swaying(basic(0xffffff, { map: blossom, alphaTest: 0.4, side: THREE.DoubleSide }), 0.05, false);
  const meadows = Array.from({ length: 26 }, () => spot(half * 1.45 + 1.5, half + 14));
  const colors = meadows.map(() => pick([0xffffff, 0xffe45c, 0xc99bff, 0xff8fb4, 0x8fc9ff]));
  many(head, petals, 330, (d, i) => {
    const m = i % meadows.length;
    d.position.set(meadows[m][0] + between(-1, 1), between(0.22, 0.4), meadows[m][1] + between(-1, 1));
    d.rotation.set(between(-0.3, 0.3), random() * TAU, between(-0.3, 0.3));
    d.scale.setScalar(between(0.7, 1.2));
    return colors[m];
  });

  // Toadstools in little families
  const cap = new THREE.SphereGeometry(0.32, 16, 8, 0, TAU, 0, Math.PI / 2);
  const stem = new THREE.CylinderGeometry(0.09, 0.13, 0.36, 8);
  const red = lambert(0xd0342c, { emissive: 0x3a0805 }), tan = lambert(0xc98a45), cream = lambert(0xfff3d8);
  function toadstool(parent, x, y, z, size, color) {
    const t = group(x, y, z, parent);
    mesh(stem, cream, 0, 0.18, 0, t);
    mesh(cap, color, 0, 0.3, 0, t);
    if (color === red) {
      for (let d = 0; d < 6; d++) {
        const a = d * 2.4, r = 0.08 + (d % 3) * 0.08;
        ball(cream, 0.04, Math.cos(a) * r, 0.3 + Math.sqrt(0.1 - r * r), Math.sin(a) * r, t);
      }
    }
    t.scale.setScalar(size);
    t.rotation.set(between(-0.15, 0.15), 0, between(-0.15, 0.15));
  }
  for (let i = 0; i < 14; i++) {
    const [x, z] = spot(half * 1.45 + 1.4, half + 11);
    const color = random() < 0.65 ? red : tan;
    toadstool(root, x, 0, z, between(0.9, 1.5), color);
    toadstool(root, x + between(0.35, 0.7), 0, z + between(-0.4, 0.4), between(0.4, 0.8), color);
    toadstool(root, x - between(0.2, 0.5), 0, z + between(0.3, 0.6), between(0.35, 0.6), color);
  }

  // A fallen log and a tree stump
  const rings = paint((g, s) => {
    g.fillStyle = '#d2a671'; g.fillRect(0, 0, s, s);
    g.strokeStyle = '#8a6038';
    for (let r = 6; r < 60; r += 7) {
      g.lineWidth = between(1, 3);
      g.beginPath(); g.arc(s / 2 + between(-2, 2), s / 2 + between(-2, 2), r, 0, TAU); g.stroke();
    }
    g.lineWidth = 10; g.strokeStyle = '#5e3f28';
    g.beginPath(); g.arc(s / 2, s / 2, 61, 0, TAU); g.stroke();
  }, 128);
  const wood = [bark, lambert(0xffffff, { map: rings }), lambert(0xffffff, { map: rings })];
  const log = group(-(half + 4.6), 0, 1.5);
  log.rotation.y = 0.6;
  shadow(log, 4.5);
  mesh(new THREE.CylinderGeometry(0.55, 0.62, 4, 14), wood, 0, 0.55, 0, log).rotation.x = Math.PI / 2;
  const mossy = lambert(0x6a9a35, { flatShading: true });
  for (let i = 0; i < 9; i++) {
    ball(mossy, between(0.15, 0.32), between(-0.2, 0.2), 1.05, between(-1.7, 1.7), log).scale.y = 0.1;
  }
  toadstool(log, 0.4, 0.8, 0.7, 0.8, tan);
  toadstool(log, 0.45, 0.75, 1.15, 0.5, tan);
  const stump = group(half + 3.6, 0, 3.2);
  shadow(stump, 2.6);
  mesh(new THREE.CylinderGeometry(0.65, 0.85, 0.9, 12), wood, 0, 0.45, 0, stump);
  toadstool(stump, 0.15, 0.9, 0.1, 0.7, red);

  // ---------- Pond ----------

  const waterPicture = paint((g, s) => {
    const deep = g.createRadialGradient(s / 2, s / 2, 10, s / 2, s / 2, s / 2);
    deep.addColorStop(0, '#123a45');
    deep.addColorStop(0.7, '#24626a');
    deep.addColorStop(1, '#5f8f6a');
    g.fillStyle = deep; g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(200,235,255,0.35)';
    for (let i = 0; i < 40; i++) {
      const x = random() * s, y = random() * s;
      g.lineWidth = between(1, 3);
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 14, y - 3, x + between(18, 44), y); g.stroke();
    }
  }, 256);
  const water = mesh(new THREE.CircleGeometry(R, 40), lambert(0xffffff, { map: waterPicture }), px, 0.015, pz);
  water.rotation.x = -Math.PI / 2;
  for (let i = 0; i < 34; i++) {
    const a = i / 34 * TAU;
    boulder(px + Math.cos(a) * R, pz + Math.sin(a) * R, between(0.2, 0.42));
  }
  const ripples = [0, 0.5].map(offset => {
    const ripple = mesh(new THREE.RingGeometry(0.92, 1, 40),
      basic(0xd8f4ff, { transparent: true, depthWrite: false }), px, 0.03, pz);
    ripple.rotation.x = -Math.PI / 2;
    return { ripple, offset };
  });
  animate(() => ripples.forEach(({ ripple, offset }) => {
    const t = (time * 0.3 + offset) % 1;
    ripple.scale.setScalar(0.2 + t * 2.4);
    ripple.material.opacity = 0.5 * (1 - t);
  }));
  const padShape = new THREE.CircleGeometry(0.42, 14, 0.4, 5.7);
  const pad = lambert(0x4f9a3a, { emissive: 0x12300c });
  const pink = lambert(0xff9ec4, { emissive: 0x55203a });
  for (const [dx, dz] of [[-1.4, 0.4], [-0.7, 1.5], [1.3, -1], [0.4, -1.7], [1.6, 0.9], [-1.2, -1.2]]) {
    const leafPad = mesh(padShape, pad, px + dx, 0.04, pz + dz);
    leafPad.rotation.set(-Math.PI / 2, 0, random() * TAU);
    if (random() < 0.5) {
      for (let k = 0; k < 6; k++) {
        const a = k / 6 * TAU;
        ball(pink, 0.1, px + dx + Math.cos(a) * 0.11, 0.1, pz + dz + Math.sin(a) * 0.11).scale.y = 0.05;
      }
      ball(lambert(0xffd23a), 0.07, px + dx, 0.15, pz + dz);
    }
  }
  const reed = new THREE.CylinderGeometry(0.025, 0.04, 1, 5);
  reed.translate(0, 0.5, 0);
  const reedGreen = lambert(0x7a9a3c), cattail = lambert(0x6b3f22);
  for (let i = 0; i < 40; i++) {
    const a = between(-1.9, 0.9), r = R + between(-0.3, 0.5);
    const stalk = group(px + Math.cos(a) * r, 0, pz + Math.sin(a) * r);
    const h = between(0.8, 1.7);
    mesh(reed, reedGreen, 0, 0, 0, stalk).scale.y = h;
    if (i % 3 === 0) mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.34, 8), cattail, 0, h, 0, stalk);
    stalk.rotation.set(between(-0.12, 0.12), 0, between(-0.12, 0.12));
  }

  // A frog hopping between two spots, and a dragonfly
  const frogGreen = lambert(0x5cb83a, { emissive: 0x143008 }), white = lambert(0xffffff), black = lambert(0x111111);
  const frog = group(px - 0.7, 0.2, pz + 1.5);
  ball(frogGreen, 0.26, 0, 0, 0, frog).scale.y = 0.17;
  for (const side of [-0.12, 0.12]) {
    ball(white, 0.09, side, 0.17, 0.13, frog);
    ball(black, 0.045, side, 0.19, 0.2, frog);
    ball(frogGreen, 0.12, side * 2.2, -0.08, -0.08, frog).scale.y = 0.06;
  }
  animate(() => {
    const cycle = time % 7;
    const jump = Math.min(1, Math.max(0, (cycle % 3.5 - 3)) * 2);
    const from = cycle < 3.5 ? [-0.7, 1.5] : [-1.4, 0.4], to = cycle < 3.5 ? [-1.4, 0.4] : [-0.7, 1.5];
    frog.position.set(px + from[0] + (to[0] - from[0]) * jump, 0.18 + Math.sin(jump * Math.PI) * 0.8,
                      pz + from[1] + (to[1] - from[1]) * jump);
    frog.rotation.y = Math.atan2(to[0] - from[0], to[1] - from[1]);
  });
  const dragonfly = group();
  mesh(new THREE.CylinderGeometry(0.04, 0.02, 0.55, 6), lambert(0x2ad0d8, { emissive: 0x0a5055 }), 0, 0, 0, dragonfly)
    .rotation.x = Math.PI / 2;
  const gauze = basic(0xdff8ff, { transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  const wings = [-1, 1].map(side => {
    const w = mesh(new THREE.CircleGeometry(0.22, 10), gauze, side * 0.2, 0, 0.08, dragonfly);
    w.rotation.x = -Math.PI / 2;
    w.scale.y = 0.35;
    return w;
  });
  animate(() => {
    const x = Math.sin(time * 0.9) * 2.1, z = Math.sin(time * 1.4) * 1.7;
    dragonfly.position.set(px + x, 0.9 + Math.sin(time * 3) * 0.2, pz + z);
    dragonfly.rotation.y = Math.atan2(Math.cos(time * 0.9) * 1.9, Math.cos(time * 1.4) * 2.4);
    wings.forEach(w => { w.scale.x = 0.6 + 0.4 * Math.abs(Math.sin(time * 40)); });
  });

  // ---------- Animals ----------

  const fur = lambert(0xcbb49a, { emissive: 0x2a2018 }), snow = lambert(0xffffff, { emissive: 0x444444 });
  function rabbit() {
    const r = group();
    ball(fur, 0.34, 0, 0.32, 0, r).scale.set(0.28, 0.28, 0.4);
    ball(fur, 0.2, 0, 0.62, 0.3, r);
    for (const side of [-0.09, 0.09]) {
      ball(fur, 0.1, side, 0.92, 0.24, r).scale.set(0.06, 0.24, 0.045);
      ball(black, 0.03, side, 0.66, 0.48, r);
    }
    ball(snow, 0.12, 0, 0.4, -0.4, r);
    return r;
  }
  [[half + 3.2, 0.5, 0], [half + 7.5, -0.35, 2.5], [half + 10, 0.28, 4.4]].forEach(([radius, pace, start]) => {
    const bunny = rabbit();
    animate(() => {
      // hop, hop, then sit for a moment
      const cycle = time % 4;
      const moving = Math.floor(time / 4) * 2.4 + Math.min(cycle, 2.4);
      const a = start + moving * pace / 2;
      bunny.position.set(Math.cos(a) * radius, cycle < 2.4 ? Math.abs(Math.sin(cycle * Math.PI * 2.5)) * 0.45 : 0,
                         Math.sin(a) * radius);
      bunny.rotation.y = -a + (pace > 0 ? 0 : Math.PI);
    });
  });

  const hide = lambert(0xb07a45, { emissive: 0x241406 }), antler = lambert(0xe8d9b8);
  const leg = new THREE.CylinderGeometry(0.09, 0.055, 1.1, 7);
  function deer(x, z, facing, withAntlers, size) {
    const d = group(x, 0, z);
    shadow(d, 2.8);
    ball(hide, 0.5, 0, 1.35, 0, d).scale.set(0.42, 0.45, 0.85);
    ball(snow, 0.17, 0, 1.55, -0.82, d);
    for (const [lx, lz] of [[-0.25, 0.5], [0.25, 0.5], [-0.25, -0.5], [0.25, -0.5]]) mesh(leg, hide, lx, 0.62, lz, d);
    const neck = group(0, 1.5, 0.65, d);
    mesh(new THREE.CylinderGeometry(0.13, 0.22, 0.85, 8), hide, 0, 0.33, 0.14, neck).rotation.x = 0.45;
    ball(hide, 0.24, 0, 0.76, 0.42, neck).scale.set(0.2, 0.2, 0.3);
    ball(black, 0.07, 0, 0.73, 0.73, neck);
    for (const side of [-1, 1]) {
      ball(black, 0.035, side * 0.17, 0.82, 0.55, neck);
      ball(hide, 0.12, side * 0.22, 0.95, 0.35, neck).scale.set(0.05, 0.16, 0.09);
      if (withAntlers) {
        const horn = group(side * 0.1, 0.9, 0.35, neck);
        horn.rotation.z = -side * 0.45;
        mesh(new THREE.CylinderGeometry(0.025, 0.045, 0.7, 5), antler, 0, 0.35, 0, horn);
        mesh(new THREE.CylinderGeometry(0.018, 0.025, 0.34, 5), antler, side * 0.1, 0.45, 0, horn).rotation.z = -side * 0.9;
        mesh(new THREE.CylinderGeometry(0.018, 0.025, 0.28, 5), antler, -side * 0.08, 0.62, 0, horn).rotation.z = side * 0.8;
      }
    }
    d.rotation.y = facing;
    d.scale.setScalar(size);
    const phase = random() * 9;
    animate(() => { // head up to look around, down to graze
      neck.rotation.x = Math.max(0, Math.min(1.5, Math.sin(time * 0.4 + phase) * 2.6));
      neck.rotation.y = neck.rotation.x < 0.1 ? Math.sin(time * 1.1 + phase) * 0.4 : 0;
    });
    tall.push(d);
  }
  deer(...deerSpots[0], 0.9, true, 1.15);
  deer(...deerSpots[1], 2.1, false, 0.8);

  // Birds circling above the trees
  const wingShape = new THREE.PlaneGeometry(0.6, 0.22);
  wingShape.translate(0.3, 0, 0);
  wingShape.rotateX(-Math.PI / 2);
  for (let i = 0; i < 7; i++) {
    const feathers = lambert(pick([0xd8452f, 0x3a7bd5, 0xf2c230]), { side: THREE.DoubleSide, emissive: 0x221100 });
    const bird = group();
    const left = mesh(wingShape, feathers, 0, 0, 0, bird), right = mesh(wingShape, feathers, 0, 0, 0, bird);
    right.scale.x = -1;
    ball(feathers, 0.18, 0, 0, 0, bird).scale.set(0.11, 0.11, 0.24);
    const r = between(half + 6, half + 16), h = between(5, 10), start = random() * TAU, pace = between(0.25, 0.5);
    animate(() => {
      const a = start + time * pace;
      bird.position.set(Math.cos(a) * r, h + Math.sin(a * 2) * 0.8, Math.sin(a) * r);
      bird.rotation.y = -a;
      left.rotation.z = Math.sin(time * 9 + start) * 0.7;
      right.rotation.z = -left.rotation.z;
    });
  }

  // Butterflies near the flowers
  const butterWing = new THREE.CircleGeometry(0.17, 10);
  butterWing.translate(0.17, 0, 0);
  butterWing.rotateX(-Math.PI / 2);
  for (let i = 0; i < 8; i++) {
    const color = basic(pick([0xff9a1f, 0xffffff, 0x6aa8ff, 0xffe14d]), { side: THREE.DoubleSide });
    const fly = group();
    const left = mesh(butterWing, color, 0, 0, 0, fly), right = mesh(butterWing, color, 0, 0, 0, fly);
    right.scale.x = -1;
    const [mx, mz] = meadows[i], phase = random() * 9;
    animate(() => {
      fly.position.set(mx + Math.sin(time * 0.8 + phase) * 1.4, 0.9 + Math.sin(time * 2.6 + phase) * 0.35,
                       mz + Math.cos(time * 0.6 + phase) * 1.4);
      fly.rotation.y = time * 0.7 + phase;
      left.rotation.z = Math.abs(Math.sin(time * 11 + phase)) * 1.2;
      right.rotation.z = -left.rotation.z;
    });
  }

  // ---------- Light and air ----------

  // Sunbeams slanting down between the trees
  const beamPicture = paint((g, s) => {
    const fade = g.createLinearGradient(0, 0, 0, s);
    fade.addColorStop(0, 'rgba(255,255,255,0)');
    fade.addColorStop(0.5, 'rgba(255,255,255,1)');
    fade.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fade; g.fillRect(0, 0, s, s);
  }, 64);
  const beamShape = new THREE.CylinderGeometry(0.4, 1.6, 15, 16, 1, true);
  for (let i = 0; i < 9; i++) {
    const [x, z] = spot(half + 8, half + 18);
    const beam = mesh(beamShape, basic(0xfff0a8, {
      map: beamPicture, transparent: true, opacity: 0.1, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }), x, 7, z);
    beam.rotation.set(0.1, 0, -0.35);
    const phase = random() * 9;
    animate(() => { beam.material.opacity = 0.07 + 0.05 * Math.sin(time * 0.5 + phase); });
    tall.push(beam);
  }

  // Fireflies
  for (let i = 0; i < 55; i++) {
    const [x, z] = spot(half + 2, half + 14);
    const fly = glowSprite(0xf4ff7a, 0.34, x, between(0.4, 5), z);
    const base = fly.position.clone(), phase = random() * 50;
    animate(() => {
      fly.position.set(base.x + Math.sin(time * 0.7 + phase) * 0.9,
                       base.y + Math.sin(time * 1.1 + phase * 2) * 0.6,
                       base.z + Math.cos(time * 0.5 + phase) * 0.9);
      fly.material.opacity = 0.3 + 0.7 * Math.abs(Math.sin(time * 2 + phase));
    });
  }

  // Leaves that keep drifting down
  const oneLeaf = paint((g, s) => leafShape(g, s / 2, s / 2, 30, 14, 0, '#ffffff'), 64);
  const leafPlane = new THREE.PlaneGeometry(0.36, 0.36);
  const autumn = [0xe0a22e, 0xc9622a, 0x93c043, 0xd8c43a].map(c =>
    basic(c, { map: oneLeaf, alphaTest: 0.4, side: THREE.DoubleSide }));
  for (let i = 0; i < 75; i++) {
    const [x, z] = spot(half + 2, half + 16);
    const leaf = mesh(leafPlane, pick(autumn), x, 0, z);
    const start = random() * 11, pace = between(0.45, 1.1), phase = random() * 7;
    animate(() => {
      leaf.position.y = 11 - ((start + time * pace) % 11);
      leaf.position.x = x + Math.sin(time * 0.9 + phase) * 1.3;
      leaf.rotation.set(time * 1.4 + phase, time * 0.8 + phase, Math.sin(time + phase));
    });
  }

  glowSprite(0xfff0b0, 60, 60, 60, -100, 0.9);
}
