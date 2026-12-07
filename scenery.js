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
  }

  // ---------- Neon: a glowing arcade world ----------

  function neon(half) {
    sky(0x05030f, 0x3a0f5e, 0x07061a);
    stars(0xbfd8ff, 700, 0.05);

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
    [[half + 2, 0x00e5ff], [half + 3.2, 0xff2079], [half + 4.4, 0x7a2cff]].forEach(([r, color], i) => {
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

  // ---------- Forest: a sunny clearing ----------

  function forest(half) {
    sky(0x5d9fd6, 0xcfe6c0, 0x41622f);

    const grass = BlockLooks.paint((g, s) => {
      g.fillStyle = '#5d8a3a'; g.fillRect(0, 0, s, s);
      BlockLooks.speckle(g, s, ['#6f9e46', '#4c742f', '#7fae52', '#8a7a45'], 900, 4);
    }, 256);
    grass.wrapS = grass.wrapT = THREE.RepeatWrapping;
    grass.repeat.set(18, 18);
    flatGround(120, grass);

    // A ring of stones around the pit
    const stone = [0x8d948a, 0x757c72, 0xa4a89c].map(c => lambert(c, { flatShading: true }));
    for (let i = 0; i < 44; i++) {
      const a = i / 44 * Math.PI * 2, r = half * 1.42 + 0.5;
      const s = mesh(rock, pick(stone), Math.cos(a) * r, 0.05, Math.sin(a) * r);
      s.scale.set(between(0.25, 0.45), between(0.15, 0.3), between(0.25, 0.45));
      s.rotation.y = random() * 7;
    }

    // Pine trees and oaks, thicker further away
    const trunk = new THREE.CylinderGeometry(0.22, 0.36, 1.6, 7);
    const cone = new THREE.ConeGeometry(1, 1.5, 9);
    const blob = new THREE.IcosahedronGeometry(1, 1);
    const bark = lambert(0x6b4a2f);
    const needles = [0x2f6b3a, 0x3b7d3f, 0x285a35].map(c => lambert(c, { flatShading: true }));
    const leaves = [0x5f9e3c, 0x86ad3f, 0xc2872f].map(c => lambert(c, { flatShading: true }));
    for (let i = 0; i < 130; i++) {
      const [x, z] = i < 45 ? spot(half + 8.5, half + 15) : spot(half + 15, half + 55);
      const tree = group(x, 0, z);
      mesh(trunk, bark, 0, 0.8, 0, tree);
      if (random() < 0.65) {
        const color = pick(needles);
        [1.5, 1.15, 0.8].forEach((w, k) => mesh(cone, color, 0, 1.8 + k * 0.85, 0, tree).scale.set(w, 1, w));
      } else {
        const color = pick(leaves);
        mesh(blob, color, 0, 2.5, 0, tree).scale.setScalar(1.35);
        mesh(blob, color, 0.9, 2.0, 0.3, tree).scale.setScalar(0.85);
        mesh(blob, color, -0.8, 2.2, -0.4, tree).scale.setScalar(0.9);
      }
      tree.scale.setScalar(between(0.75, 1.3));
      const phase = random() * 7;
      animate(() => { tree.rotation.z = Math.sin(time * 0.9 + phase) * 0.018; });
      tall.push(tree);
    }

    // Tufts of grass (one shape drawn many times, which is fast)
    const tuft = new THREE.InstancedMesh(new THREE.ConeGeometry(0.07, 0.5, 4), lambert(0x7fb84a), 900);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 900; i++) {
      const [x, z] = spot(half * 1.45 + 0.9, half + 20);
      dummy.position.set(x, 0.15, z);
      dummy.rotation.set(between(-0.3, 0.3), 0, between(-0.3, 0.3));
      dummy.scale.setScalar(between(0.5, 1.3));
      dummy.updateMatrix();
      tuft.setMatrixAt(i, dummy.matrix);
    }
    root.add(tuft);

    // Red toadstools
    const cap = new THREE.SphereGeometry(0.32, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    const stem = new THREE.CylinderGeometry(0.09, 0.12, 0.35, 8);
    const red = lambert(0xd0342c), cream = lambert(0xfff6e0);
    for (let i = 0; i < 26; i++) {
      const [x, z] = spot(half * 1.45 + 1.2, half + 9);
      const toad = group(x, 0, z);
      mesh(stem, cream, 0, 0.17, 0, toad);
      mesh(cap, red, 0, 0.3, 0, toad);
      for (let d = 0; d < 4; d++) {
        const a = d * 1.7;
        ball(cream, 0.05, Math.cos(a) * 0.19, 0.55, Math.sin(a) * 0.19, toad);
      }
      toad.scale.setScalar(between(0.6, 1.4));
    }

    // Pond with lily pads and a fallen log
    const px = half + 4.5, pz = -1;
    const water = mesh(new THREE.CircleGeometry(2.6, 32), lambert(0x2f6f7e), px, -0.02, pz);
    water.rotation.x = -Math.PI / 2;
    for (let i = 0; i < 6; i++) {
      const pad = mesh(new THREE.CircleGeometry(0.35, 12, 0.5, 5.6), lambert(0x4f9a3a),
        px + between(-1.6, 1.6), 0.0, pz + between(-1.6, 1.6));
      pad.rotation.x = -Math.PI / 2;
    }
    const ripple = mesh(new THREE.RingGeometry(0.9, 1, 32),
      basic(0xcfefff, { transparent: true, side: THREE.DoubleSide }), px, 0.01, pz);
    ripple.rotation.x = -Math.PI / 2;
    animate(() => {
      const t = (time * 0.4) % 1;
      ripple.scale.setScalar(0.2 + t * 2);
      ripple.material.opacity = 0.6 * (1 - t);
    });
    const log = mesh(new THREE.CylinderGeometry(0.45, 0.45, 3.4, 10), bark, -(half + 4.2), 0.4, 2);
    log.rotation.set(Math.PI / 2, 0, 0.5);

    // Fireflies
    for (let i = 0; i < 45; i++) {
      const [x, z] = spot(half + 1.5, half + 11);
      const fly = glowSprite(0xf4ff7a, 0.45, x, between(0.6, 6), z);
      const base = fly.position.clone(), phase = random() * 50;
      animate(() => {
        fly.position.x = base.x + Math.sin(time * 0.7 + phase) * 0.9;
        fly.position.y = base.y + Math.sin(time * 1.1 + phase * 2) * 0.6;
        fly.position.z = base.z + Math.cos(time * 0.5 + phase) * 0.9;
        fly.material.opacity = 0.35 + 0.65 * Math.abs(Math.sin(time * 2 + phase));
      });
    }

    // Leaves that keep falling
    const leaf = new THREE.CircleGeometry(0.17, 6);
    leaf.scale(1, 0.55, 1);
    const autumn = [0xd9a33a, 0xc4672c, 0x8fbf45].map(c => basic(c, { side: THREE.DoubleSide }));
    for (let i = 0; i < 60; i++) {
      const [x, z] = spot(half + 1.5, half + 14);
      const falling = mesh(leaf, pick(autumn), x, 0, z);
      const start = random() * 11, speed = between(0.5, 1.2), phase = random() * 7;
      animate(() => {
        falling.position.y = 11 - ((start + time * speed) % 11);
        falling.position.x = x + Math.sin(time + phase) * 1.2;
        falling.rotation.set(time * 1.5 + phase, time + phase, 0);
      });
    }

    glowSprite(0xfff0b0, 60, 60, 60, -100, 0.9);
  }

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

  const BUILDERS = { cartoon, neon, forest, nightmare };

  function dispose() {
    root.traverse(o => {
      if (o.geometry && !o.isSprite && o.geometry !== sphere && o.geometry !== rock) o.geometry.dispose();
      if (o.material) {
        if (o.material.map && o.material.map !== glowMap) o.material.map.dispose();
        o.material.dispose();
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
        const inFront = distance > 0 && (x * vx + z * vz) / distance > 0.72;
        object.visible = !(inFront && distance < pitSize / 2 + 16);
      }
      flash = Math.max(0, flash - dt * 2.2);
      return flash * (0.5 + 0.5 * Math.abs(Math.sin(flash * 25)));
    },
  };
})();
