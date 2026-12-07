// The world around the pit: one builder per theme.
// Everything is made from simple shapes and painted textures, so nothing is downloaded.

const Scenery = (() => {
  let root = new THREE.Group();

  let animations = [];  // functions run every frame
  let tall = [];        // things that hide when they would block your view of the pit
  let time = 0;
  let flash = 0;        // lightning brightness
  let seed = 1;

  // "Random" numbers that repeat, so a theme looks the same every time.
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const between = (a, b) => a + random() * (b - a);
  const pick = list => list[Math.floor(random() * list.length)];
  const animate = fn => animations.push(fn);

  const lambert = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra });
  const basic = (color, extra) => new THREE.MeshBasicMaterial({ color, ...extra });

  function mesh(geometry, material, x = 0, y = 0, z = 0, parent = root) {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }

  function group(x = 0, y = 0, z = 0, parent = root) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  }

  // A random spot on a ring around the pit.
  function spot(from, to) {
    const angle = random() * Math.PI * 2;
    const radius = between(from, to);
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  }

  const sphere = new THREE.SphereGeometry(1, 14, 10);
  const rock = new THREE.DodecahedronGeometry(1);

  function ball(material, radius, x, y, z, parent) {
    const m = mesh(sphere, material, x, y, z, parent);
    m.scale.setScalar(radius);
    return m;
  }

  // ---------- Sky ----------

  function sky(top, middle, bottom) {
    const dome = mesh(new THREE.SphereGeometry(230, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        top: { value: new THREE.Color(top) },
        middle: { value: new THREE.Color(middle) },
        bottom: { value: new THREE.Color(bottom) },
      },
      vertexShader: `
        varying float h;
        void main() {
          h = normalize(position).y;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 top; uniform vec3 middle; uniform vec3 bottom;
        varying float h;
        void main() {
          vec3 c = h > 0.0 ? mix(middle, top, pow(h, 0.5)) : mix(middle, bottom, pow(-h, 0.5));
          gl_FragColor = vec4(c, 1.0);
        }`,
    }));
    dome.renderOrder = -1;
  }

  // A soft round glow that always faces the camera.
  let glowMap = null; // one soft-dot picture, shared by every glow

  function glowSprite(color, scale, x, y, z, opacity = 1, parent = root) {
    glowMap = glowMap || BlockLooks.paint((g, s) => {
      const fade = g.createRadialGradient(s / 2, s / 2, 1, s / 2, s / 2, s / 2);
      fade.addColorStop(0, 'rgba(255,255,255,1)');
      fade.addColorStop(0.4, 'rgba(255,255,255,0.45)');
      fade.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = fade;
      g.fillRect(0, 0, s, s);
    }, 64);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowMap, color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    sprite.position.set(x, y, z);
    sprite.scale.set(scale, scale, 1);
    parent.add(sprite);
    return sprite;
  }

  // Many tiny dots (stars).
  function stars(color, count, minHeight) {
    const points = [];
    for (let i = 0; i < count; i++) {
      const angle = random() * Math.PI * 2, h = between(minHeight, 1), r = 200;
      const flat = Math.sqrt(1 - h * h) * r;
      points.push(new THREE.Vector3(Math.cos(angle) * flat, h * r, Math.sin(angle) * flat));
    }
    const cloud = new THREE.Points(new THREE.BufferGeometry().setFromPoints(points),
      new THREE.PointsMaterial({ color, size: 1.4, fog: false }));
    root.add(cloud);
    return cloud;
  }

  function flatGround(radius, texture) {
    const ground = mesh(new THREE.CircleGeometry(radius, 64),
      lambert(0xffffff, { map: texture }), 0, -0.06, 0);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    return ground;
  }

  // ---------- Cartoon: a floating island above the clouds ----------

  function cartoon(half) {
    const radius = half + 10;
    sky(0x2f8fe8, 0xaee4ff, 0xd9f6ff);

    const grass = BlockLooks.paint((g, s) => {
      g.fillStyle = '#7fd650'; g.fillRect(0, 0, s, s);
      BlockLooks.speckle(g, s, ['#8fe45c', '#6cc43f', '#9bea6b'], 220, 5);
    }, 256);
    grass.wrapS = grass.wrapT = THREE.RepeatWrapping;
    grass.repeat.set(4, 4);
    flatGround(radius, grass);
    mesh(new THREE.CylinderGeometry(radius, radius * 0.92, 1.4, 64, 1, true), lambert(0x5fb83a), 0, -0.76, 0);
    const dirt = mesh(new THREE.ConeGeometry(radius * 0.92, radius * 1.1, 11, 3, true),
      lambert(0xb07a48, { flatShading: true }), 0, -1.46 - radius * 0.55, 0);
    dirt.rotation.x = Math.PI;

    // Lollipop trees
    const trunk = new THREE.CylinderGeometry(0.18, 0.26, 1.4, 8);
    const wood = lambert(0x9c6b3f);
    const crowns = [0x3fbf5f, 0x66d94f, 0xff9ec2, 0xffc14d].map(c => lambert(c));
    for (let i = 0; i < 22; i++) {
      const [x, z] = spot(half + 3.5, radius - 1.2);
      const tree = group(x, 0, z);
      const s = between(0.7, 1.25), leaves = pick(crowns);
      mesh(trunk, wood, 0, 0.7, 0, tree);
      ball(leaves, 0.95, 0, 1.9, 0, tree);
      ball(leaves, 0.6, 0.55, 1.5, 0.2, tree);
      ball(leaves, 0.55, -0.5, 1.6, -0.2, tree);
      tree.scale.setScalar(s);
      tall.push(tree);
    }

    // Flowers
    const petals = [0xff5c7a, 0xffffff, 0xffd43b, 0xb97cff].map(c => lambert(c));
    const heart = lambert(0xffb000);
    for (let i = 0; i < 110; i++) {
      const [x, z] = spot(half + 0.8, radius - 0.4);
      const flower = group(x, 0.12, z);
      const color = pick(petals);
      for (let p = 0; p < 5; p++) {
        const a = p / 5 * Math.PI * 2;
        ball(color, 0.11, Math.cos(a) * 0.14, 0, Math.sin(a) * 0.14, flower).scale.y = 0.05;
      }
      ball(heart, 0.08, 0, 0.04, 0, flower);
    }

    // A pond with a duck
    const [px, pz] = [-(half + 3.4), half * 0.4 + 1];
    const water = mesh(new THREE.CircleGeometry(2.1, 32), lambert(0x3a9fe0), px, 0.0, pz);
    water.rotation.x = -Math.PI / 2;
    const duck = group(px, 0.2, pz);
    const yellow = lambert(0xffe14d);
    ball(yellow, 0.4, 0, 0, 0, duck).scale.y = 0.28;
    ball(yellow, 0.24, 0.32, 0.32, 0, duck);
    mesh(new THREE.ConeGeometry(0.09, 0.22, 8), lambert(0xff8a1f), 0.6, 0.3, 0, duck).rotation.z = -Math.PI / 2;
    ball(lambert(0x1a1a1a), 0.04, 0.48, 0.4, 0.17, duck);
    animate(() => {
      duck.position.set(px + Math.cos(time * 0.5), 0.2 + Math.sin(time * 4) * 0.03, pz + Math.sin(time * 0.5));
      duck.rotation.y = -time * 0.5 - Math.PI / 2;
    });

    // Clouds drifting around and below the island
    const white = lambert(0xffffff, { emissive: 0x9fb8cc });
    const clouds = group();
    for (let i = 0; i < 26; i++) {
      const [x, z] = spot(radius + 3, radius + 40);
      const cloud = group(x, between(-22, 3), z, clouds);
      for (let b = 0; b < 5; b++) {
        ball(white, between(0.9, 2), b * 1.3 - 2.6, between(-0.3, 0.5), between(-0.6, 0.6), cloud);
      }
    }
    animate(dt => { clouds.rotation.y += dt * 0.025; });

    // Balloons
    const string = new THREE.CylinderGeometry(0.015, 0.015, 1.6, 4);
    for (let i = 0; i < 9; i++) {
      const [x, z] = spot(half + 6, radius + 6);
      const balloon = group(x, between(4, 11), z);
      const color = pick([0xff4d6d, 0x4dabf7, 0xffd43b, 0x9775fa]);
      ball(lambert(color, { emissive: color, emissiveIntensity: 0.25 }), 0.65, 0, 0, 0, balloon).scale.y = 0.8;
      mesh(string, basic(0x555555), 0, -1.5, 0, balloon);
      const base = balloon.position.y, phase = random() * 7;
      animate(() => { balloon.position.y = base + Math.sin(time + phase) * 0.6; });
      tall.push(balloon);
    }

    // Butterflies
    const wing = new THREE.CircleGeometry(0.2, 10);
    wing.translate(0.2, 0, 0);
    wing.rotateX(-Math.PI / 2);
    for (let i = 0; i < 7; i++) {
      const color = basic(pick([0xff7ad1, 0xffa31a, 0x7a5cff]), { side: THREE.DoubleSide });
      const fly = group();
      const left = mesh(wing, color, 0, 0, 0, fly), right = mesh(wing, color, 0, 0, 0, fly);
      right.scale.x = -1;
      const r = between(half + 1.5, half + 6), phase = random() * 7, speed = between(0.2, 0.5);
      animate(() => {
        const a = time * speed + phase;
        fly.position.set(Math.cos(a) * r, 1.4 + Math.sin(a * 5) * 0.4, Math.sin(a) * r);
        fly.rotation.y = -a;
        left.rotation.z = Math.sin(time * 14 + phase) * 1.1;
        right.rotation.z = -left.rotation.z;
      });
    }

    // Rainbow in the distance
    [0xff4d4d, 0xff9f1c, 0xffe14d, 0x51cf66, 0x339af0, 0x845ef7].forEach((color, i) => {
      mesh(new THREE.TorusGeometry(46 - i * 1.5, 0.75, 6, 80, Math.PI),
        basic(color, { transparent: true, opacity: 0.8 }), 0, -14, -58);
    });
    glowSprite(0xfff2a8, 34, 55, 45, -90);
    cartoonVillage(half, radius);
  }

  function cartoonVillage(half, radius) {
    const cream = lambert(0xfff3d6), red = lambert(0xe8505b), brown = lambert(0x8a5a32);
    const glass = lambert(0x9fe3ff, { emissive: 0x2f6f8f });

    // Windmill
    const mill = group(-(half + 8), 0, -7.5);
    mill.rotation.y = 0.65;
    mesh(new THREE.CylinderGeometry(0.85, 1.35, 4, 10), cream, 0, 2, 0, mill);
    mesh(new THREE.ConeGeometry(1.15, 1.3, 10), red, 0, 4.65, 0, mill);
    mesh(new THREE.BoxGeometry(0.6, 1, 0.2), brown, 0, 0.5, 1.28, mill);
    ball(glass, 0.28, 0, 2.4, 0.98, mill).scale.z = 0.12;
    const sails = group(0, 3.6, 1.35, mill);
    ball(brown, 0.22, 0, 0, 0.1, sails);
    const arm = new THREE.BoxGeometry(0.12, 2.8, 0.08);
    arm.translate(0, 1.4, 0);
    const cloth = new THREE.BoxGeometry(0.6, 2.1, 0.05);
    cloth.translate(0.34, 1.65, 0);
    for (let i = 0; i < 4; i++) {
      const sail = group(0, 0, 0, sails);
      sail.rotation.z = i * Math.PI / 2;
      mesh(arm, brown, 0, 0, 0, sail);
      mesh(cloth, red, 0, 0, 0, sail);
    }
    animate(dt => { sails.rotation.z += dt * 0.9; });
    tall.push(mill);

    // Cottages with smoking chimneys
    const roofs = [lambert(0xff7a59), lambert(0x5b8def)];
    const roof = new THREE.ConeGeometry(1.8, 1.4, 4);
    roof.rotateY(Math.PI / 4);
    const puffs = lambert(0xffffff, { emissive: 0x8899aa, transparent: true, opacity: 0.85 });
    [[half + 7.5, -6.5, -0.6], [-(half + 6), 3.2, 1.9]].forEach(([x, z, turn], i) => {
      const house = group(x, 0, z);
      house.rotation.y = turn;
      mesh(new THREE.BoxGeometry(2.2, 1.5, 2.2), cream, 0, 0.75, 0, house);
      mesh(roof, roofs[i], 0, 2.2, 0, house);
      mesh(new THREE.BoxGeometry(0.36, 1, 0.36), brown, 0.6, 2.4, -0.3, house);
      mesh(new THREE.BoxGeometry(0.55, 0.9, 0.1), brown, -0.45, 0.45, 1.11, house);
      mesh(new THREE.BoxGeometry(0.6, 0.55, 0.1), glass, 0.5, 0.85, 1.11, house);
      for (let p = 0; p < 6; p++) {
        const puff = ball(puffs, 0.2, 0.6, 3, -0.3, house);
        animate(() => {
          const t = (time * 0.25 + p / 6) % 1;
          puff.position.set(0.6 + t * 1.2, 2.9 + t * 2.4, -0.3);
          puff.scale.setScalar(0.12 + 0.3 * Math.sin(t * Math.PI));
        });
      }
      tall.push(house);
    });

    // Picket fences
    const picket = new THREE.BoxGeometry(0.14, 0.7, 0.07), rail = new THREE.BoxGeometry(0.75, 0.09, 0.05);
    const white = lambert(0xffffff, { emissive: 0x555555 });
    for (const from of [0.35, 2.1, 3.7, 5.2]) {
      for (let i = 0; i < 12; i++) {
        const a = from + i * 0.7 / (half + 6), r = half + 6;
        const post = group(Math.cos(a) * r, 0, Math.sin(a) * r);
        post.rotation.y = -a + Math.PI / 2;
        mesh(picket, white, 0, 0.35, 0, post);
        mesh(rail, white, 0.35, 0.45, 0, post);
      }
    }

    // Stepping stones
    const stone = lambert(0xf0e4c8);
    const disc = new THREE.CylinderGeometry(0.4, 0.45, 0.1, 10);
    for (let i = 0; i < 9; i++) {
      const t = i / 8, a = -0.2 - t * 0.5;
      const r = half + 1.8 + t * 6;
      mesh(disc, stone, Math.cos(a) * r, 0.02, Math.sin(a) * r).scale.setScalar(between(0.7, 1.1));
    }

    // Candy-striped hot-air balloon
    const stripes = BlockLooks.paint((g, s) => {
      ['#ff5d73', '#ffd43b', '#4dabf7', '#ffffff'].forEach((color, k) => {
        g.fillStyle = color;
        for (let i = 0; i < 3; i++) g.fillRect((i * 4 + k) * s / 12, 0, s / 12 + 1, s);
      });
    }, 256);
    const flyer = group();
    mesh(sphere, lambert(0xffffff, { map: stripes, emissive: 0x333333 }), 0, 0, 0, flyer).scale.set(1.7, 2, 1.7);
    mesh(new THREE.BoxGeometry(0.8, 0.6, 0.8), brown, 0, -3, 0, flyer);
    for (const [x, z] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) {
      mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.3, 4), brown, x, -2.2, z, flyer);
    }
    animate(() => {
      const a = -0.5 + time * 0.05;
      flyer.position.set(Math.cos(a) * (half + 11), 6.5 + Math.sin(time * 0.6) * 0.7, Math.sin(a) * (half + 11));
    });
    tall.push(flyer);

    // A smiling sun
    const face = BlockLooks.paint((g, s) => {
      g.fillStyle = '#ffd22e';
      g.beginPath(); g.arc(s / 2, s / 2, 86, 0, 7); g.fill();
      g.strokeStyle = '#ffd22e'; g.lineWidth = 14; g.lineCap = 'round';
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * Math.PI * 2;
        g.beginPath();
        g.moveTo(s / 2 + Math.cos(a) * 98, s / 2 + Math.sin(a) * 98);
        g.lineTo(s / 2 + Math.cos(a) * 120, s / 2 + Math.sin(a) * 120);
        g.stroke();
      }
      g.fillStyle = '#5a3a10';
      for (const x of [-30, 30]) { g.beginPath(); g.ellipse(s / 2 + x, s / 2 - 18, 9, 15, 0, 0, 7); g.fill(); }
      g.strokeStyle = '#5a3a10'; g.lineWidth = 9;
      g.beginPath(); g.arc(s / 2, s / 2 + 8, 42, 0.35, 2.8); g.stroke();
    }, 256);
    const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: face, fog: false }));
    sun.position.set(55, 42, -88);
    sun.scale.set(20, 20, 1);
    root.add(sun);
  }

  // ---------- Neon: a glowing arcade world ----------

  function neon(half) {
    sky(0x05030f, 0x3a0f5e, 0x07061a);
    stars(0xbfd8ff, 700, 0.05);

    neonCity(half);

    // Endless grid that scrolls past
    const grid = BlockLooks.paint((g, s) => {
      g.fillStyle = '#07061a'; g.fillRect(0, 0, s, s);
      g.strokeStyle = '#5a1468'; g.lineWidth = 3; g.strokeRect(0, 0, s, s);
    }, 64);
    grid.wrapS = grid.wrapT = THREE.RepeatWrapping;
    grid.repeat.set(120, 120);
    const ground = mesh(new THREE.PlaneGeometry(280, 280), basic(0xffffff, { map: grid }), 0, -0.4, 0);
    ground.rotation.x = -Math.PI / 2;
    animate(dt => { grid.offset.y += dt * 0.35; });

    // Platform with pulsing rings
    mesh(new THREE.CylinderGeometry(half + 2, half + 2.4, 0.32, 8), basic(0x0d0b2b), 0, -0.23, 0);
    [[half + 2, 0xb026ff], [half + 3.2, 0xff2079], [half + 4.4, 0x7a2cff]].forEach(([r, color], i) => {
      const ring = mesh(new THREE.TorusGeometry(r, 0.07, 6, 96), basic(color, { transparent: true }), 0, 0, 0);
      ring.rotation.x = Math.PI / 2;
      animate(() => { ring.material.opacity = 0.45 + 0.55 * Math.max(0, Math.sin(time * 3.4 - i * 1.1)); });
    });

    // Equalizer pillars that dance to a beat
    const bar = new THREE.BoxGeometry(0.55, 1, 0.55);
    bar.translate(0, 0.5, 0);
    const colors = [0x00e5ff, 0xff2079, 0xb026ff].map(c => basic(c, { transparent: true, opacity: 0.6 }));
    for (let i = 0; i < 48; i++) {
      const a = i / 48 * Math.PI * 2;
      const pillar = mesh(bar, colors[i % 3], Math.cos(a) * (half + 8), -0.4, Math.sin(a) * (half + 8));
      pillar.rotation.y = -a;
      animate(() => {
        pillar.scale.y = 0.2 + 1.8 * Math.abs(Math.sin(time * 1.7 + i * 0.55) * Math.sin(time * 3.4 + i * 1.9));
      });
      tall.push(pillar);
    }

    // Floating wireframe shapes
    const shapes = [
      new THREE.OctahedronGeometry(1), new THREE.IcosahedronGeometry(1),
      new THREE.TorusGeometry(0.8, 0.25, 8, 16), new THREE.TetrahedronGeometry(1.2),
    ];
    for (let i = 0; i < 18; i++) {
      const [x, z] = spot(half + 11, half + 28);
      const shape = new THREE.LineSegments(new THREE.EdgesGeometry(pick(shapes)),
        new THREE.LineBasicMaterial({ color: pick([0x00e5ff, 0xff2079, 0xf8ff00, 0x39ff14]) }));
      shape.position.set(x, between(1, 10), z);
      shape.scale.setScalar(between(0.8, 2.2));
      root.add(shape);
      const base = shape.position.y, turn = between(-1, 1), phase = random() * 7;
      animate(dt => {
        shape.rotation.x += dt * turn;
        shape.rotation.y += dt * 0.6;
        shape.position.y = base + Math.sin(time * 0.8 + phase);
      });
      tall.push(shape);
    }

    // Wireframe mountains on the horizon
    for (let i = 0; i < 26; i++) {
      const a = i / 26 * Math.PI * 2, h = between(10, 28);
      const peak = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.ConeGeometry(h * 0.9, h, 6)),
        new THREE.LineBasicMaterial({ color: i % 2 ? 0x7a2cff : 0x00a8c8 }));
      peak.position.set(Math.cos(a) * 110, h / 2 - 1, Math.sin(a) * 110);
      root.add(peak);
    }

    // Retro striped sunset
    const sunTexture = BlockLooks.paint((g, s) => {
      const fill = g.createLinearGradient(0, 0, 0, s);
      fill.addColorStop(0, '#fff35c');
      fill.addColorStop(0.55, '#ff7a3d');
      fill.addColorStop(1, '#ff2079');
      g.fillStyle = fill;
      g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 2, 0, 7); g.fill();
      for (let i = 0; i < 6; i++) g.clearRect(0, s * 0.55 + i * 20, s, 3 + i * 1.6);
    }, 256);
    const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTexture, fog: false }));
    sun.position.set(0, 20, -150);
    sun.scale.set(60, 60, 1);
    root.add(sun);

    // Light trails racing over the floor
    const streak = new THREE.BoxGeometry(0.08, 0.04, 4);
    for (let i = 0; i < 16; i++) {
      const x = (random() < 0.5 ? -1 : 1) * between(half + 5.5, half + 30);
      const trail = mesh(streak, basic(pick([0x00e5ff, 0xff2079, 0xf8ff00])), x, -0.3, 0);
      const speed = between(10, 26), start = random() * 100;
      animate(() => { trail.position.z = ((start + time * speed) % 100) - 50; });
    }
  }

  function neonCity(half) {
    // A skyline of towers with lit windows
    const windows = ['#00e5ff', '#ff2079', '#f8ff00'].map(color => BlockLooks.paint((g, s) => {
      g.fillStyle = '#0c0a24'; g.fillRect(0, 0, s, s);
      for (let y = 6; y < s - 6; y += 12) {
        for (let x = 6; x < s - 6; x += 12) {
          g.fillStyle = random() < 0.35 ? color : '#1b1840';
          g.fillRect(x, y, 6, 7);
        }
      }
    }, 128));
    const walls = windows.map(map => basic(0xffffff, { map }));
    const rims = [0x00e5ff, 0xff2079, 0x8a4dff].map(color => new THREE.LineBasicMaterial({ color }));
    const block = new THREE.BoxGeometry(1, 1, 1);
    block.translate(0, 0.5, 0);
    const outline = new THREE.EdgesGeometry(block);
    for (let i = 0; i < 80; i++) {
      const a = i / 80 * Math.PI * 2 + between(-0.05, 0.05), r = half + between(14, 34);
      const tower = group(Math.cos(a) * r, -0.4, Math.sin(a) * r);
      tower.rotation.y = -a;
      tower.scale.set(between(1.5, 3.2), between(2, 11) * (r > half + 22 ? 1.4 : 1), between(1.5, 3.2));
      mesh(block, walls[i % 3], 0, 0, 0, tower);
      tower.add(new THREE.LineSegments(outline, rims[(i + 1) % 3]));
      tower.userData.reach = 90; // far, but still hidden when in front of you
      tall.push(tower);
    }

    // Flying cars
    const hull = new THREE.BoxGeometry(0.55, 0.25, 1.2), tail = new THREE.BoxGeometry(0.08, 0.05, 2.2);
    for (let i = 0; i < 9; i++) {
      const color = pick([0x00e5ff, 0xff2079, 0xf8ff00, 0x39ff14]);
      const car = group();
      mesh(hull, basic(0x2a2560), 0, 0, 0, car);
      mesh(tail, basic(color, { transparent: true, opacity: 0.7 }), 0, 0, -1.7, car);
      glowSprite(color, 1, 0, 0, -0.65, 1, car);
      glowSprite(0xffffff, 0.5, 0, 0, 0.65, 1, car);
      const r = half + between(8, 15), h = between(2.5, 9), start = random() * 7;
      const pace = between(0.25, 0.6) * (i % 2 ? 1 : -1);
      animate(() => {
        const a = start + time * pace;
        car.position.set(Math.cos(a) * r, h, Math.sin(a) * r);
        car.rotation.y = -a + (pace > 0 ? 0 : Math.PI);
      });
      tall.push(car);
    }

    // Sweeping searchlights
    const beam = new THREE.CylinderGeometry(2.2, 0.15, 26, 20, 1, true);
    beam.translate(0, 13, 0);
    [0x00e5ff, 0xff2079, 0x8a4dff, 0xf8ff00].forEach((color, i) => {
      const a = i * Math.PI / 2 + Math.PI / 4;
      const light = group(Math.cos(a) * (half + 13), 0, Math.sin(a) * (half + 13));
      const cone = mesh(beam, basic(color, {
        transparent: true, opacity: 0.045, depthWrite: false,
        blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      }), 0, 0, 0, light);
      animate(() => {
        cone.rotation.x = Math.sin(time * 0.5 + i * 2) * 0.35;
        cone.rotation.z = Math.cos(time * 0.37 + i) * 0.35;
      });
      tall.push(light);
    });

    // Little data cubes rising from the grid
    const bit = new THREE.BoxGeometry(0.12, 0.12, 0.12);
    const bits = [0x00e5ff, 0xff2079, 0x39ff14].map(c => basic(c));
    for (let i = 0; i < 110; i++) {
      const [x, z] = spot(half + 5, half + 18);
      const cube = mesh(bit, bits[i % 3], x, 0, z);
      const start = random() * 10, pace = between(0.5, 1.8);
      animate(() => {
        cube.position.y = (start + time * pace) % 10;
        cube.rotation.set(time * 2, time * 1.5, 0);
        cube.scale.setScalar(1 - cube.position.y / 10);
      });
    }
  }

  // ---------- Forest: a sunny clearing (built in forest.js) ----------

  const forest = half => buildForest(half, {
    root, random, between, pick, animate, tall, lambert, basic,
    mesh, group, spot, ball, glowSprite, sky,
  });

  // ---------- Nightmare: a haunted graveyard ----------

  function nightmare(half) {
    sky(0x05030a, 0x33101a, 0x0b0507);
    stars(0xaa9999, 180, 0.25);

    const soil = BlockLooks.paint((g, s) => {
      g.fillStyle = '#2b1a1c'; g.fillRect(0, 0, s, s);
      BlockLooks.speckle(g, s, ['#1f1214', '#35222a', '#3a2a2a'], 700, 2);
      g.strokeStyle = '#0d0506';
      for (let i = 0; i < 12; i++) BlockLooks.crack(g, Math.random() * s, Math.random() * s, 5, 2);
    }, 256);
    soil.wrapS = soil.wrapT = THREE.RepeatWrapping;
    soil.repeat.set(22, 22);
    flatGround(120, soil);

    hauntedHouse(half);

    // Glowing summoning circle around the pit
    const circle = [half * 1.42 + 0.4, half * 1.42 + 1.1].map(r => {
      const ring = mesh(new THREE.TorusGeometry(r, 0.05, 4, 96), basic(0xff1a1a, { transparent: true }), 0, 0, 0);
      ring.rotation.x = Math.PI / 2;
      return ring;
    });
    animate(() => circle.forEach((r, i) => { r.material.opacity = 0.35 + 0.35 * Math.sin(time * 2 + i * 3); }));

    // Twisted dead trees
    const limb = new THREE.CylinderGeometry(0.55, 1, 1, 6);
    limb.translate(0, 0.5, 0);
    const deadWood = lambert(0x2a1d1c, { flatShading: true });
    function branch(parent, length, thickness, depth) {
      mesh(limb, deadWood, 0, 0, 0, parent).scale.set(thickness, length, thickness);
      if (depth === 0) return;
      for (let i = 0; i < 2 + (random() < 0.4 ? 1 : 0); i++) {
        const joint = group(0, length * between(0.7, 1), 0, parent);
        joint.rotation.set(between(-0.9, 0.9), random() * 7, between(-0.9, 0.9));
        branch(joint, length * 0.68, thickness * 0.55, depth - 1);
      }
    }
    for (let i = 0; i < 24; i++) {
      const [x, z] = i < 10 ? spot(half + 6, half + 11) : spot(half + 11, half + 38);
      const tree = group(x, 0, z);
      branch(tree, between(1.6, 2.6), 0.3, 3);
      tall.push(tree);
    }

    // Tombstones and crosses
    const slab = new THREE.BoxGeometry(0.8, 0.9, 0.18);
    const top = new THREE.CylinderGeometry(0.4, 0.4, 0.18, 16, 1, false, Math.PI / 2, Math.PI);
    top.rotateX(Math.PI / 2);
    const post = new THREE.BoxGeometry(0.18, 1.3, 0.16), arm = new THREE.BoxGeometry(0.75, 0.18, 0.16);
    const grave = [0x6d6870, 0x55505a, 0x7a7068].map(c => lambert(c, { flatShading: true }));
    for (let i = 0; i < 30; i++) {
      const [x, z] = spot(half * 1.45 + 2, half + 13);
      const g = group(x, 0, z);
      const color = pick(grave);
      if (random() < 0.7) {
        mesh(slab, color, 0, 0.45, 0, g);
        mesh(top, color, 0, 0.9, 0, g);
      } else {
        mesh(post, color, 0, 0.65, 0, g);
        mesh(arm, color, 0, 0.95, 0, g);
      }
      g.rotation.set(between(-0.15, 0.15), Math.atan2(x, z) + between(-0.4, 0.4), between(-0.18, 0.18));
      g.scale.setScalar(between(0.8, 1.2));
    }

    // Jack-o'-lanterns
    const orange = lambert(0xd96a10, { emissive: 0x401800 });
    const fire = basic(0xffd23a);
    const eye = new THREE.ConeGeometry(0.1, 0.16, 3);
    for (let i = 0; i < 9; i++) {
      const [x, z] = spot(half * 1.45 + 1.4, half + 7);
      const pumpkin = group(x, 0.34, z);
      ball(orange, 0.45, 0, 0, 0, pumpkin).scale.y = 0.36;
      mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.2, 5), lambert(0x3d5a22), 0, 0.4, 0, pumpkin);
      for (const side of [-0.15, 0.15]) mesh(eye, fire, side, 0.08, 0.42, pumpkin).rotation.x = -0.2;
      mesh(new THREE.BoxGeometry(0.36, 0.07, 0.05), fire, 0, -0.14, 0.42, pumpkin);
      pumpkin.rotation.y = Math.atan2(x, z) + Math.PI; // faces the pit
      const light = glowSprite(0xff7a18, 2.2, 0, 0, 0, 0.5, pumpkin);
      const phase = random() * 9;
      animate(() => { light.material.opacity = 0.35 + 0.2 * Math.sin(time * 11 + phase) * Math.sin(time * 7); });
    }

    // Eyes watching from the dark, blinking
    for (let i = 0; i < 12; i++) {
      const [x, z] = spot(half + 9, half + 20);
      const pair = group(x, between(0.5, 2.5), z);
      const color = random() < 0.7 ? 0xff2010 : 0xd8ff20;
      glowSprite(color, 0.55, -0.28, 0, 0, 1, pair);
      glowSprite(color, 0.55, 0.28, 0, 0, 1, pair);
      const phase = random() * 20;
      animate(() => {
        pair.visible = (time + phase) % 5.3 > 0.18 && Math.sin(time * 0.35 + phase) > -0.5;
        pair.rotation.y = Math.atan2(camera.position.x - x, camera.position.z - z);
      });
    }

    // Bats
    const shape = new THREE.Shape();
    [[0, 0.08], [0.4, 0.25], [0.9, 0.1], [0.7, -0.02], [0.55, -0.18], [0.35, -0.05], [0.18, -0.2], [0, -0.1]]
      .forEach(([x, y], i) => i ? shape.lineTo(x, y) : shape.moveTo(x, y));
    const wing = new THREE.ShapeGeometry(shape);
    wing.rotateX(-Math.PI / 2);
    const black = basic(0x14080c, { side: THREE.DoubleSide, fog: false });
    for (let i = 0; i < 14; i++) {
      const bat = group();
      const left = mesh(wing, black, 0, 0, 0, bat), right = mesh(wing, black, 0, 0, 0, bat);
      right.scale.x = -1;
      ball(black, 0.14, 0, 0, 0, bat);
      for (const side of [-0.05, 0.05]) glowSprite(0xff2010, 0.14, side, 0.05, 0.14, 1, bat);
      const r = between(half + 3, half + 12), h = between(3, 11), phase = random() * 7, speed = between(0.35, 0.8);
      animate(() => {
        const a = time * speed + phase;
        bat.position.set(Math.cos(a) * r, h + Math.sin(a * 3) * 0.9, Math.sin(a) * r);
        bat.rotation.y = -a;
        left.rotation.z = Math.sin(time * 12 + phase) * 0.8;
        right.rotation.z = -left.rotation.z;
      });
    }

    // Creeping mist
    for (let i = 0; i < 40; i++) {
      const [x, z] = spot(half + 3, half + 24);
      const mist = glowSprite(0x6a4a5a, between(5, 9), x, 0.4, z, 0.22);
      const phase = random() * 9;
      animate(() => { mist.position.x = x + Math.sin(time * 0.18 + phase) * 3; });
    }

    // Blood moon
    glowSprite(0xff3020, 80, -45, 48, -110, 0.55);
    const moon = BlockLooks.paint((g, s) => {
      g.fillStyle = '#ffd9c4';
      g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 1, 0, 7); g.fill();
      g.globalCompositeOperation = 'source-atop';
      BlockLooks.speckle(g, s, ['rgba(160,80,70,0.35)'], 60, 14);
    }, 256);
    const disc = new THREE.Sprite(new THREE.SpriteMaterial({ map: moon, fog: false }));
    disc.position.set(-45, 48, -108);
    disc.scale.set(24, 24, 1);
    root.add(disc);

    // Lightning, with thunder
    let wait = 6, bolt = null;
    animate(dt => {
      wait -= dt;
      if (wait <= 0) {
        wait = between(7, 18);
        flash = 1;
        Sound.thunder();
        const [x, z] = spot(half + 14, half + 30);
        const points = [];
        for (let y = 30, px = x; y >= 0; y -= 2.5) {
          points.push(new THREE.Vector3(px, y, z));
          px += between(-1.8, 1.8);
        }
        bolt = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),
          new THREE.LineBasicMaterial({ color: 0xffe0ff, fog: false }));
        root.add(bolt);
      }
      if (bolt && flash < 0.45) {
        root.remove(bolt);
        bolt.geometry.dispose();
        bolt.material.dispose();
        bolt = null;
      }
    });
  }

  function hauntedHouse(half) {
    // The mansion on the hill, windows flickering
    const wall = lambert(0x2b2030, { flatShading: true }), roof = lambert(0x17101c, { flatShading: true });
    const x = -(half + 10.5), z = -10;
    const house = group(x, 0, z);
    house.rotation.y = Math.atan2(-x, -z);
    const pyramid = new THREE.ConeGeometry(1, 1, 4);
    pyramid.rotateY(Math.PI / 4);
    const lit = [basic(0xffc23a), basic(0xff5a2a)];
    const pane = new THREE.PlaneGeometry(0.45, 0.7);
    const part = (w, h, d, px, roofHeight) => {
      mesh(new THREE.BoxGeometry(w, h, d), wall, px, h / 2, 0, house);
      mesh(pyramid, roof, px, h + roofHeight / 2, 0, house).scale.set(w * 0.8, roofHeight, d * 0.8);
      for (let wy = 0.9; wy < h - 0.3; wy += 1.25) {
        for (let wx = -w / 2 + 0.6; wx < w / 2 - 0.2; wx += 0.95) {
          if (random() < 0.25) continue;
          const glow = mesh(pane, pick(lit), px + wx, wy, d / 2 + 0.02, house);
          const phase = random() * 30;
          animate(() => { glow.visible = Math.sin(time * 0.7 + phase) + Math.sin(time * 9 + phase) > -1.4; });
        }
      }
    };
    part(4.2, 3.4, 3, 0, 2);
    part(1.7, 5.2, 1.8, -2.7, 2.6);
    part(1.5, 4.3, 1.6, 2.6, 2.2);
    mesh(new THREE.PlaneGeometry(0.8, 1.2), basic(0x120408), 0, 0.6, 1.53, house);
    glowSprite(0xff7a30, 6, 0, 1, 2, 0.35, house);
    tall.push(house);

    // Rusty iron fence with gaps
    const bar = new THREE.CylinderGeometry(0.035, 0.035, 1.1, 5), tip = new THREE.ConeGeometry(0.09, 0.22, 5);
    const rail = new THREE.BoxGeometry(0.5, 0.06, 0.05);
    const iron = lambert(0x6a5a66, { emissive: 0x140c12 });
    const r = half + 7.5;
    for (let i = 0; i < 150; i++) {
      const a = i / 150 * Math.PI * 2;
      if (Math.sin(a * 5) > 0.72) continue;
      const post = group(Math.cos(a) * r, 0, Math.sin(a) * r);
      post.rotation.y = -a + Math.PI / 2;
      mesh(bar, iron, 0, 0.55, 0, post);
      mesh(tip, iron, 0, 1.18, 0, post);
      mesh(rail, iron, 0.22, 0.85, 0, post);
    }

    // Candles around the summoning circle
    const wax = new THREE.CylinderGeometry(0.08, 0.09, 0.4, 8), tallow = lambert(0xe8ddc0, { emissive: 0x332a1a });
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2, cr = half * 1.42 + 0.75;
      const candle = group(Math.cos(a) * cr, 0, Math.sin(a) * cr);
      candle.scale.y = between(0.7, 1.3);
      mesh(wax, tallow, 0, 0.2, 0, candle);
      const flame = glowSprite(0xffb03a, 0.6, 0, 0.55, 0, 1, candle);
      const phase = random() * 9;
      animate(() => { flame.scale.setScalar(0.5 + 0.16 * Math.sin(time * 13 + phase) * Math.sin(time * 5)); });
    }

    // A bubbling cauldron
    const pot = group(half + 5.8, 0, 1.2);
    const black = lambert(0x1b161c, { emissive: 0x0a070a });
    mesh(new THREE.SphereGeometry(1.1, 18, 12, 0, Math.PI * 2, 0.7, Math.PI - 0.7), black, 0, 0.95, 0, pot);
    mesh(new THREE.TorusGeometry(0.72, 0.12, 8, 24), black, 0, 1.78, 0, pot).rotation.x = Math.PI / 2;
    const brew = mesh(new THREE.CircleGeometry(0.7, 20), basic(0x5dff3a), 0, 1.74, 0, pot);
    brew.rotation.x = -Math.PI / 2;
    glowSprite(0x4dff30, 4, 0, 2, 0, 0.45, pot);
    const goo = basic(0x9dff6a, { transparent: true, opacity: 0.8 });
    for (let i = 0; i < 10; i++) {
      const bubble = ball(goo, 0.12, 0, 1.8, 0, pot);
      const bx = between(-0.4, 0.4), bz = between(-0.4, 0.4), start = random(), pace = between(0.4, 0.9);
      animate(() => {
        const t = (start + time * pace) % 1;
        bubble.position.set(bx + Math.sin(time * 3 + i) * 0.1, 1.76 + t * 1.5, bz);
        bubble.scale.setScalar(0.16 * (1 - t));
      });
    }
    tall.push(pot);

    // Drifting ghosts
    const profile = [[0.05, 1.15], [0.28, 1.05], [0.4, 0.8], [0.42, 0.45], [0.5, 0.15], [0.62, -0.1]]
      .map(([px, py]) => new THREE.Vector2(px, py));
    const sheet = new THREE.LatheGeometry(profile, 24);
    const p = sheet.attributes.position;
    for (let i = 0; i < p.count; i++) { // a ragged, wavy hem
      if (p.getY(i) < 0.2) p.setY(i, p.getY(i) + 0.18 * Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * 7));
    }
    const hole = basic(0x08040a);
    for (let i = 0; i < 6; i++) {
      const spirit = group();
      mesh(sheet, basic(0x9690bc, { transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide }), 0, 0, 0, spirit);
      for (const side of [-0.14, 0.14]) ball(hole, 0.08, side, 0.82, 0.36, spirit).scale.y = 0.12;
      ball(hole, 0.09, 0, 0.55, 0.4, spirit).scale.y = 0.13;
      glowSprite(0x9a8adf, 1.8, 0, 0.5, 0, 0.14, spirit);
      const gr = half + between(4.5, 10), h = between(0.8, 4), start = i * 1.1, pace = between(0.08, 0.2);
      animate(() => {
        const a = start + time * pace;
        spirit.position.set(Math.cos(a) * gr, h + Math.sin(time * 1.3 + i) * 0.5, Math.sin(a) * gr);
        spirit.rotation.y = -a;
        spirit.rotation.z = Math.sin(time * 0.9 + i) * 0.15;
      });
      tall.push(spirit);
    }
  }

  const BUILDERS = { cartoon, neon, forest, nightmare };

  function dispose() {
    root.traverse(o => {
      if (o.isInstancedMesh) o.dispose();
      if (o.geometry && !o.isSprite && o.geometry !== sphere && o.geometry !== rock) o.geometry.dispose();
      if (o.material) {
        for (const m of [].concat(o.material)) {
          if (m.map && m.map !== glowMap) m.map.dispose();
          m.dispose();
        }
      }
    });
    scene.remove(root);
  }

  return {
    build(key, pitSize) {
      dispose();
      root = new THREE.Group();
      scene.add(root);
      animations = [];
      tall = [];
      flash = 0;
      seed = 12345;
      BUILDERS[key](pitSize / 2);
    },

    // viewAngle: where the camera is; pitSize: width of the pit.
    // Returns how bright the lightning is (0 = none).
    update(dt, viewAngle, pitSize) {
      time += dt;
      animations.forEach(fn => fn(dt));
      const vx = Math.sin(viewAngle), vz = Math.cos(viewAngle);
      for (const object of tall) {
        const { x, z } = object.position;
        const distance = Math.hypot(x, z);
        const facing = distance > 0 ? (x * vx + z * vz) / distance : 0;
        const inFront = facing > 0.72 && distance < (object.userData.reach || pitSize / 2 + 16);
        const behind = facing < -0.8 && distance < pitSize / 2 + 12; // keeps the view calm
        object.visible = !inFront && !behind;
      }
      flash = Math.max(0, flash - dt * 2.2);
      return flash * (0.5 + 0.5 * Math.abs(Math.sin(flash * 25)));
    },
  };
})();
