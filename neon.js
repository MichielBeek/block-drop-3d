// The Neon world: a synthwave city at night.
// A glowing stage under the pit, a glossy floor that reflects the city,
// a skyline full of lit windows and signs, palm silhouettes, light trails,
// flying cars, searchlights and floating holograms. Bloom makes it all glow.

function buildNeon(half, base) {
  const { root, random, between, pick, animate, tall, mesh, group, spot, stars } = base;
  const k = World.kit(base);
  const { toon, additive } = k;
  const FLOOR = -0.6;
  const PINK = 0xff2fb9, CYAN = 0x2ff3ff, PURPLE = 0x8a3dff, GOLD = 0xffc74a;

  k.sky({ top: 0x060218, horizon: 0x9c1d8f, bottom: 0x05020f, sun: [0, 0.1, -1], sunColor: 0xff6a3a, sunSize: 0.0001, haze: 0.9, band: 0.12 });
  stars(0xd8e4ff, 900, 0.08);

  // Everything in "city" is also drawn upside down under the glossy floor, as its reflection.
  const city = group();
  const mirror = (object, parent = root) => {
    const copy = object.clone();
    copy.scale.y *= -1;
    copy.position.y = 2 * FLOOR - object.position.y;
    parent.add(copy);
    return copy;
  };

  // ---------- The glossy floor with a moving grid ----------

  const floorMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: {
      time: { value: 0 },
      base: { value: new THREE.Color(0x07051a) },
      near: { value: new THREE.Color(PINK) },
      far: { value: new THREE.Color(CYAN) },
      horizon: { value: new THREE.Color(0x2a0a40) },
    },
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform float time; uniform vec3 base; uniform vec3 near; uniform vec3 far; uniform vec3 horizon;
      varying vec3 vWorld;
      void main() {
        vec2 p = vWorld.xz / 2.0;
        p.y -= time * 0.5;
        vec2 g = abs(fract(p - 0.5) - 0.5) / fwidth(p);
        float line = 1.0 - min(min(g.x, g.y), 1.0);
        float d = length(vWorld.xz);
        vec3 lineColor = mix(near, far, smoothstep(12.0, 90.0, d));
        vec3 c = base + lineColor * line * 0.9 * (1.0 - smoothstep(70.0, 170.0, d));
        c += near * 0.10 * exp(-d * 0.06);
        c = mix(c, horizon, smoothstep(80.0, 195.0, d));
        gl_FragColor = vec4(c, mix(0.74, 1.0, smoothstep(90.0, 170.0, d)));
      }`,
  });
  animate(() => { floorMaterial.uniforms.time.value = k.now(); });
  const floor = mesh(new THREE.PlaneGeometry(400, 400), floorMaterial, 0, FLOOR, 0);
  floor.rotation.x = -Math.PI / 2;
  floor.renderOrder = 2;

  // ---------- The stage under the pit ----------

  const stageR = half * 1.42 + 1.5;
  const stageTop = -0.07;
  const metal = toon(0x1c1648, { rim: PINK, rimStrength: 0.6 });
  const step1 = mesh(new THREE.CylinderGeometry(stageR, stageR + 0.25, 0.5, 8), metal, 0, stageTop - 0.25, 0);
  step1.rotation.y = Math.PI / 8;
  step1.receiveShadow = true;
  const step2 = mesh(new THREE.CylinderGeometry(stageR + 1.1, stageR + 1.35, 0.3, 8), toon(0x150f38, { rim: CYAN, rimStrength: 0.5 }), 0, FLOOR + 0.15, 0);
  step2.rotation.y = Math.PI / 8;
  step2.receiveShadow = true;
  // glowing edges
  const octagon = (r, y, color) => {
    const points = [];
    for (let i = 0; i <= 8; i++) {
      const a = i / 8 * Math.PI * 2 + Math.PI / 8;
      points.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
    }
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color }));
    root.add(line);
    return line;
  };
  const edges = [octagon(stageR + 0.02, stageTop + 0.01, PINK), octagon(stageR + 0.27, stageTop - 0.5, PURPLE), octagon(stageR + 1.12, FLOOR + 0.31, CYAN)];
  animate(() => {
    edges[0].material.color.setHSL(0.88 + Math.sin(k.now() * 0.8) * 0.06, 1, 0.6);
  });
  // corner lamps on the stage
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2 + Math.PI / 8;
    const x = Math.cos(a) * (stageR + 0.6), z = Math.sin(a) * (stageR + 0.6);
    mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.5, 8), metal, x, FLOOR + 0.55, z);
    mesh(new THREE.SphereGeometry(0.14, 12, 8), new THREE.MeshBasicMaterial({ color: i % 2 ? CYAN : PINK }), x, FLOOR + 0.85, z);
    k.dot(i % 2 ? CYAN : PINK, 1.2, x, FLOOR + 0.85, z, 0.6);
  }

  // rings that pulse out over the floor
  [[stageR + 2.3, PINK], [stageR + 3.6, PURPLE], [stageR + 4.9, CYAN]].forEach(([r, color], i) => {
    const ring = mesh(new THREE.TorusGeometry(r, 0.06, 6, 120), additive(color), 0, FLOOR + 0.02, 0);
    ring.rotation.x = Math.PI / 2;
    animate(() => { ring.material.opacity = 0.35 + 0.65 * Math.max(0, Math.sin(k.now() * 3.2 - i * 1.1)); });
  });

  // ---------- Equalizer bars that dance ----------

  const bar = new THREE.BoxGeometry(0.5, 1, 0.5, 1, 6, 1);
  bar.translate(0, 0.5, 0);
  const barColors = [], bp = bar.attributes.position;
  const low = new THREE.Color(CYAN), high = new THREE.Color(PINK);
  for (let i = 0; i < bp.count; i++) {
    const c = low.clone().lerp(high, bp.getY(i));
    barColors.push(c.r, c.g, c.b);
  }
  bar.setAttribute('color', new THREE.Float32BufferAttribute(barColors, 3));
  const barMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85 });
  const bars = [];
  const count = 44;
  for (let i = 0; i < count; i++) {
    const a = i / count * Math.PI * 2;
    const r = stageR + 6.5;
    const pillar = mesh(bar, barMaterial, Math.cos(a) * r, FLOOR, Math.sin(a) * r);
    pillar.rotation.y = -a;
    const reflection = mirror(pillar);
    bars.push([pillar, reflection, i]);
    tall.push(pillar);
  }
  animate(() => {
    const t = k.now();
    for (const [pillar, reflection, i] of bars) {
      const h = 0.25 + 2.2 * Math.abs(Math.sin(t * 1.7 + i * 0.55) * Math.sin(t * 3.4 + i * 1.9));
      pillar.scale.y = h;
      reflection.scale.y = -h;
      reflection.visible = pillar.visible;
    }
  });

  // ---------- The skyline ----------

  const windowPictures = [0, 1, 2].map(v => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#0b0820';
    g.fillRect(0, 0, 64, 64);
    const lit = [['#5ff3ff', '#2a7bff'], ['#ff6fd8', '#b44dff'], ['#ffd27a', '#ff7a5c']][v];
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        if (random() < 0.42) continue;
        g.fillStyle = pick(lit);
        g.globalAlpha = between(0.55, 1);
        g.fillRect(x * 16 + 4, y * 16 + 5, 8, 7);
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.NearestFilter;
    return t;
  });
  const roof = new THREE.MeshBasicMaterial({ color: 0x120c2c });
  const edgeColors = [PINK, CYAN, PURPLE];
  const box = new THREE.BoxGeometry(1, 1, 1);
  box.translate(0, 0.5, 0);
  const signs = [];
  for (let i = 0; i < 95; i++) {
    const [x, z] = spot(stageR + 14, 118);
    const near = Math.hypot(x, z) < 40;
    const w = between(4, 9), d = between(4, 9);
    const h = near ? between(3, 9) : between(10, 44) * (Math.hypot(x, z) > 70 ? 1.2 : 0.8);
    const picture = pick(windowPictures).clone();
    picture.needsUpdate = true;
    picture.repeat.set(Math.round(w / 1.6), Math.round(h / 1.6));
    const walls = new THREE.MeshBasicMaterial({ map: picture });
    const tower = mesh(box, [walls, walls, roof, roof, walls, walls], x, FLOOR, z, city);
    tower.scale.set(w, h, d);
    tower.rotation.y = random() * Math.PI;
    if (near || random() < 0.45) {
      const outline = new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ color: pick(edgeColors) }));
      tower.add(outline);
    }
    if (near) { // rooftop lights, seen from above
      for (let l = 0; l < 3; l++) {
        const lx = x + between(-w, w) * 0.35, lz = z + between(-d, d) * 0.35;
        mesh(new THREE.BoxGeometry(between(0.6, 1.4), 0.5, between(0.6, 1.4)), roof, lx, FLOOR + h + 0.25, lz, city);
        k.dot(pick([PINK, CYAN, GOLD]), 1.4, lx, FLOOR + h + 0.7, lz, 0.8, city);
      }
    } else if (random() < 0.5) {
      mesh(new THREE.CylinderGeometry(0.06, 0.12, 5, 5), roof, x, FLOOR + h + 2.5, z, city);
      const blink = k.dot(0xff3040, 2.2, x, FLOOR + h + 5.1, z, 1, city);
      const phase = random() * 6;
      animate(() => { blink.material.opacity = Math.sin(k.now() * 3 + phase) > 0.4 ? 1 : 0.1; });
    }
    // a glowing sign on the side that faces the pit
    if (random() < 0.3 && h > 14) {
      const sign = group(0, 0, 0, city);
      const toward = Math.atan2(-x, -z);
      const face = Math.min(w, d) / 2 + 0.3;
      sign.position.set(x + Math.sin(toward) * face, FLOOR + h * between(0.45, 0.75), z + Math.cos(toward) * face);
      sign.rotation.y = toward;
      const color = pick([PINK, CYAN, GOLD, 0x7dff6a]);
      const shape = random();
      const glowLine = new THREE.MeshBasicMaterial({ color });
      if (shape < 0.33) mesh(new THREE.TorusGeometry(1.6, 0.16, 8, 40), glowLine, 0, 0, 0, sign);
      else if (shape < 0.66) mesh(new THREE.TorusGeometry(1.8, 0.16, 8, 3), glowLine, 0, 0, 0, sign).rotation.z = Math.PI / 2;
      else for (const s of [-0.9, 0, 0.9]) {
        const chevron = mesh(new THREE.TorusGeometry(0.9, 0.14, 6, 2, Math.PI), glowLine, s, 0, 0, sign);
        chevron.rotation.z = -Math.PI / 2;
      }
      signs.push([glowLine, random() * 9]);
    }
  }
  animate(() => {
    const t = k.now();
    // signs flicker now and then, like old neon tubes
    for (const [m, phase] of signs) m.visible = Math.sin(t * 7 + phase) > -0.92 || Math.sin(t * 0.6 + phase) > 0;
  });

  // mountains on the horizon
  for (let i = 0; i < 28; i++) {
    const a = i / 28 * Math.PI * 2 + between(-0.05, 0.05), h = between(18, 42);
    const cone = new THREE.ConeGeometry(h * 0.95, h, 5);
    const peak = mesh(cone, new THREE.MeshBasicMaterial({ color: 0x150a33 }), Math.cos(a) * 150, FLOOR + h / 2, Math.sin(a) * 150, city);
    peak.rotation.y = random() * 3;
    peak.add(new THREE.LineSegments(new THREE.EdgesGeometry(cone), new THREE.LineBasicMaterial({ color: i % 2 ? PURPLE : 0x1f9bd0 })));
  }

  // the striped retro sun
  const sunPicture = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    const fill = g.createLinearGradient(0, 0, 0, 256);
    fill.addColorStop(0, '#fff35c');
    fill.addColorStop(0.5, '#ff8a3d');
    fill.addColorStop(1, '#ff1f8f');
    g.fillStyle = fill;
    g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill();
    for (let i = 0; i < 7; i++) g.clearRect(0, 140 + i * 17, 256, 3 + i * 1.7);
    return new THREE.CanvasTexture(c);
  })();
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunPicture, fog: false }));
  sun.position.set(0, 24, -175);
  sun.scale.set(80, 80, 1);
  city.add(sun);
  k.dot(0xff4d8f, 170, 0, 20, -180, 0.45, city);

  mirror(city);

  // ---------- Palm trees, dark against the glow ----------

  const trunkPiece = new THREE.CylinderGeometry(0.16, 0.22, 1, 8);
  trunkPiece.translate(0, 0.5, 0);
  const palmDark = toon(0x1a1036, { rim: PINK, rimStrength: 0.9, hard: true });
  const leaf = new THREE.PlaneGeometry(2.6, 0.55, 10, 1);
  const lp = leaf.attributes.position;
  for (let i = 0; i < lp.count; i++) {
    const x = lp.getX(i) + 1.3;                          // 0 at the trunk, 2.6 at the tip
    lp.setXYZ(i, x, -0.12 * x * x, lp.getY(i) * Math.sin(Math.min(1, x / 2.6) * Math.PI) * 1.2);
  }
  leaf.computeVertexNormals();
  const frondMaterial = toon(0x1f1240, { rim: CYAN, rimStrength: 0.8, hard: true, side: THREE.DoubleSide });
  for (let i = 0; i < 12; i++) {
    const [x, z] = spot(stageR + 8.5, stageR + 18);
    const palm = group(x, FLOOR, z);
    let joint = palm;
    const lean = between(-0.08, 0.08), segments = 6 + Math.floor(random() * 3);
    for (let s = 0; s < segments; s++) {
      const piece = mesh(trunkPiece, palmDark, 0, 0, 0, joint);
      piece.scale.set(1 - s * 0.05, 1, 1 - s * 0.05);
      piece.castShadow = true;
      joint = group(0, 0.95, 0, joint);
      joint.rotation.z = lean;
    }
    const top = group(0, 0, 0, joint);
    for (let f = 0; f < 8; f++) {
      const frond = mesh(leaf, frondMaterial, 0, 0, 0, top);
      frond.rotation.set(0, f / 8 * Math.PI * 2 + random() * 0.3, between(-0.1, 0.25));
    }
    const phase = random() * 7;
    animate(() => { top.rotation.z = Math.sin(k.now() * 0.8 + phase) * 0.06; });
    palm.rotation.y = random() * 6;
    mirror(palm);
    tall.push(palm);
  }

  // ---------- Street lamps around the stage ----------

  const post = new THREE.CylinderGeometry(0.07, 0.1, 3, 6);
  post.translate(0, 1.5, 0);
  const arm = new THREE.TorusGeometry(0.45, 0.06, 6, 12, Math.PI);
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2 + 0.31;
    const r = stageR + 9;
    const lamp = group(Math.cos(a) * r, FLOOR, Math.sin(a) * r);
    lamp.rotation.y = -a;
    mesh(post, metal, 0, 0, 0, lamp);
    mesh(arm, metal, -0.45, 3, 0, lamp);
    const color = i % 2 ? CYAN : PINK;
    mesh(new THREE.BoxGeometry(0.4, 0.12, 0.25), new THREE.MeshBasicMaterial({ color }), -0.9, 2.95, 0, lamp);
    k.dot(color, 2.5, -0.9, 2.85, 0, 0.7, lamp);
    const pool = mesh(new THREE.CircleGeometry(1.6, 24), additive(color, 0.12), -0.9, -FLOOR + FLOOR + 0.03, 0, lamp);
    pool.rotation.x = -Math.PI / 2;
    pool.renderOrder = 5;
    mirror(lamp);
    tall.push(lamp);
  }

  // ---------- Highways with light trails ----------

  const roadAngles = [0.35, 1.95, 3.55, 5.0];
  const asphalt = new THREE.MeshBasicMaterial({ color: 0x1a1240, transparent: true, opacity: 0.55, depthWrite: false });
  const trail = new THREE.BoxGeometry(0.12, 0.05, 3.5);
  for (const a of roadAngles) {
    const road = group(0, FLOOR + 0.01, 0);
    road.rotation.y = -a + Math.PI / 2;
    const start = stageR + 13, length = 170;
    const strip = mesh(new THREE.PlaneGeometry(3.2, length), asphalt, 0, 0, start + length / 2, road);
    strip.rotation.x = -Math.PI / 2;
    strip.renderOrder = 3;
    for (const side of [-1.55, 1.55]) {
      const edge = mesh(new THREE.PlaneGeometry(0.08, length), new THREE.MeshBasicMaterial({ color: side < 0 ? PINK : CYAN }), side, 0.01, start + length / 2, road);
      edge.rotation.x = -Math.PI / 2;
      edge.renderOrder = 3;
    }
    for (let i = 0; i < 8; i++) {
      const out = i % 2 === 0;
      const car = mesh(trail, new THREE.MeshBasicMaterial({ color: out ? 0xffffff : 0xff2a40 }), out ? -0.7 : 0.7, 0.05, 0, road);
      car.renderOrder = 4;
      const speed = between(18, 34), offset = random() * length;
      animate(() => {
        const travel = (offset + k.now() * speed) % length;
        car.position.z = start + (out ? travel : length - travel);
      });
    }
  }

  // ---------- Flying cars ----------

  for (let i = 0; i < 7; i++) {
    const car = group();
    const body = mesh(new THREE.BoxGeometry(1.4, 0.35, 0.7), toon(0x241a55, { rim: CYAN, rimStrength: 0.7 }), 0, 0, 0, car);
    mesh(new THREE.BoxGeometry(0.7, 0.25, 0.6), toon(0x3a2a80, { rim: PINK, rimStrength: 0.7 }), -0.1, 0.27, 0, car);
    body.castShadow = false;
    mesh(new THREE.BoxGeometry(1.3, 0.04, 0.6), new THREE.MeshBasicMaterial({ color: pick([PINK, CYAN]) }), 0, -0.2, 0, car);
    k.dot(0xffffff, 0.8, 0.75, 0, 0.2, 1, car);
    k.dot(0xffffff, 0.8, 0.75, 0, -0.2, 1, car);
    k.dot(0xff2040, 0.7, -0.75, 0, 0, 1, car);
    const r = between(26, 55), h = between(9, 18), speed = between(0.06, 0.12) * (random() < 0.5 ? 1 : -1), phase = random() * 7;
    animate(() => {
      const a = k.now() * speed + phase;
      car.position.set(Math.cos(a) * r, h + Math.sin(k.now() + phase) * 0.4, Math.sin(a) * r);
      car.rotation.y = -a + (speed > 0 ? -Math.PI / 2 : Math.PI / 2) + Math.PI;
    });
  }

  // ---------- Searchlights sweeping the sky ----------

  for (let i = 0; i < 5; i++) {
    const [x, z] = spot(60, 95);
    const beam = k.ray(pick([CYAN, PINK, PURPLE]), x, FLOOR, z, 3.5, 80, Math.PI - 0.35, 0, 0.12);
    const phase = random() * 7, speed = between(0.2, 0.4);
    animate(() => {
      beam.rotation.y = k.now() * speed + phase;
      beam.rotation.z = Math.PI - 0.3 - Math.sin(k.now() * 0.5 + phase) * 0.15;
    });
  }

  // ---------- Floating holograms ----------

  const shapes = [
    new THREE.OctahedronGeometry(1), new THREE.IcosahedronGeometry(1),
    new THREE.TorusKnotGeometry(0.7, 0.2, 48, 6), new THREE.TetrahedronGeometry(1.2), new THREE.BoxGeometry(1.3, 1.3, 1.3),
  ];
  for (let i = 0; i < 12; i++) {
    const [x, z] = spot(stageR + 10, stageR + 26);
    const color = pick([CYAN, PINK, GOLD, 0x7dff6a, PURPLE]);
    const holo = group(x, between(2.5, 9), z);
    const shape = pick(shapes);
    holo.add(new THREE.LineSegments(new THREE.EdgesGeometry(shape), new THREE.LineBasicMaterial({ color })));
    mesh(shape, additive(color, 0.18), 0, 0, 0, holo);
    k.dot(color, 4, 0, 0, 0, 0.25, holo);
    holo.scale.setScalar(between(0.9, 2));
    const baseY = holo.position.y, turn = between(-1, 1), phase = random() * 7;
    animate(dt => {
      holo.rotation.x += dt * turn;
      holo.rotation.y += dt * 0.6;
      holo.position.y = baseY + Math.sin(k.now() * 0.8 + phase);
    });
    tall.push(holo);
  }

  // glowing specks rising from the stage
  const specks = k.specks(PINK, 90, () => {
    const [x, z] = spot(stageR + 0.5, stageR + 10);
    return new THREE.Vector3(x, between(FLOOR, 8), z);
  }, 0.25, 0.9);
  animate(dt => {
    const p = specks.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let y = p.getY(i) + dt * (0.6 + (i % 5) * 0.2);
      if (y > 9) y = FLOOR;
      p.setY(i, y);
    }
    p.needsUpdate = true;
  });

  // a shooting star now and then
  const shooter = mesh(new THREE.BoxGeometry(0.15, 0.15, 6), additive(0xffffff, 0.9), 0, -100, 0);
  let next = 4, flight = 0, from = new THREE.Vector3(), dir = new THREE.Vector3();
  animate(dt => {
    next -= dt;
    if (next <= 0) {
      next = between(6, 14);
      flight = 1.2;
      from.set(between(-80, 80), between(50, 80), between(-150, -100));
      dir.set(between(-1, 1), -0.35, between(0.2, 0.5)).normalize();
      shooter.lookAt(dir.clone().add(shooter.position));
    }
    if (flight > 0) {
      flight -= dt;
      shooter.position.copy(from).addScaledVector(dir, (1.2 - flight) * 90);
      shooter.lookAt(shooter.position.clone().add(dir));
      shooter.material.opacity = Math.min(1, flight * 2);
    } else shooter.position.y = -100;
  });
}
