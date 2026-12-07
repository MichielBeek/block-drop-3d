// The Cartoon world: a floating island above a sea of clouds, drawn in "toon" style
// (light comes in a few clean steps instead of smooth shading, like an animated film).
// scenery.js calls buildCartoon(half, kit); "kit" holds its shared helpers.

// Four steps of light, shared by every toon material.
const TOON_STEPS = (() => {
  const steps = new THREE.DataTexture(new Uint8Array([90, 160, 215, 255]), 4, 1, THREE.RedFormat);
  steps.minFilter = steps.magFilter = THREE.NearestFilter;
  steps.needsUpdate = true;
  return steps;
})();

function buildCartoon(half, kit) {
  const { root, random, between, pick, animate, tall, mesh, group, spot, glowSprite, sky } = kit;
  const R = half + 11; // island radius
  let t = 0;
  animate(dt => { t += dt; });

  const toon = (color, extra) => new THREE.MeshToonMaterial({ color, gradientMap: TOON_STEPS, ...extra });
  const round = new THREE.SphereGeometry(1, 20, 14);
  const blob = (material, r, x, y, z, parent, shadow = true) => {
    const m = mesh(round, material, x, y, z, parent);
    m.scale.setScalar(r);
    m.castShadow = shadow;
    return m;
  };

  sky(0x3796ee, 0xb3e3ff, 0xeaf8ff);

  // ---------- The island ----------

  const lawn = BlockLooks.paint((g, s) => {
    g.fillStyle = '#86dc58';
    g.fillRect(0, 0, s, s);
    // soft lighter and darker patches, like mown grass
    for (let i = 0; i < 70; i++) {
      const x = random() * s, y = random() * s, r = between(20, 70);
      const patch = g.createRadialGradient(x, y, 0, x, y, r);
      const color = random() < 0.5 ? '150,232,96' : '112,200,72';
      patch.addColorStop(0, `rgba(${color},0.55)`);
      patch.addColorStop(1, `rgba(${color},0)`);
      g.fillStyle = patch;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }, 512);
  lawn.wrapS = lawn.wrapT = THREE.RepeatWrapping;
  lawn.repeat.set(3, 3);
  const top = mesh(new THREE.CircleGeometry(R, 96), toon(0xffffff, { map: lawn }), 0, -0.06, 0);
  top.rotation.x = -Math.PI / 2;
  top.receiveShadow = true;

  // a soft rounded edge all around
  const lip = mesh(new THREE.TorusGeometry(R - 0.05, 0.6, 14, 120), toon(0x62c442), 0, -0.62, 0);
  lip.rotation.x = Math.PI / 2;
  lip.receiveShadow = true;

  // the rocky underside: a bumpy upside-down cone with layers of earth
  const profile = [];
  for (let i = 0; i <= 14; i++) {
    const f = i / 14;
    profile.push(new THREE.Vector2(Math.max(0.01, (R + 0.5) * Math.pow(1 - f, 0.85)), -0.6 - f * R * 1.05));
  }
  const under = new THREE.LatheGeometry(profile, 72);
  const pos = under.attributes.position, colors = [];
  const layers = [new THREE.Color(0x5bb83d), new THREE.Color(0xc98a52), new THREE.Color(0xa86c3e), new THREE.Color(0x8a5634), new THREE.Color(0x6e4329)];
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i), a = Math.atan2(pos.getZ(i), pos.getX(i));
    const depth = -y / (R * 1.05);
    const bump = 1 + 0.07 * Math.sin(a * 7 + y) + 0.05 * Math.sin(a * 13 - y * 2);
    if (depth > 0.05) { pos.setX(i, pos.getX(i) * bump); pos.setZ(i, pos.getZ(i) * bump); }
    const c = depth < 0.04 ? layers[0] : layers[Math.min(4, 1 + Math.floor((depth + 0.03 * Math.sin(a * 5)) * 4.5))];
    colors.push(c.r, c.g, c.b);
  }
  under.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  under.computeVertexNormals();
  mesh(under, toon(0xffffff, { vertexColors: true }));

  // a few rocks stuck to the underside
  const stone = toon(0x9a6a45);
  for (let i = 0; i < 10; i++) {
    const a = random() * Math.PI * 2, d = between(0.25, 0.6);
    const r = (R + 0.5) * Math.pow(1 - d, 0.85);
    const rock = mesh(new THREE.DodecahedronGeometry(between(0.8, 1.8)), stone,
      Math.cos(a) * r, -0.6 - d * R * 1.05, Math.sin(a) * r);
    rock.rotation.set(random() * 3, random() * 3, 0);
  }

  // ---------- A cream plaza under the pit ----------

  const p = half + 1.1, corner = 1.1;
  const plate = new THREE.Shape();
  plate.moveTo(-p + corner, -p);
  plate.lineTo(p - corner, -p); plate.quadraticCurveTo(p, -p, p, -p + corner);
  plate.lineTo(p, p - corner); plate.quadraticCurveTo(p, p, p - corner, p);
  plate.lineTo(-p + corner, p); plate.quadraticCurveTo(-p, p, -p, p - corner);
  plate.lineTo(-p, -p + corner); plate.quadraticCurveTo(-p, -p, -p + corner, -p);
  const plateGeometry = new THREE.ExtrudeGeometry(plate, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.12, bevelSegments: 4, curveSegments: 10 });
  plateGeometry.rotateX(-Math.PI / 2);
  const plaza = mesh(plateGeometry, toon(0xfff0cf), 0, -0.05 - 0.32, 0);
  plaza.receiveShadow = true;

  // ---------- Where the pond is (kept clear of trees) ----------

  const pondAngle = 2.5, pondDistance = half + 5.2, pondRadius = 2.5;
  const pondX = Math.cos(pondAngle) * pondDistance, pondZ = Math.sin(pondAngle) * pondDistance;
  const free = (x, z, gap) => Math.hypot(x - pondX, z - pondZ) > pondRadius + gap
    && !(Math.abs(Math.atan2(z, x) - pondAngle) < 0.22 && Math.hypot(x, z) > pondDistance);

  function freeSpot(from, to, gap) {
    for (let i = 0; i < 30; i++) {
      const [x, z] = spot(from, to);
      if (free(x, z, gap)) return [x, z];
    }
    return spot(from, to);
  }

  // ---------- Trees ----------

  const bark = toon(0xa86d3f);
  const trunk = new THREE.CylinderGeometry(0.16, 0.3, 1.7, 10);
  trunk.translate(0, 0.85, 0);
  const leafColors = [[0x49c35a, 0x6fdc63], [0x3fae55, 0x5fcf5a], [0xff9cc7, 0xffbfd9], [0xffc65a, 0xffdc85]];
  for (let i = 0; i < 16; i++) {
    const [x, z] = freeSpot(half + 3.8, R - 2.2, 1.6);
    const tree = group(x, 0, z);
    const [dark, light] = pick(leafColors).map(c => toon(c));
    mesh(trunk, bark, 0, 0, 0, tree).castShadow = true;
    const crown = group(0, 2.2, 0, tree);
    blob(dark, 1.05, 0, 0, 0, crown);
    blob(light, 0.78, 0.55, 0.45, 0.3, crown);
    blob(dark, 0.7, -0.6, 0.15, -0.35, crown);
    blob(light, 0.6, 0.05, 0.75, -0.45, crown);
    tree.scale.setScalar(between(0.85, 1.3));
    tree.rotation.y = random() * 6;
    const phase = random() * 7;
    animate(() => {
      crown.rotation.z = Math.sin(t * 1.3 + phase) * 0.05;
      crown.scale.set(1, 1 + Math.sin(t * 2 + phase) * 0.025, 1);
    });
    tall.push(tree);
  }

  // ---------- Bushes, mushrooms, flowers and grass tufts ----------

  const bushColors = [0x58c94a, 0x7ddb5a, 0x46b84a].map(c => toon(c));
  for (let i = 0; i < 18; i++) {
    const [x, z] = freeSpot(half + 2.2, R - 1, 0.8);
    const bush = group(x, 0, z);
    const color = pick(bushColors);
    blob(color, 0.55, 0, 0.3, 0, bush);
    blob(color, 0.4, 0.45, 0.22, 0.1, bush);
    blob(color, 0.38, -0.4, 0.2, -0.1, bush);
    bush.scale.setScalar(between(0.8, 1.25));
  }

  const capRed = toon(0xff4d5e), stalk = toon(0xfff3dc), dot = toon(0xffffff);
  const cap = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  for (let i = 0; i < 7; i++) {
    const [x, z] = freeSpot(half + 2, R - 1.5, 0.6);
    const shroom = group(x, 0, z);
    mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.4, 10), stalk, 0, 0.2, 0, shroom);
    const top = mesh(cap, capRed, 0, 0.36, 0, shroom);
    top.scale.set(0.34, 0.26, 0.34);
    top.castShadow = true;
    for (let d = 0; d < 4; d++) {
      const a = d / 4 * Math.PI * 2 + 0.4;
      blob(dot, 0.05, Math.cos(a) * 0.2, 0.52, Math.sin(a) * 0.2, shroom, false);
    }
    shroom.scale.setScalar(between(0.8, 1.4));
  }

  // Lots of small things are drawn as one "instanced" mesh: one shape, many copies.
  const dummy = new THREE.Object3D();
  function scatter(geometry, material, count, from, to, place) {
    const many = new THREE.InstancedMesh(geometry, material, count);
    for (let i = 0; i < count; i++) {
      const [x, z] = freeSpot(from, to, 0.3);
      dummy.position.set(x, 0, z);
      dummy.rotation.set(0, random() * 6, 0);
      dummy.scale.setScalar(1);
      place(dummy, i, many);
      dummy.updateMatrix();
      many.setMatrixAt(i, dummy.matrix);
    }
    root.add(many);
    return many;
  }

  const petals = new THREE.CylinderGeometry(0.17, 0.17, 0.05, 10);
  const petalColors = [0xffffff, 0xff8fb8, 0xffe066, 0xc9a2ff, 0xff7a6b].map(c => new THREE.Color(c));
  const flowerSpots = [];
  const flowers = scatter(petals, toon(0xffffff), 180, half + 1.4, R - 0.6, (d, i, many) => {
    d.position.y = 0.06;
    d.scale.setScalar(between(0.8, 1.2));
    many.setColorAt(i, pick(petalColors));
    flowerSpots.push(d.position.clone());
  });
  flowers.instanceColor.needsUpdate = true;
  const centers = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.07, 0.08, 8), toon(0xffb31f), flowerSpots.length);
  flowerSpots.forEach((spotted, i) => {
    dummy.position.copy(spotted).setY(0.09);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    centers.setMatrixAt(i, dummy.matrix);
  });
  root.add(centers);

  const blade = new THREE.ConeGeometry(0.07, 0.4, 4);
  blade.translate(0, 0.2, 0);
  scatter(blade, toon(0x4fb93c), 260, half + 1.3, R - 0.5, d => {
    d.rotation.z = between(-0.3, 0.3);
    d.scale.set(1, between(0.7, 1.4), 1);
  });

  // ---------- The pond, a stream and a waterfall ----------

  const sand = toon(0xffe2a8);
  const shore = mesh(new THREE.CircleGeometry(pondRadius + 0.45, 40), sand, pondX, -0.035, pondZ);
  shore.rotation.x = -Math.PI / 2;
  shore.receiveShadow = true;

  const waterLook = (shine = 90) => new THREE.MeshPhongMaterial({
    color: 0x3db6ff, specular: 0xffffff, shininess: shine, emissive: 0x0a4f9e, emissiveIntensity: 0.25,
  });
  const pond = mesh(new THREE.CircleGeometry(pondRadius, 40), waterLook(), pondX, -0.01, pondZ);
  pond.rotation.x = -Math.PI / 2;

  // rings that spread out on the water
  const ringGeometry = new THREE.RingGeometry(0.9, 1, 32);
  for (let i = 0; i < 3; i++) {
    const ring = mesh(ringGeometry, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }), pondX, 0.01, pondZ);
    ring.rotation.x = -Math.PI / 2;
    const ox = between(-1, 1), oz = between(-1, 1);
    animate(() => {
      const life = (t * 0.45 + i / 3) % 1;
      ring.position.set(pondX + ox, 0.01, pondZ + oz);
      ring.scale.setScalar(0.2 + life * 1.1);
      ring.material.opacity = (1 - life) * 0.6;
    });
  }

  const duck = group(pondX, 0.12, pondZ);
  const yellow = toon(0xffe04d);
  blob(yellow, 0.42, 0, 0, 0, duck).scale.set(0.5, 0.3, 0.38);
  blob(yellow, 0.24, 0.3, 0.3, 0, duck);
  blob(toon(0xff8a1f), 0.1, 0.55, 0.28, 0, duck, false).scale.set(0.14, 0.05, 0.09);
  blob(toon(0x222222), 0.04, 0.44, 0.38, 0.14, duck, false);
  blob(toon(0x222222), 0.04, 0.44, 0.38, -0.14, duck, false);
  animate(() => {
    duck.position.set(pondX + Math.cos(t * 0.4) * 1.2, 0.12 + Math.sin(t * 4) * 0.025, pondZ + Math.sin(t * 0.4) * 1.2);
    duck.rotation.y = -t * 0.4 - Math.PI / 2;
  });

  for (let i = 0; i < 6; i++) {
    const glint = glowSprite(0xffffff, 0.5, pondX + between(-1.6, 1.6), 0.15, pondZ + between(-1.6, 1.6), 0.8);
    const phase = random() * 7;
    animate(() => { glint.material.opacity = Math.max(0, Math.sin(t * 2.2 + phase)) * 0.9; });
  }

  // flowing stripes, used by the stream and the waterfall
  const flow = BlockLooks.paint((g, s) => {
    g.fillStyle = '#3db6ff';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 14; i++) {
      g.fillStyle = `rgba(255,255,255,${between(0.25, 0.6)})`;
      g.fillRect(random() * s, random() * s, between(4, 12), between(18, 50));
    }
  }, 128);
  flow.wrapS = flow.wrapT = THREE.RepeatWrapping;

  const streamStart = pondDistance + pondRadius - 0.4, streamLength = R + 0.4 - streamStart;
  const streamMap = flow.clone();
  streamMap.needsUpdate = true;
  streamMap.repeat.set(1, streamLength / 2);
  const stream = mesh(new THREE.PlaneGeometry(1.1, streamLength), new THREE.MeshPhongMaterial({
    map: streamMap, shininess: 80, specular: 0xffffff, emissive: 0x0a4f9e, emissiveIntensity: 0.2,
  }), Math.cos(pondAngle) * (streamStart + streamLength / 2), -0.005, Math.sin(pondAngle) * (streamStart + streamLength / 2));
  stream.rotation.set(-Math.PI / 2, 0, -pondAngle - Math.PI / 2);
  animate(dt => { streamMap.offset.y += dt * 0.6; });

  const fallMap = flow.clone();
  fallMap.needsUpdate = true;
  fallMap.repeat.set(1, 3);
  const fallGeometry = new THREE.PlaneGeometry(1.2, 9);
  fallGeometry.translate(0, -4.5, 0);
  const waterfall = mesh(fallGeometry, new THREE.MeshBasicMaterial({
    map: fallMap, transparent: true, opacity: 0.92, side: THREE.DoubleSide,
  }), Math.cos(pondAngle) * (R + 0.55), -0.2, Math.sin(pondAngle) * (R + 0.55));
  waterfall.rotation.y = -pondAngle + Math.PI / 2;
  animate(dt => { fallMap.offset.y += dt * 1.4; });
  for (let i = 0; i < 5; i++) {
    const mist = glowSprite(0xffffff, between(2.5, 4), Math.cos(pondAngle) * (R + 0.8) + between(-0.8, 0.8), -9 + between(-0.5, 0.5), Math.sin(pondAngle) * (R + 0.8) + between(-0.8, 0.8), 0.5);
    mist.material.blending = THREE.NormalBlending;
    const phase = random() * 7;
    animate(() => { mist.material.opacity = 0.35 + Math.sin(t * 1.5 + phase) * 0.15; });
  }

  // ---------- Clouds ----------

  const cloudWhite = toon(0xffffff, { emissive: 0x9cc8ee, emissiveIntensity: 0.35 });
  function cloud(x, y, z, size, parent) {
    const puff = group(x, y, z, parent);
    const n = 5 + Math.floor(random() * 3);
    for (let b = 0; b < n; b++) {
      const r = between(0.8, 1.5) * (b === Math.floor(n / 2) ? 1.35 : 1);
      blob(cloudWhite, r, (b - n / 2) * 1.05, between(-0.15, 0.4) + (r - 1) * 0.5, between(-0.5, 0.5), puff, false);
    }
    puff.scale.set(size, size * 0.85, size);
    return puff;
  }

  const sky1 = group();
  for (let i = 0; i < 16; i++) {
    const [x, z] = spot(R + 8, R + 50);
    cloud(x, between(-2, 10), z, between(1, 2.2), sky1);
  }
  animate(dt => { sky1.rotation.y += dt * 0.02; });

  // a sea of clouds far below
  const sea = group(0, -22, 0);
  for (let i = 0; i < 40; i++) {
    const [x, z] = spot(4, 110);
    cloud(x, between(-1.5, 1.5), z, between(2.6, 4.5), sea);
  }
  animate(dt => { sea.rotation.y -= dt * 0.008; });

  // ---------- Small islands floating far away ----------

  for (let i = 0; i < 5; i++) {
    const [x, z] = spot(48, 80);
    const isle = group(x, between(-6, 8), z);
    const r = between(2.5, 4.5);
    const grassTop = mesh(new THREE.CylinderGeometry(r, r * 0.95, 0.6, 24), toon(0x7ad653), 0, 0, 0, isle);
    grassTop.castShadow = false;
    const earth = mesh(new THREE.ConeGeometry(r * 0.95, r * 1.6, 9), toon(0xb67c4a), 0, -0.3 - r * 0.8, 0, isle);
    earth.rotation.x = Math.PI;
    const [dark, light] = pick(leafColors).map(c => toon(c));
    mesh(trunk, bark, 0, 0.3, 0, isle);
    blob(dark, 1.1, 0, 2.6, 0, isle, false);
    blob(light, 0.75, 0.6, 2.9, 0.3, isle, false);
    const base = isle.position.y, phase = random() * 7;
    animate(() => { isle.position.y = base + Math.sin(t * 0.5 + phase) * 0.6; });
  }

  // ---------- Balloons, birds and butterflies ----------

  const string = new THREE.CylinderGeometry(0.012, 0.012, 1.8, 4);
  const stringColor = new THREE.MeshBasicMaterial({ color: 0x7a7a8a });
  for (let i = 0; i < 8; i++) {
    const [x, z] = spot(half + 7, R + 8);
    const balloon = group(x, between(5, 12), z);
    const color = pick([0xff4d6d, 0x3fa9ff, 0xffd43b, 0x9b6bff, 0x2fd39a]);
    const shell = blob(new THREE.MeshPhongMaterial({ color, specular: 0xffffff, shininess: 110, emissive: color, emissiveIntensity: 0.15 }), 0.7, 0, 0, 0, balloon, false);
    shell.scale.set(0.62, 0.74, 0.62);
    blob(new THREE.MeshPhongMaterial({ color }), 0.08, 0, -0.75, 0, balloon, false);
    mesh(string, stringColor, 0, -1.7, 0, balloon);
    const base = balloon.position.y, phase = random() * 7;
    animate(() => {
      balloon.position.y = base + Math.sin(t * 0.8 + phase) * 0.5;
      balloon.rotation.z = Math.sin(t * 0.6 + phase) * 0.08;
    });
    tall.push(balloon);
  }

  const wingShape = new THREE.BoxGeometry(0.7, 0.04, 0.22);
  wingShape.translate(0.35, 0, 0);
  const birdColor = toon(0x34406e);
  for (let i = 0; i < 6; i++) {
    const bird = group();
    const left = mesh(wingShape, birdColor, 0, 0, 0, bird), right = mesh(wingShape, birdColor, 0, 0, 0, bird);
    right.scale.x = -1;
    const r = between(R + 4, R + 22), h = between(9, 16), phase = random() * 7, speed = between(0.08, 0.15);
    animate(() => {
      const a = t * speed + phase;
      bird.position.set(Math.cos(a) * r, h + Math.sin(t + phase) * 0.6, Math.sin(a) * r);
      bird.rotation.y = -a;
      left.rotation.z = Math.sin(t * 7 + phase) * 0.6;
      right.rotation.z = -left.rotation.z;
    });
  }

  const wing = new THREE.CircleGeometry(0.2, 12);
  wing.translate(0.2, 0, 0);
  wing.rotateX(-Math.PI / 2);
  for (let i = 0; i < 7; i++) {
    const color = new THREE.MeshBasicMaterial({ color: pick([0xff7ad1, 0xffa31a, 0x7a5cff, 0x3fd0ff]), side: THREE.DoubleSide });
    const fly = group();
    const left = mesh(wing, color, 0, 0, 0, fly), right = mesh(wing, color, 0, 0, 0, fly);
    right.scale.x = -1;
    const r = between(half + 1.8, half + 7), phase = random() * 7, speed = between(0.2, 0.45);
    animate(() => {
      const a = t * speed + phase;
      fly.position.set(Math.cos(a) * r, 1.3 + Math.sin(a * 5) * 0.4, Math.sin(a) * r);
      fly.rotation.y = -a;
      left.rotation.z = Math.sin(t * 14 + phase) * 1.1;
      right.rotation.z = -left.rotation.z;
    });
  }

  // ---------- Rainbow, sun and floating sparkles ----------

  const rainbow = mesh(new THREE.RingGeometry(40, 50, 96, 1, 0, Math.PI), new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {},
    vertexShader: `
      varying float r;
      void main() {
        r = (length(position.xy) - 40.0) / 10.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying float r;
      vec3 hue(float h) { return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
      void main() {
        float edge = smoothstep(0.0, 0.15, r) * smoothstep(1.0, 0.85, r);
        gl_FragColor = vec4(mix(hue(0.78 * (1.0 - r)), vec3(1.0), 0.18), edge * 0.55);
      }`,
  }), 0, -12, -95);
  rainbow.renderOrder = -0.5;

  const sun = glowSprite(0xfff4c2, 60, 70, 55, -120, 0.9);
  sun.material.fog = false;
  const sunDisc = glowSprite(0xffffff, 14, 70, 55, -120, 1);
  sunDisc.material.fog = false;

  const moteDot = BlockLooks.paint((g, s) => {
    const fade = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    fade.addColorStop(0, 'rgba(255,255,255,1)');
    fade.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, s, s);
  }, 32);
  const motePoints = [];
  for (let i = 0; i < 70; i++) {
    const [x, z] = spot(2, R + 4);
    motePoints.push(new THREE.Vector3(x, between(0.5, 7), z));
  }
  const motes = new THREE.Points(new THREE.BufferGeometry().setFromPoints(motePoints), new THREE.PointsMaterial({
    map: moteDot, color: 0xfff8d0, size: 0.22, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  root.add(motes);
  animate(() => {
    motes.rotation.y = t * 0.03;
    motes.position.y = Math.sin(t * 0.5) * 0.3;
  });
}
