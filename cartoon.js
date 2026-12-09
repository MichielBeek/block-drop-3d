// Cartoon world: floating island with a windmill.
//
// The Cartoon world: a cosy floating island above a sea of clouds.
// A windmill on a hill with sheep, a cottage with a garden, sand paths,
// a pond that feeds a stream with a little bridge and a waterfall off the edge.
// scenery.js calls buildCartoon(half, base); worldkit.js has the shared tools.

function buildCartoon(half, base) {
  const { root, random, between, pick, animate, tall, mesh, group, spot } = base;
  const k = World.kit(base);
  const { smooth, fbm, distanceToLine, contact, lumpy, scatter } = k;
  const R = half + 17;                       // island radius
  const polar = (angle, r) => [Math.cos(angle) * r, Math.sin(angle) * r];

  // ---------- Materials: soft light, sky reflections and fine surface detail ----------

  // The sky, rendered into a picture that shiny and rough things reflect.
  k.environment({ top: 0x3d8ef0, horizon: 0xe2f4ff, bottom: 0x7ec85a, sun: [0.55, 0.45, -0.7], sunColor: 0xfff0c8, strength: 2.2 });

  // Lumpy shapes are made of flat triangles; this blends their corners so they look round.
  function rounded(geometry) {
    const p = geometry.attributes.position, sum = new Map(), n = new THREE.Vector3();
    geometry.computeVertexNormals();
    const nrm = geometry.attributes.normal;
    const key = i => `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
    for (let i = 0; i < p.count; i++) {
      const k2 = key(i);
      if (!sum.has(k2)) sum.set(k2, new THREE.Vector3());
      sum.get(k2).add(n.fromBufferAttribute(nrm, i));
    }
    for (let i = 0; i < p.count; i++) {
      const v = sum.get(key(i)).clone().normalize();
      nrm.setXYZ(i, v.x, v.y, v.z);
    }
    return geometry;
  }
  const softLumpy = (...args) => rounded(lumpy(...args));

  // Each kind of surface gets its own fine detail, made from 3D noise on the graphics card:
  // [stretch x, y, z (bigger = finer), bump height, color variation, roughness, clumpy (0-1)]
  const DETAIL = {
    plain: [4, 4, 4, 0.25, 0.05, 0.55],     // painted wood, plaster
    leaf:  [16, 16, 16, 1.8, 0.3, 0.6, 1],      // clumps of little leaves
    bark:  [16, 2.2, 16, 1.3, 0.22, 0.9],   // ridges running up the trunk
    stone: [5, 5, 5, 1.0, 0.16, 0.85],
    wood:  [16, 16, 1.6, 0.7, 0.16, 0.7],   // grain along the planks
    grass: [12, 12, 12, 0.9, 0.2, 0.9],
    wool:  [22, 22, 22, 1.4, 0.1, 0.95, 0.8],
    cloth: [40, 40, 40, 0.2, 0.04, 0.8],
    cloud: [2.5, 2.5, 2.5, 0.6, 0.05, 1.0],
    earth: [3, 9, 3, 1.0, 0.18, 0.95],      // layers of soil and rock
  };
  function toon(color, { rim = 0xffffff, rimStrength = 0.3, detail = 'plain', hard, ...extra } = {}) {
    const [sx, sy, sz, bump, tint, roughness, clumpy = 0] = DETAIL[detail];
    const m = k.pbr(color, { roughness, env: 0.38, ...extra });
    m.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, {
        softScale: { value: new THREE.Vector3(sx, sy, sz) }, softBump: { value: bump }, softTint: { value: tint }, softClump: { value: clumpy },
        rimColor: { value: new THREE.Color(rim) }, rimStrength: { value: rimStrength },
      });
      shader.vertexShader = 'varying vec3 vSoftWorld;\n' + shader.vertexShader.replace('#include <project_vertex>', `
        #include <project_vertex>
        vec4 softWorld = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          softWorld = instanceMatrix * softWorld;
        #endif
        vSoftWorld = (modelMatrix * softWorld).xyz;`);
      shader.fragmentShader = `uniform vec3 softScale; uniform float softBump; uniform float softTint; uniform float softClump;
        uniform vec3 rimColor; uniform float rimStrength;
        varying vec3 vSoftWorld;
        float sHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float sNoise(vec3 x) {
          vec3 i = floor(x), f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(sHash(i), sHash(i + vec3(1, 0, 0)), f.x), mix(sHash(i + vec3(0, 1, 0)), sHash(i + vec3(1, 1, 0)), f.x), f.y),
                     mix(mix(sHash(i + vec3(0, 0, 1)), sHash(i + vec3(1, 0, 1)), f.x), mix(sHash(i + vec3(0, 1, 1)), sHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
        }
        // distance to the nearest of many scattered points: gives round little bumps
        float sCells(vec3 p) {
          vec3 i = floor(p), f = fract(p);
          float best = 1.0;
          for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
            vec3 o = vec3(float(x), float(y), float(z));
            vec3 c = o + vec3(sHash(i + o), sHash(i + o + 17.3), sHash(i + o + 41.7));
            best = min(best, length(c - f));
          }
          return best;
        }
        float sDetail(vec3 p) { return sNoise(p) * 0.5 + sNoise(p * 2.3 + 7.1) * 0.3 + sNoise(p * 5.3 + 3.7) * 0.2; }
        ` + shader.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
          float softH = sDetail(vSoftWorld * softScale);
          // clumpy: round little bulges (leaves, wool) instead of a rough, sandy surface
          if (softClump > 0.0) {
            float dome = 1.0 - smoothstep(0.0, 0.85, sCells(vSoftWorld * softScale * 0.5));
            softH = mix(softH, sqrt(max(dome, 0.0)) * 0.8 + softH * 0.2, softClump);
          }
          float softNear = smoothstep(80.0, 12.0, length(vViewPosition)); // fade the fine detail far away
          diffuseColor.rgb *= 1.0 + (softH - 0.5) * softTint * 2.0;
          diffuseColor.rgb *= 1.0 + (sNoise(vSoftWorld * 0.35) - 0.5) * softTint; // big, soft patches`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          {
            float hb = (softH - 0.5) * softBump * 0.03 * softNear;
            vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
            vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
            float det = dot(sx, r1);
            vec3 grad = sign(det) * (dFdx(hb) * r1 + dFdy(hb) * r2);
            normal = normalize(abs(det) * normal - grad);
          }`)
        .replace('#include <output_fragment>', `
          float rimEdge = 1.0 - max(dot(normalize(normal), normalize(vViewPosition)), 0.0);
          outgoingLight += rimColor * smoothstep(0.55, 0.9, rimEdge) * rimStrength * 0.6;
          #include <output_fragment>`);
    };
    m.customProgramCacheKey = () => 'cartoon-soft';
    return m;
  }

  k.sky({
    top: 0x1f78e8, horizon: 0xbfe8ff, bottom: 0xeaf8ff, sun: [0.55, 0.45, -0.7], sunColor: 0xfff0c0, sunSize: 0.7, haze: 0.6, band: 0.32,
    clouds: 0.42, cloudColor: 0xffffff, cloudShade: 0xa9c8ee, cloudScale: 1.25,
  });

  // ---------- The shape of the land ----------

  const pond = polar(2.2, half + 6), pondR = 2.3;
  const hill = polar(-2.25, half + 11);
  const cottageAt = polar(-0.95, half + 9.5);
  const streamLine = [polar(2.2, half + 6), polar(2.12, half + 11), polar(2.04, R + 3)];
  const ringPath = Array.from({ length: 41 }, (_, i) => polar(i / 40 * Math.PI * 2, half + 2.9));
  const arc = Array.from({ length: 13 }, (_, i) => polar(1.25 + i / 12 * 1.65, half + 11));
  const paths = [
    ringPath,
    [polar(-0.95, half + 2.9), polar(-0.85, half + 6), polar(-0.95, half + 8.3)],
    [polar(-2.25, half + 2.9), polar(-2.1, half + 5.5), polar(-2.25, half + 8.5)],
    [polar(1.25, half + 2.9), polar(1.35, half + 7), ...arc],
  ];
  const pathDistance = (x, z) => Math.min(...paths.map(p => distanceToLine(x, z, p)));

  function height(x, z) {
    const r = Math.hypot(x, z);
    let h = smooth(half + 2.4, half + 8, r) * (0.25 + 0.9 * (fbm(x * 0.12 + 3, z * 0.12 - 2) + 1) / 2);
    const dh = Math.hypot(x - hill[0], z - hill[1]);
    h += 3.4 * Math.exp(-(dh * dh) / (2 * 3.3 * 3.3));
    h *= 1 - 0.45 * smooth(1.3, 0.3, pathDistance(x, z));   // paths are a bit flatter
    const dp = Math.hypot(x - pond[0], z - pond[1]);
    h = h * smooth(pondR - 0.4, pondR + 1.6, dp) - 0.75 * smooth(pondR + 0.3, pondR - 1, dp);
    const ds = distanceToLine(x, z, streamLine);
    if (r > half + 6) h = h * smooth(0.6, 1.7, ds) - 0.55 * smooth(0.8, 0.3, ds);
    h += (-0.7 - h) * smooth(R - 2.5, R, r);                 // a rounded edge
    return h - 0.06;
  }

  const grassDark = new THREE.Color(0x46bf3a), grassLight = new THREE.Color(0x8fe655);
  const sand = new THREE.Color(0xf5d68e), sandEdge = new THREE.Color(0xe0b765), bank = new THREE.Color(0xf7e3a6);
  const edgeGreen = new THREE.Color(0x3aa83a);
  k.ground({
    radius: R, rings: 90, sectors: 220, height,
    material: toon(0xffffff, { vertexColors: true, detail: 'grass', rimStrength: 0.08 }),
    paint(x, z, h, slope) {
      const n = (fbm(x * 0.35, z * 0.35, 2) + 1) / 2;
      const c = grassDark.clone().lerp(grassLight, Math.min(1, n * 0.9 + h * 0.08 + 0.1));
      c.lerp(edgeGreen, Math.min(1, slope * 0.35));
      const dp = Math.hypot(x - pond[0], z - pond[1]);
      const ds = Math.hypot(x, z) > half + 6 ? distanceToLine(x, z, streamLine) : 9;
      c.lerp(bank, smooth(pondR + 0.8, pondR + 0.2, dp));
      c.lerp(bank, smooth(1.2, 0.8, ds));
      const dPath = pathDistance(x, z);
      c.lerp(sandEdge, smooth(0.75, 0.55, dPath));
      c.lerp(sand, smooth(0.6, 0.35, dPath));
      c.lerp(edgeGreen, smooth(R - 2, R, Math.hypot(x, z)));
      return c;
    },
  });

  // where things may stand: not on paths, water or buildings
  const keepOut = [[cottageAt, 3.6], [hill, 2.2]];
  function free(x, z, gap = 0.4) {
    const r = Math.hypot(x, z);
    if (r < half + 2.4 + gap || r > R - 1.6) return false;
    if (pathDistance(x, z) < 0.8 + gap) return false;
    if (Math.hypot(x - pond[0], z - pond[1]) < pondR + 0.8 + gap) return false;
    if (r > half + 5 && distanceToLine(x, z, streamLine) < 1.2 + gap) return false;
    return keepOut.every(([[cx, cz], d]) => Math.hypot(x - cx, z - cz) > d + gap);
  }
  function freeSpot(from, to, gap) {
    for (let i = 0; i < 60; i++) {
      const [x, z] = spot(from, to);
      if (free(x, z, gap)) return [x, z];
    }
    return null;
  }
  const standOn = (object, x, z) => object.position.set(x, height(x, z) - 0.04, z);

  // ---------- The rocky underside ----------

  const profile = [];
  for (let i = 0; i <= 16; i++) {
    const f = i / 16;
    profile.push(new THREE.Vector2(Math.max(0.01, R * Math.pow(1 - f, 0.8)), -0.76 - f * R * 1.1));
  }
  const under = new THREE.LatheGeometry(profile, 90);
  const pos = under.attributes.position, colors = [];
  const layers = [0x3aa83a, 0xd99a5b, 0xbb7a45, 0x9a5f38, 0x7a482b].map(c => new THREE.Color(c));
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i), a = Math.atan2(pos.getZ(i), pos.getX(i));
    const depth = -(y + 0.76) / (R * 1.1);
    const bump = 1 + 0.08 * Math.sin(a * 7 + y * 0.7) + 0.05 * Math.sin(a * 17 - y);
    if (depth > 0.03) { pos.setX(i, pos.getX(i) * bump); pos.setZ(i, pos.getZ(i) * bump); }
    const c = depth < 0.025 ? layers[0] : layers[Math.min(4, 1 + Math.floor((depth + 0.03 * Math.sin(a * 5)) * 4.5))];
    colors.push(c.r, c.g, c.b);
  }
  under.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  under.computeVertexNormals();
  mesh(under, toon(0xffffff, { vertexColors: true, rimStrength: 0.2, detail: 'earth' }));
  const stone = toon(0xa87650, { detail: 'stone' });
  for (let i = 0; i < 14; i++) {
    const a = random() * Math.PI * 2, d = between(0.15, 0.6);
    const r = R * Math.pow(1 - d, 0.8);
    const rock = mesh(lumpy(between(0.9, 1.9), 0.3, 1), stone, Math.cos(a) * r, -0.76 - d * R * 1.1, Math.sin(a) * r);
    rock.rotation.set(random() * 3, random() * 3, 0);
  }

  // ---------- The stone plaza under the pit ----------

  const p = half + 1.2, corner = 1.2;
  const plate = new THREE.Shape();
  plate.moveTo(-p + corner, -p);
  plate.lineTo(p - corner, -p); plate.quadraticCurveTo(p, -p, p, -p + corner);
  plate.lineTo(p, p - corner); plate.quadraticCurveTo(p, p, p - corner, p);
  plate.lineTo(-p + corner, p); plate.quadraticCurveTo(-p, p, -p, p - corner);
  plate.lineTo(-p, -p + corner); plate.quadraticCurveTo(-p, -p, -p + corner, -p);
  const slab = new THREE.ExtrudeGeometry(plate, { depth: 0.25, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.14, bevelSegments: 4, curveSegments: 12 });
  slab.rotateX(-Math.PI / 2);
  const plaza = mesh(slab, toon(0xf1dcae, { rimStrength: 0.15, detail: 'stone' }), 0, -0.05 - 0.37, 0);
  plaza.receiveShadow = true;
  // round stepping stones along the ring path
  const pebble = softLumpy(0.3, 0.15, 2, 0.35);
  scatter(pebble, toon(0xfff6e4, { rimStrength: 0.15, detail: 'stone' }), 40, (d, i) => {
    const [x, z] = polar(i / 40 * Math.PI * 2, half + 2.9);
    d.position.set(x, height(x, z) + 0.02, z);
    d.rotation.y = random() * 6;
    d.scale.set(between(0.9, 1.2), 1, between(0.8, 1.1));
  });

  // ---------- The pond, the stream, a bridge and a waterfall ----------

  const pondWater = mesh(new THREE.CircleGeometry(pondR + 0.5, 48), k.water({ deep: 0x1f9be8, shallow: 0x6fd6ff, scale: 0.9 }), pond[0], -0.3, pond[1]);
  pondWater.rotation.x = -Math.PI / 2;

  const streamWater = k.water({ deep: 0x26a4ee, shallow: 0x7fdcff, scale: 1.4, speed: 2 });
  const streamWaterLine = [streamLine[0], streamLine[1], polar(2.04, R + 0.1)];
  for (let i = 0; i < 2; i++) {
    const [ax, az] = streamWaterLine[i], [bx, bz] = streamWaterLine[i + 1];
    const length = Math.hypot(bx - ax, bz - az);
    const strip = mesh(new THREE.PlaneGeometry(1.9, length + (i ? 0.2 : 1.6)), streamWater, (ax + bx) / 2, -0.32, (az + bz) / 2);
    strip.rotation.set(-Math.PI / 2, 0, Math.atan2(bx - ax, bz - az));
  }

  // lily pads with a pink flower here and there
  const pad = new THREE.CircleGeometry(0.32, 14, 0.4, Math.PI * 2 - 0.5);
  pad.rotateX(-Math.PI / 2);
  scatter(pad, toon(0x4fc24a, { detail: 'leaf', roughness: 0.35 }), 7, d => {
    const a = random() * 6, r = between(0.4, pondR - 0.4);
    d.position.set(pond[0] + Math.cos(a) * r, -0.27, pond[1] + Math.sin(a) * r);
    d.rotation.y = random() * 6;
    d.scale.setScalar(between(0.8, 1.3));
  });
  const lotus = softLumpy(0.14, 0.2, 2);
  for (let i = 0; i < 3; i++) {
    const a = random() * 6, r = between(0.5, pondR - 0.6);
    mesh(lotus, toon(0xff9fcf), pond[0] + Math.cos(a) * r, -0.2, pond[1] + Math.sin(a) * r);
  }

  // a duck that swims around
  const duck = group();
  const yellow = toon(0xffde3b, { rimStrength: 0.4 });
  const duckBody = mesh(new THREE.SphereGeometry(1, 20, 14), yellow, 0, 0, 0, duck);
  duckBody.scale.set(0.42, 0.28, 0.3);
  mesh(new THREE.SphereGeometry(0.22, 16, 12), yellow, 0.3, 0.3, 0, duck);
  mesh(new THREE.ConeGeometry(0.08, 0.2, 10), toon(0xff8a1f), 0.55, 0.28, 0, duck).rotation.z = -Math.PI / 2;
  for (const side of [-0.12, 0.12]) mesh(new THREE.SphereGeometry(0.035, 8, 6), toon(0x1d1d2b), 0.44, 0.36, side, duck);
  duck.traverse(o => { o.castShadow = true; });
  animate(() => {
    const t = k.now() * 0.35;
    duck.position.set(pond[0] + Math.cos(t) * 1.3, -0.2 + Math.sin(k.now() * 4) * 0.02, pond[1] + Math.sin(t) * 1.3);
    duck.rotation.y = -t - Math.PI / 2;
  });

  // rocks around the water
  const pondRock = toon(0x9ea9c2, { rimStrength: 0.35, detail: 'stone' });
  for (let i = 0; i < 6; i++) {
    const a = between(-1.2, 1.2) + 2.2 + Math.PI, r = pondR + between(0.4, 0.8);
    const x = pond[0] + Math.cos(a) * r, z = pond[1] + Math.sin(a) * r;
    const rock = mesh(lumpy(between(0.25, 0.5), 0.3, 1, 0.7), pondRock, x, height(x, z) + 0.05, z);
    rock.castShadow = true;
  }

  // a wooden bridge where the arc path crosses the stream
  const bridgeAngle = 2.12, bridgeR = half + 11;
  const bridge = group(...(() => { const [x, z] = polar(bridgeAngle, bridgeR); return [x, -0.1, z]; })());
  bridge.rotation.y = -bridgeAngle;
  const wood = toon(0xc98a4f, { rimStrength: 0.25, detail: 'wood' }), darkWood = toon(0x8a5a32, { detail: 'wood' });
  const plank = new THREE.BoxGeometry(0.5, 0.12, 1.5);
  for (let i = -4; i <= 4; i++) {
    const deck = mesh(plank, i % 2 ? wood : toon(0xd69a5d, { detail: 'wood' }), 0, 0.42 * Math.cos(i / 4 * 1.2), i * 0.42, bridge);
    deck.rotation.x = -Math.sin(i / 4 * 1.2) * 0.45;
    deck.castShadow = true;
  }
  for (const side of [-0.7, 0.7]) {
    for (let i = -4; i <= 4; i += 2) mesh(new THREE.BoxGeometry(0.1, 0.55, 0.1), darkWood, side, 0.42 * Math.cos(i / 4 * 1.2) + 0.3, i * 0.42, bridge);
    mesh(new THREE.BoxGeometry(0.08, 0.08, 3.4), darkWood, side, 0.85, 0, bridge).castShadow = true;
  }

  // the waterfall over the edge
  const fallMap = (() => {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 256;
    const g = c.getContext('2d');
    const fill = g.createLinearGradient(0, 0, 64, 0);
    fill.addColorStop(0, 'rgba(120,215,255,0.0)');
    fill.addColorStop(0.2, 'rgba(110,210,255,0.95)');
    fill.addColorStop(0.8, 'rgba(110,210,255,0.95)');
    fill.addColorStop(1, 'rgba(120,215,255,0.0)');
    g.fillStyle = fill;
    g.fillRect(0, 0, 64, 256);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(255,255,255,${between(0.3, 0.8)})`;
      g.fillRect(between(10, 50), random() * 256, between(2, 5), between(20, 70));
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapT = THREE.RepeatWrapping;
    return t;
  })();
  fallMap.repeat.set(1, 2.5);
  const [ex, ez] = polar(2.04, R - 0.95);
  const fallGeometry = new THREE.CylinderGeometry(1.1, 1.6, 14, 12, 1, true, -0.7, 1.4);
  fallGeometry.translate(0, -7, 0);
  const waterfall = mesh(fallGeometry, new THREE.MeshBasicMaterial({ map: fallMap, transparent: true, depthWrite: false, side: THREE.DoubleSide }), ex, -0.3, ez);
  waterfall.rotation.y = Math.PI / 2 - 2.04;
  animate(dt => { fallMap.offset.y += dt * 1.6; });
  for (let i = 0; i < 7; i++) {
    const mist = k.dot(0xffffff, between(3, 5.5), ex + between(-1, 1), -14 + between(-1, 1.5), ez + between(-1, 1), 0.5, root, false);
    const phase = random() * 7;
    animate(() => { mist.material.opacity = 0.35 + Math.sin(k.now() * 1.4 + phase) * 0.15; });
  }

  // ---------- Trees ----------

  const crowns = [softLumpy(1, 0.25, 4), softLumpy(1, 0.3, 4), softLumpy(1, 0.2, 4)]; // finely rounded
  // a trunk that flares out into roots at the bottom
  const trunkProfile = [];
  for (let i = 0; i <= 10; i++) {
    const y = i / 10 * 1.9;
    trunkProfile.push(new THREE.Vector2(0.15 + 0.12 * Math.pow(1 - i / 10, 3) + 0.06 * (1 - i / 10), y));
  }
  const trunk = new THREE.LatheGeometry(trunkProfile, 20);
  const roots = new THREE.ConeGeometry(0.12, 0.5, 6);
  roots.rotateZ(Math.PI / 2 + 0.35);
  roots.translate(0.28, 0.08, 0);
  const twig = new THREE.CylinderGeometry(0.05, 0.08, 0.9, 7);
  twig.translate(0, 0.45, 0);
  const bark = toon(0x9c6538, { detail: 'bark' });
  const leafSets = [
    [0x3cb24b, 0x62cf52], [0x2f9e48, 0x52c252], [0x55c447, 0x86de56],
    [0xff8fbd, 0xffb7d6], [0xffb13d, 0xffcf6a],
  ].map(([a, b]) => [toon(a, { rim: 0xfff6b0, rimStrength: 0.45, detail: 'leaf' }), toon(b, { rim: 0xffffe0, rimStrength: 0.45, detail: 'leaf' })]);
  const pineGreen = toon(0x2a9a5a, { rim: 0xd8ffcf, rimStrength: 0.4, detail: 'leaf' }), pineLight = toon(0x3ab46a, { rim: 0xd8ffcf, rimStrength: 0.4, detail: 'leaf' });
  // a pine layer: a cone with a wavy, drooping skirt
  const pineLayer = (() => {
    const g = new THREE.ConeGeometry(1, 1, 24, 3, true);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i)), low = 0.5 - p.getY(i);
      const wave = 1 + 0.12 * Math.sin(a * 8) * low;
      p.setXYZ(i, p.getX(i) * wave, p.getY(i) - 0.08 * Math.abs(Math.sin(a * 8)) * low, p.getZ(i) * wave);
    }
    g.computeVertexNormals();
    return g;
  })();
  const pineUnder = new THREE.CircleGeometry(1, 24);
  pineUnder.rotateX(Math.PI / 2);
  pineUnder.translate(0, -0.5, 0);

  function roundTree(x, z, s) {
    const tree = group();
    standOn(tree, x, z);
    const [dark, light] = leafSets[Math.floor(random() * 3.6)];
    mesh(trunk, bark, 0, 0, 0, tree).castShadow = true;
    for (let i = 0; i < 4; i++) mesh(roots, bark, 0, 0, 0, tree).rotation.y = i * Math.PI / 2 + between(-0.3, 0.3);
    for (const side of [-1, 1]) {
      const b = mesh(twig, bark, 0, 1.4, 0, tree);
      b.rotation.set(0, between(0, 3), side * 0.75);
    }
    const crown = group(0, 2.3, 0, tree);
    [[dark, 1.05, 0, 0, 0], [light, 0.78, 0.5, 0.5, 0.25], [dark, 0.72, -0.6, 0.15, -0.3], [light, 0.62, 0.05, 0.8, -0.4],
     [light, 0.55, -0.3, -0.25, 0.6], [dark, 0.6, 0.7, -0.2, -0.45], [light, 0.45, -0.1, 1.05, 0.2]]
      .forEach(([m, r, px, py, pz]) => {
        const ball = mesh(pick(crowns), m, px, py, pz, crown);
        ball.scale.setScalar(r);
        ball.rotation.y = random() * 6;
        ball.castShadow = true;
      });
    tree.scale.setScalar(s);
    tree.rotation.y = random() * 6;
    const phase = random() * 7;
    animate(() => {
      crown.rotation.z = Math.sin(k.now() * 1.2 + phase) * 0.04;
      crown.rotation.x = Math.sin(k.now() * 0.9 + phase) * 0.03;
    });
    contact(x, height(x, z), z, 3.4 * s, 0.45);
    tall.push(tree);
  }

  function pineTree(x, z, s) {
    const tree = group();
    standOn(tree, x, z);
    mesh(trunk, bark, 0, 0, 0, tree).castShadow = true;
    [[1.35, 1.3, 1.15], [1.12, 1.2, 1.75], [0.9, 1.1, 2.3], [0.66, 1.0, 2.8], [0.42, 0.9, 3.25]].forEach(([r, h, y], i) => {
      const layer = group(0, y, 0, tree);
      const cone = mesh(pineLayer, i % 2 ? pineLight : pineGreen, 0, 0, 0, layer);
      cone.castShadow = true;
      mesh(pineUnder, pineGreen, 0, 0, 0, layer);
      layer.scale.set(r, h, r);
      layer.rotation.y = i * 0.4;
    });
    tree.scale.setScalar(s);
    contact(x, height(x, z), z, 2.8 * s, 0.45);
    tall.push(tree);
  }

  for (let i = 0; i < 26; i++) {
    const at = i < 8 ? freeSpot(half + 4, half + 9, 1.4) : freeSpot(half + 8, R - 2, 1.4);
    if (!at) continue;
    if (random() < 0.3) pineTree(at[0], at[1], between(0.85, 1.25));
    else roundTree(at[0], at[1], between(0.8, 1.25));
  }

  // ---------- Bushes, flowers, mushrooms and grass ----------

  const bushGeometry = softLumpy(1, 0.28, 3);
  const bushGreens = [0x4cc046, 0x6fd450, 0x3fae44].map(c => toon(c, { rim: 0xfff6b0, rimStrength: 0.4, detail: 'leaf' }));
  const berryColors = [0xff5d8f, 0xffffff, 0xffd43b, 0xb48cff];
  const berries = [];
  for (let i = 0; i < 22; i++) {
    const at = freeSpot(half + 3, R - 1.8, 0.4);
    if (!at) continue;
    const [x, z] = at, y = height(x, z);
    const s = between(0.55, 0.95);
    const bush = mesh(bushGeometry, pick(bushGreens), x, y + 0.25 * s, z);
    bush.scale.set(s * 1.2, s * 0.85, s);
    bush.castShadow = true;
    contact(x, y, z, 2.2 * s);
    const color = pick(berryColors);
    for (let b = 0; b < 6; b++) {
      const a = random() * 6, up = between(0.2, 0.9);
      berries.push([x + Math.cos(a) * s * 1.1 * Math.cos(up), y + 0.25 * s + Math.sin(up) * s * 0.8, z + Math.sin(a) * s * Math.cos(up), color]);
    }
  }
  scatter(new THREE.SphereGeometry(0.07, 8, 6), toon(0xffffff, { rimStrength: 0 }), berries.length, (d, i) => {
    const [x, y, z, color] = berries[i];
    d.position.set(x, y, z);
    return color;
  });

  // flowers grow in patches
  const petal = new THREE.CylinderGeometry(0.15, 0.12, 0.05, 6);
  const head = new THREE.SphereGeometry(0.065, 8, 6);
  const stem = new THREE.CylinderGeometry(0.02, 0.02, 0.3, 4);
  stem.translate(0, 0.15, 0);
  const flowerSpots = [];
  const flowerColors = [0xffffff, 0xff6fa5, 0xffd93b, 0xb98cff, 0xff6b5b, 0x6fc8ff];
  for (let patch = 0; patch < 18; patch++) {
    const center = freeSpot(half + 2.6, R - 2, 0.2);
    if (!center) continue;
    const color = pick(flowerColors);
    for (let i = 0; i < 12; i++) {
      const x = center[0] + between(-1.1, 1.1), z = center[1] + between(-1.1, 1.1);
      if (free(x, z, 0)) flowerSpots.push([x, height(x, z), z, random() < 0.75 ? color : pick(flowerColors)]);
    }
  }
  scatter(stem, toon(0x3c9e3a), flowerSpots.length, (d, i) => {
    const [x, y, z] = flowerSpots[i];
    d.position.set(x, y, z);
  });
  scatter(petal, toon(0xffffff, { rimStrength: 0.2 }), flowerSpots.length, (d, i) => {
    const [x, y, z, color] = flowerSpots[i];
    d.position.set(x, y + 0.31, z);
    d.rotation.set(between(-0.3, 0.3), random() * 6, between(-0.3, 0.3));
    d.scale.setScalar(between(0.8, 1.2));
    return color;
  });
  scatter(head, toon(0xffb020), flowerSpots.length, (d, i) => {
    const [x, y, z] = flowerSpots[i];
    d.position.set(x, y + 0.34, z);
  });

  // grass tufts, three blades each
  const blade = new THREE.ConeGeometry(0.06, 0.45, 3);
  blade.translate(0, 0.22, 0);
  // a soft carpet of short grass that sways in the breeze
  const lawn = [];
  for (let i = 0; i < 22000 * QUALITY.detail; i++) {
    const [x, z] = spot(half + 2.3, R - 1.5);
    if (!free(x, z, -0.3)) continue;
    const thick = 0.45 + 0.55 * (fbm(x * 0.3, z * 0.3, 2) + 1) / 2;
    if (random() > thick) continue;
    lawn.push([x, height(x, z) - 0.02, z, between(0.5, 1.2)]);
  }
  k.grass(lawn, { base: 0x3fa83a, tip: 0xa8ec6a, height: 0.32, width: 0.08, wind: 0.6 });

  const tuftSpots = [];
  for (let i = 0; i < 220; i++) {
    const at = freeSpot(half + 2.4, R - 1.2, 0);
    if (at) for (let b = 0; b < 3; b++) tuftSpots.push([at[0] + between(-0.12, 0.12), at[1] + between(-0.12, 0.12)]);
  }
  scatter(blade, toon(0x3fae38, { rimStrength: 0.2, detail: 'grass' }), tuftSpots.length, (d, i) => {
    const [x, z] = tuftSpots[i];
    d.position.set(x, height(x, z) - 0.02, z);
    d.rotation.set(between(-0.35, 0.35), random() * 6, between(-0.35, 0.35));
    d.scale.set(1, between(0.7, 1.4), 1);
    return random() < 0.5 ? 0x3fae38 : 0x5cc845;
  });

  // red mushrooms with white dots
  const cap = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  for (let i = 0; i < 9; i++) {
    const at = freeSpot(half + 3, R - 2, 0.3);
    if (!at) continue;
    const shroom = group();
    standOn(shroom, ...at);
    mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.38, 10), toon(0xfff3dc), 0, 0.19, 0, shroom);
    const top = mesh(cap, toon(0xff4553, { rimStrength: 0.4 }), 0, 0.34, 0, shroom);
    top.scale.set(0.33, 0.26, 0.33);
    top.castShadow = true;
    for (let d = 0; d < 5; d++) {
      const a = d / 5 * Math.PI * 2;
      mesh(head, toon(0xffffff), Math.cos(a) * 0.2, 0.49, Math.sin(a) * 0.2, shroom).scale.set(0.8, 0.4, 0.8);
    }
    shroom.scale.setScalar(between(0.9, 1.5));
    contact(at[0], height(...at), at[1], 0.9);
  }

  // ---------- The cottage ----------

  const cottage = group();
  standOn(cottage, ...cottageAt);
  cottage.position.y += 0.05;
  cottage.rotation.y = Math.atan2(-cottageAt[0], -cottageAt[1]); // front door faces the pit
  const wall = toon(0xfff2d6, { rimStrength: 0.25, detail: 'stone' }), beam = toon(0x8a5530, { detail: 'wood' }), shutter = toon(0x4f8fe0, { rimStrength: 0.3 });
  const shingles = (() => {                           // a picture of rows of round roof tiles
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#d8443e';
    g.fillRect(0, 0, 128, 128);
    for (let row = 0; row < 8; row++) {
      for (let col = -1; col < 9; col++) {
        const x = col * 16 + (row % 2) * 8, y = row * 16;
        g.fillStyle = pick(['#ff6a5c', '#f65a50', '#ff7a66', '#ee5248']);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + 16, y);
        g.lineTo(x + 16, y + 10);
        g.quadraticCurveTo(x + 8, y + 19, x, y + 10);
        g.closePath();
        g.fill();
        g.strokeStyle = 'rgba(140,30,30,0.6)';
        g.lineWidth = 1.5;
        g.stroke();
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2.2, 2);
    return t;
  })();
  const roofTiles = toon(0xffffff, { map: shingles, rim: 0xffd0a0, rimStrength: 0.35 });
  // stone footing
  const footStone = lumpy(1, 0.2, 1, 0.7);
  const footing = [];
  for (let i = 0; i < 30; i++) {
    const t = i / 30 * 9.2;
    const [x, z] = t < 2.6 ? [-1.3 + t, 1.0] : t < 4.6 ? [1.3, 1.0 - (t - 2.6)] : t < 7.2 ? [1.3 - (t - 4.6), -1.0] : [-1.3, -1.0 + (t - 7.2)];
    footing.push([x, z]);
  }
  for (const [x, z] of footing) {
    const st = mesh(footStone, toon(pick([0xb9b4c4, 0xa8a2b6, 0xc8c2d0]), { detail: 'stone' }), x, 0.16, z, cottage);
    st.scale.set(between(0.17, 0.22), 0.16, between(0.15, 0.2));
  }
  const body = mesh(new THREE.BoxGeometry(2.6, 1.7, 2), wall, 0, 1.15, 0, cottage);
  body.castShadow = body.receiveShadow = true;
  // timber frame on the walls
  for (const z of [1.01, -1.01]) {
    for (const y of [0.33, 1.98]) mesh(new THREE.BoxGeometry(2.66, 0.12, 0.06), beam, 0, y, z, cottage);
    for (const x of [-1.27, 1.27]) mesh(new THREE.BoxGeometry(0.12, 1.7, 0.06), beam, x, 1.15, z, cottage);
  }
  for (const x of [1.31, -1.31]) {
    for (const y of [0.33, 1.98]) mesh(new THREE.BoxGeometry(0.06, 0.12, 2.06), beam, x, y, 0, cottage);
    for (const side of [-1, 1]) {
      const brace = mesh(new THREE.BoxGeometry(0.06, 0.1, 1.1), beam, x, 1.6, side * 0.55, cottage);
      brace.rotation.x = side * 0.6;
    }
  }
  // the gable walls and a roof of two tiled slopes
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-1.3, 0); roofShape.lineTo(0, 1.25); roofShape.lineTo(1.3, 0); roofShape.lineTo(-1.3, 0);
  mesh(new THREE.ExtrudeGeometry(roofShape, { depth: 2, bevelEnabled: false }), wall, 0, 2.0, -1, cottage);
  const slope = Math.atan2(1.25, 1.3), slopeLength = Math.hypot(1.3, 1.25) + 0.35;
  for (const side of [-1, 1]) {
    const half2 = mesh(new THREE.BoxGeometry(slopeLength, 0.12, 2.6), roofTiles, side * 0.58, 2.66, 0, cottage);
    half2.rotation.z = -side * slope;
    half2.castShadow = true;
  }
  mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.7, 10), toon(0xb83a34), 0, 3.3, 0, cottage).rotation.x = Math.PI / 2;
  const chimney = mesh(new THREE.BoxGeometry(0.4, 1.1, 0.4), toon(0xc8664c, { detail: 'stone' }), 0.75, 3.0, -0.4, cottage);
  chimney.castShadow = true;
  mesh(new THREE.BoxGeometry(0.5, 0.12, 0.5), toon(0x9c4a3a), 0.75, 3.58, -0.4, cottage);
  // door with a frame, a little roof and steps
  const door = mesh(new THREE.BoxGeometry(0.62, 1.05, 0.08), toon(0x8a5530, { detail: 'wood' }), 0, 0.85, 1.02, cottage);
  for (let p = -1; p <= 1; p++) mesh(new THREE.BoxGeometry(0.02, 0.95, 0.09), toon(0x6e4224), p * 0.18, 0.85, 1.04, cottage);
  mesh(new THREE.SphereGeometry(0.05, 10, 8), toon(0xffd24a), 0.2, 0.85, 1.08, cottage);
  door.castShadow = true;
  for (const x of [-0.37, 0.37]) mesh(new THREE.BoxGeometry(0.1, 1.15, 0.1), beam, x, 0.88, 1.05, cottage);
  mesh(new THREE.BoxGeometry(0.85, 0.1, 0.12), beam, 0, 1.44, 1.05, cottage);
  const awning = mesh(new THREE.BoxGeometry(1.0, 0.07, 0.5), roofTiles, 0, 1.6, 1.25, cottage);
  awning.rotation.x = 0.35;
  for (let s2 = 0; s2 < 2; s2++) mesh(new THREE.BoxGeometry(0.9 - s2 * 0.15, 0.12, 0.35 - s2 * 0.12), toon(0xb9b4c4, { detail: 'stone' }), 0, 0.06 + s2 * 0.12, 1.25 - s2 * 0.06, cottage);
  const glass = new THREE.MeshBasicMaterial({ color: 0xbfe9ff });
  for (const side of [-0.85, 0.85]) {
    mesh(new THREE.BoxGeometry(0.62, 0.62, 0.06), toon(0xffffff), side, 1.35, 1.0, cottage);
    mesh(new THREE.BoxGeometry(0.5, 0.5, 0.07), glass, side, 1.35, 1.0, cottage);
    mesh(new THREE.BoxGeometry(0.06, 0.5, 0.08), toon(0xffffff), side, 1.35, 1.01, cottage);
    mesh(new THREE.BoxGeometry(0.5, 0.06, 0.08), toon(0xffffff), side, 1.35, 1.01, cottage);
    for (const s2 of [-1, 1]) {
      const sh = mesh(new THREE.BoxGeometry(0.24, 0.6, 0.05), shutter, side + s2 * 0.45, 1.35, 1.03, cottage);
      sh.rotation.y = s2 * 0.25;
    }
    mesh(new THREE.BoxGeometry(0.7, 0.16, 0.22), toon(0x9c6538), side, 0.97, 1.1, cottage);
    for (let f = 0; f < 4; f++) mesh(head, toon(pick([0xff6fa5, 0xffd93b, 0xff6b5b])), side - 0.24 + f * 0.16, 1.09, 1.12, cottage);
  }
  for (const side of [-1.31, 1.31]) {
    mesh(new THREE.BoxGeometry(0.06, 0.55, 0.55), toon(0xffffff), side, 1.35, 0, cottage);
    mesh(new THREE.BoxGeometry(0.07, 0.45, 0.45), glass, side, 1.35, 0, cottage);
  }
  // a round window in the gable
  const roundWindow = mesh(new THREE.CircleGeometry(0.22, 20), glass, 0, 2.5, 1.01, cottage);
  mesh(new THREE.TorusGeometry(0.23, 0.04, 6, 20), toon(0xffffff), 0, 2.5, 1.02, cottage);
  roundWindow.renderOrder = 1;
  contact(cottageAt[0], height(...cottageAt), cottageAt[1], 5, 0.45);
  tall.push(cottage);

  // smoke from the chimney
  const chimneyTop = new THREE.Vector3(0.75, 3.7, -0.4).applyMatrix4(cottage.matrixWorld.compose(cottage.position, cottage.quaternion, cottage.scale));
  for (let i = 0; i < 6; i++) {
    const puff = k.dot(0xffffff, 0.6, chimneyTop.x, chimneyTop.y, chimneyTop.z, 0.8, root, false);
    animate(() => {
      const life = (k.now() * 0.25 + i / 6) % 1;
      puff.position.set(chimneyTop.x + life * 1.2, chimneyTop.y + life * 3, chimneyTop.z - life * 0.6);
      const s = 0.4 + life * 1.4;
      puff.scale.set(s, s, 1);
      puff.material.opacity = 0.85 * (1 - life);
    });
  }

  // a white picket fence around the garden
  const picketShape = new THREE.Shape();
  picketShape.moveTo(-0.05, 0); picketShape.lineTo(0.05, 0); picketShape.lineTo(0.05, 0.5); picketShape.lineTo(0, 0.6); picketShape.lineTo(-0.05, 0.5); picketShape.lineTo(-0.05, 0);
  const picket = new THREE.ExtrudeGeometry(picketShape, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 1 });
  const fenceSpots = [];
  const fx = cottageAt[0], fz = cottageAt[1];
  const toPit = Math.atan2(-fz, -fx);
  for (let i = 0; i <= 40; i++) {
    const a = toPit + 0.6 + i / 40 * (Math.PI * 2 - 1.2);
    fenceSpots.push([fx + Math.cos(a) * 3.1, fz + Math.sin(a) * 3.1, a]);
  }
  scatter(picket, toon(0xffffff, { rimStrength: 0.2 }), fenceSpots.length, (d, i) => {
    const [x, z, a] = fenceSpots[i];
    d.position.set(x, height(x, z) - 0.05, z);
    d.rotation.y = -a;
  }, { shadow: true });
  const rail = new THREE.TorusGeometry(3.1, 0.035, 4, 60, Math.PI * 2 - 1.2);
  for (const y of [0.18, 0.42]) {
    const r = mesh(rail, toon(0xffffff), fx, height(fx, fz) + y, fz);
    r.rotation.set(Math.PI / 2, 0, toPit + 0.6);
  }

  // ---------- The windmill on the hill ----------

  const mill = group();
  standOn(mill, ...hill);
  mill.rotation.y = Math.atan2(-hill[0], -hill[1]);
  const tower = mesh(new THREE.CylinderGeometry(0.75, 1.2, 3.4, 32), toon(0xfff3e0, { rimStrength: 0.3, detail: 'stone' }), 0, 2.1, 0, mill);
  tower.castShadow = true;
  const millStone = lumpy(1, 0.2, 1, 0.7);
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 16; i++) {
      const a = (i + row * 0.5) / 16 * Math.PI * 2;
      const st = mesh(millStone, toon(pick([0xb9b4c4, 0xa8a2b6, 0xc8c2d0]), { detail: 'stone' }), Math.cos(a) * (1.28 - row * 0.03), 0.18 + row * 0.3, Math.sin(a) * (1.28 - row * 0.03), mill);
      st.scale.set(0.26, 0.17, 0.26);
      st.rotation.y = -a;
    }
  }
  mesh(new THREE.CylinderGeometry(1.3, 1.3, 0.7, 32), toon(0xb0aabc, { detail: 'stone' }), 0, 0.35, 0, mill);
  // balcony
  mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.1, 32), toon(0x9c6538, { detail: 'wood' }), 0, 2.7, 0, mill).castShadow = true;
  mesh(new THREE.TorusGeometry(1.22, 0.03, 6, 32), toon(0x8a5530), 0, 3.05, 0, mill).rotation.x = Math.PI / 2;
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2;
    mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.35, 5), toon(0x8a5530), Math.cos(a) * 1.22, 2.88, Math.sin(a) * 1.22, mill);
  }
  // cap with a little window
  const millCap = mesh(new THREE.SphereGeometry(1.0, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), toon(0x5d8de8, { rim: 0xd8ecff, rimStrength: 0.4 }), 0, 3.8, 0, mill);
  millCap.scale.y = 0.9;
  millCap.castShadow = true;
  mesh(new THREE.SphereGeometry(0.12, 10, 8), toon(0xffd24a), 0, 4.75, 0, mill);
  mesh(new THREE.CylinderGeometry(1.02, 1.02, 0.12, 20), toon(0x4a74c8), 0, 3.8, 0, mill);
  // door with a frame and windows
  mesh(new THREE.BoxGeometry(0.55, 0.85, 0.1), toon(0x8a5530), 0, 1.0, 1.08, mill);
  mesh(new THREE.BoxGeometry(0.7, 0.1, 0.12), toon(0x6e4224), 0, 1.45, 1.08, mill);
  for (const y of [2.1, 3.3]) {
    mesh(new THREE.BoxGeometry(0.36, 0.4, 0.08), glass, 0, y, 1.0 - (y - 2.1) * 0.15, mill);
    mesh(new THREE.BoxGeometry(0.46, 0.5, 0.06), toon(0xffffff), 0, y, 0.98 - (y - 2.1) * 0.15, mill);
  }
  const hub = group(0, 3.85, 1.0, mill);
  mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.4, 14), toon(0x8a5530), 0, 0, 0, hub).rotation.x = Math.PI / 2;
  mesh(new THREE.SphereGeometry(0.16, 12, 10), toon(0xffd24a), 0, 0, 0.22, hub);
  const sailFrame = toon(0x9c6538, { detail: 'wood' }), sailCloth = toon(0xffffff, { rimStrength: 0.2, detail: 'cloth' });
  for (let i = 0; i < 4; i++) {
    const arm = group(0, 0, 0.12, hub);
    arm.rotation.z = i * Math.PI / 2;
    mesh(new THREE.BoxGeometry(0.1, 2.9, 0.07), sailFrame, 0, 1.5, 0, arm).castShadow = true;
    mesh(new THREE.BoxGeometry(0.05, 2.2, 0.05), sailFrame, 0.62, 1.75, 0, arm);
    for (let r = 0; r < 8; r++) mesh(new THREE.BoxGeometry(0.62, 0.04, 0.05), sailFrame, 0.31, 0.7 + r * 0.3, 0, arm);  // the lattice
    const sail = mesh(new THREE.BoxGeometry(0.56, 2.1, 0.02), sailCloth, 0.33, 1.75, -0.04, arm);
    sail.castShadow = true;
  }
  animate(dt => { hub.rotation.z += dt * 0.9; });
  contact(hill[0], height(...hill), hill[1], 4.5, 0.45);
  tall.push(mill);

  // sheep grazing on the hill
  const wool = toon(0xffffff, { rim: 0xfff2c8, rimStrength: 0.45, detail: 'wool' }), face = toon(0x3b3546);
  const fluff = softLumpy(1, 0.35, 3);
  for (let i = 0; i < 5; i++) {
    const a = random() * 6, r = between(2.6, 4.6);
    const x = hill[0] + Math.cos(a) * r, z = hill[1] + Math.sin(a) * r;
    if (!free(x, z, 0)) continue;
    const sheep = group();
    standOn(sheep, x, z);
    sheep.rotation.y = random() * 6;
    const body = mesh(fluff, wool, 0, 0.6, 0, sheep);
    body.scale.set(0.4, 0.34, 0.52);
    body.castShadow = true;
    for (let p = 0; p < 9; p++) {                       // little curls of wool
      const a = p / 9 * Math.PI * 2;
      const curl = mesh(fluff, wool, Math.cos(a) * 0.3, 0.66 + Math.sin(p * 2.3) * 0.12, Math.sin(a) * 0.4, sheep);
      curl.scale.setScalar(between(0.17, 0.22));
    }
    const headGroup = group(0, 0.65, 0.52, sheep);
    const muzzle = mesh(new THREE.SphereGeometry(1, 14, 10), face, 0, 0, 0.08, headGroup);
    muzzle.scale.set(0.17, 0.2, 0.22);
    mesh(fluff, wool, 0, 0.14, 0, headGroup).scale.setScalar(0.15);
    for (const side of [-0.17, 0.17]) mesh(new THREE.SphereGeometry(1, 8, 6), face, side, 0.05, 0, headGroup).scale.set(0.12, 0.05, 0.07);
    for (const [lx, lz] of [[-0.2, -0.3], [0.2, -0.3], [-0.2, 0.3], [0.2, 0.3]]) {
      mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.4, 6), face, lx, 0.2, lz, sheep);
    }
    contact(x, height(x, z), z, 1.5, 0.45);
    const phase = random() * 9;
    animate(() => { headGroup.rotation.x = 0.3 + Math.max(0, Math.sin(k.now() * 0.7 + phase)) * 0.6; });
  }

  // a bench where the arc path ends
  const [bx, bz] = arc[arc.length - 1];
  const bench = group();
  standOn(bench, bx, bz);
  bench.rotation.y = Math.atan2(bx, bz); // looks out over the edge
  mesh(new THREE.BoxGeometry(1.4, 0.08, 0.4), wood, 0, 0.42, 0, bench).castShadow = true;
  mesh(new THREE.BoxGeometry(1.4, 0.35, 0.07), wood, 0, 0.72, -0.2, bench).castShadow = true;
  for (const side of [-0.6, 0.6]) mesh(new THREE.BoxGeometry(0.08, 0.42, 0.36), darkWood, side, 0.21, 0, bench);
  contact(bx, height(bx, bz), bz, 1.8);

  // ---------- Clouds ----------

  const cloudWhite = toon(0xffffff, { emissive: 0xa8d4f5, emissiveIntensity: 0.35, rim: 0xffffff, rimStrength: 0.5, detail: 'cloud' });
  const puffs = [softLumpy(1, 0.18, 3), softLumpy(1, 0.22, 3)];
  function cloud(x, y, z, size, parent) {
    const c = group(x, y, z, parent);
    const n = 9 + Math.floor(random() * 5);
    for (let b = 0; b < n; b++) {
      const across = between(-1, 1), middle = 1 - Math.abs(across);
      const r = between(0.7, 1.1) * (0.7 + middle * 0.8);
      const py = middle * between(0.4, 1.2) + (b > n * 0.6 ? 0.6 : 0);
      const puff = mesh(pick(puffs), cloudWhite, across * 3, py, between(-0.9, 0.9), c);
      puff.scale.set(r, r * (py < 0.3 ? 0.6 : 1), r);   // flatter at the bottom
    }
    c.scale.set(size, size * 0.8, size);
    return c;
  }
  const farClouds = group();
  for (let i = 0; i < 12; i++) {
    const [x, z] = spot(R + 30, R + 75);
    cloud(x, between(-10, 0), z, between(2, 3.5), farClouds);
  }
  animate(dt => { farClouds.rotation.y += dt * 0.01; });
  const sea = group(0, -24, 0);
  for (let i = 0; i < 45; i++) {
    const [x, z] = spot(3, 120);
    cloud(x, between(-1.5, 1.5), z, between(3, 5.5), sea);
  }
  animate(dt => { sea.rotation.y -= dt * 0.006; });

  // ---------- Small islands far away ----------

  for (let i = 0; i < 4; i++) {
    const [x, z] = spot(55, 85);
    const isle = group(x, between(-8, 4), z);
    const r = between(3, 5);
    mesh(new THREE.CylinderGeometry(r, r * 0.96, 0.7, 24), toon(0x6fd34e, { detail: 'grass' }), 0, 0, 0, isle);
    const earth = mesh(new THREE.ConeGeometry(r * 0.96, r * 1.7, 10), toon(0xc98a52, { detail: 'earth' }), 0, -0.35 - r * 0.85, 0, isle);
    earth.rotation.x = Math.PI;
    mesh(trunk, bark, 0, 0.35, 0, isle);
    const [dark, light] = pick(leafSets);
    mesh(pick(crowns), dark, 0, 2.6, 0, isle).scale.setScalar(1.1);
    mesh(pick(crowns), light, 0.6, 2.95, 0.3, isle).scale.setScalar(0.75);
    const baseY = isle.position.y, phase = random() * 7;
    animate(() => { isle.position.y = baseY + Math.sin(k.now() * 0.4 + phase) * 0.7; });
  }

  // ---------- A hot-air balloon, birds and butterflies ----------

  const envelopeProfile = [];
  for (let i = 0; i <= 28; i++) {
    const a = i / 28 * Math.PI;
    envelopeProfile.push(new THREE.Vector2(Math.sin(a) * (1.6 - 0.55 * (1 - Math.cos(a)) / 2) + 0.01, -Math.cos(a) * 1.9));
  }
  envelopeProfile.reverse();
  const envelope = new THREE.LatheGeometry(envelopeProfile, 48);
  const stripes = [], ep = envelope.attributes.position;
  const red = new THREE.Color(0xff5257), cream = new THREE.Color(0xfff2c2);
  for (let i = 0; i < ep.count; i++) {
    const c = Math.floor((Math.atan2(ep.getZ(i), ep.getX(i)) + Math.PI) / (Math.PI * 2) * 12 + 0.5) % 2 ? red : cream;
    stripes.push(c.r, c.g, c.b);
  }
  envelope.setAttribute('color', new THREE.Float32BufferAttribute(stripes, 3));
  envelope.computeVertexNormals();
  const balloon = group();
  mesh(envelope, toon(0xffffff, { vertexColors: true, rimStrength: 0.35, detail: 'cloth', roughness: 0.4 }), 0, 0, 0, balloon);
  mesh(new THREE.CylinderGeometry(0.34, 0.28, 0.45, 16), toon(0xb07a45, { detail: 'wood' }), 0, -2.6, 0, balloon);
  mesh(new THREE.TorusGeometry(0.34, 0.05, 6, 20), toon(0x8a5530), 0, -2.38, 0, balloon).rotation.x = Math.PI / 2;
  mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.2, 12), toon(0x5a4a40), 0, -1.75, 0, balloon);
  for (const [x, z] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) {
    mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.75, 4), toon(0x5a4030), x, -2.05, z, balloon);
  }
  animate(() => {
    const t = k.now() * 0.03;
    balloon.position.set(Math.cos(t) * (R + 9), 11 + Math.sin(k.now() * 0.5) * 0.8, -Math.abs(Math.sin(t)) * (R + 9) - 6);
    balloon.rotation.y = k.now() * 0.1;
  });

  const wingShape = new THREE.BoxGeometry(0.7, 0.04, 0.22);
  wingShape.translate(0.35, 0, 0);
  const birdColor = toon(0x3a4677);
  for (let i = 0; i < 6; i++) {
    const bird = group();
    const left = mesh(wingShape, birdColor, 0, 0, 0, bird), right = mesh(wingShape, birdColor, 0, 0, 0, bird);
    right.scale.x = -1;
    const r = between(R + 2, R + 18), h = between(8, 15), phase = random() * 7, speed = between(0.07, 0.14);
    animate(() => {
      const t = k.now();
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
  for (let i = 0; i < 8; i++) {
    const color = new THREE.MeshBasicMaterial({ color: pick([0xff7ad1, 0xffa31a, 0x7a5cff, 0x3fd0ff, 0xffe14d]), side: THREE.DoubleSide });
    const fly = group();
    const left = mesh(wing, color, 0, 0, 0, fly), right = mesh(wing, color, 0, 0, 0, fly);
    right.scale.x = -1;
    const r = between(half + 2, half + 9), phase = random() * 7, speed = between(0.2, 0.45);
    animate(() => {
      const t = k.now();
      const a = t * speed + phase;
      fly.position.set(Math.cos(a) * r, 1.2 + Math.sin(a * 5) * 0.4 + Math.max(0, height(Math.cos(a) * r, Math.sin(a) * r)), Math.sin(a) * r);
      fly.rotation.y = -a;
      left.rotation.z = Math.sin(t * 14 + phase) * 1.1;
      right.rotation.z = -left.rotation.z;
    });
  }

  // ---------- Rainbow and sparkles in the air ----------

  const rainbow = mesh(new THREE.RingGeometry(46, 56, 96, 1, 0, Math.PI), new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying float r;
      void main() {
        r = (length(position.xy) - 46.0) / 10.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying float r;
      vec3 hue(float h) { return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
      void main() {
        float edge = smoothstep(0.0, 0.15, r) * smoothstep(1.0, 0.85, r);
        gl_FragColor = vec4(mix(hue(0.78 * (1.0 - r)), vec3(1.0), 0.15), edge * 0.5);
      }`,
  }), -20, -14, -105);
  rainbow.rotation.y = 0.3;
  rainbow.renderOrder = -0.5;

  const motes = k.specks(0xfff6c8, 80, () => {
    const [x, z] = spot(2, R);
    return new THREE.Vector3(x, between(0.6, 7), z);
  }, 0.2, 0.8);
  animate(() => {
    motes.rotation.y = k.now() * 0.02;
    motes.position.y = Math.sin(k.now() * 0.5) * 0.3;
  });

  // flower petals drifting on the breeze, twirling as they fall
  const petalShape = new THREE.CircleGeometry(0.07, 8);
  petalShape.scale(1, 0.6, 1);
  const petals = [];
  for (let i = 0; i < 60; i++) {
    const [x, z] = spot(half + 0.5, half + 16);
    petals.push({ x, z, y: between(0, 8), phase: random() * 6, speed: between(0.35, 0.7) });
  }
  const petalCopies = scatter(petalShape, new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }),
    petals.length, () => pick([0xffc0d8, 0xffffff, 0xffe08a, 0xffa8c8, 0xd8c0ff]));
  petalCopies.receiveShadow = false;
  const holder = new THREE.Object3D();
  animate(dt => {
    const t = k.now();
    petals.forEach((p, i) => {
      p.y -= dt * p.speed;
      p.x += dt * 0.25; // the breeze
      if (p.y < height(p.x, p.z)) { [p.x, p.z] = spot(half + 0.5, half + 16); p.y = between(6, 8); }
      holder.position.set(p.x + Math.sin(t * 1.1 + p.phase) * 0.5, p.y, p.z + Math.cos(t * 0.9 + p.phase) * 0.3);
      holder.rotation.set(t * 1.7 + p.phase, t * 1.2, t * 0.8 + p.phase);
      holder.updateMatrix();
      petalCopies.setMatrixAt(i, holder.matrix);
    });
    petalCopies.instanceMatrix.needsUpdate = true;
  });

  k.finishShadows();
}
