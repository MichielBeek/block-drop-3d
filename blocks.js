// Look of the blocks and the floor in each theme.
//
// How the cubes and the pit floor look in each theme.
// The pictures on them (textures) are painted here in code.

const BlockLooks = (() => {
  const S = 0.94; // cube size

  function paint(draw, size = 128) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    draw(c.getContext('2d'), size);
    const texture = new THREE.CanvasTexture(c);
    texture.anisotropy = 4;
    return texture;
  }

  // Random specks, for stone, soil and grass.
  function speckle(g, size, colors, count, radius) {
    for (let i = 0; i < count; i++) {
      g.fillStyle = colors[Math.floor(Math.random() * colors.length)];
      g.beginPath();
      g.arc(Math.random() * size, Math.random() * size, Math.random() * radius + 0.5, 0, 7);
      g.fill();
    }
  }

  // A jagged line from a point, for cracks.
  function crack(g, x, y, steps, width) {
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(x, y);
    let angle = Math.random() * 7;
    for (let i = 0; i < steps; i++) {
      angle += (Math.random() - 0.5) * 1.6;
      x += Math.cos(angle) * 14;
      y += Math.sin(angle) * 14;
      g.lineTo(x, y);
    }
    g.stroke();
  }

  // A cube with rounded corners (cartoon candy and smooth wood).
  function roundedCube(radius) {
    const geometry = new THREE.BoxGeometry(S, S, S, 5, 5, 5);
    const h = S / 2, inner = h - radius;
    const grid = [-h, -h + radius * 0.35, -inner, inner, h - radius * 0.35, h];
    const position = geometry.attributes.position;
    const normal = geometry.attributes.normal;
    const uv = geometry.attributes.uv;
    const v = new THREE.Vector3(), core = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      // Move the picture along with the points, so it is not stretched.
      const flat = a => (grid[Math.round(a * 5)] + h) / S;
      uv.setXY(i, flat(uv.getX(i)), flat(uv.getY(i)));
      v.fromBufferAttribute(position, i);
      v.fromArray(v.toArray().map(a => grid[Math.round((a / h + 1) * 2.5)]));
      core.copy(v).clampScalar(-inner, inner);
      v.sub(core).normalize();
      normal.setXYZ(i, v.x, v.y, v.z);
      v.multiplyScalar(radius).add(core);
      position.setXYZ(i, v.x, v.y, v.z);
    }
    return geometry;
  }

  // A cube with an uneven surface, like hewn stone.
  function roughCube() {
    const geometry = new THREE.BoxGeometry(S, S, S, 3, 3, 3);
    const position = geometry.attributes.position;
    // The same point always gets the same nudge, so the faces stay joined.
    const nudge = (x, y, z, k) => {
      const n = Math.sin(x * 91.7 + y * 47.3 + z * 23.1 + k * 7.7) * 43758.5;
      return (n - Math.floor(n) - 0.5) * 0.07;
    };
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      position.setXYZ(i, x + nudge(x, y, z, 1), y + nudge(x, y, z, 2), z + nudge(x, y, z, 3));
    }
    geometry.computeVertexNormals();
    return geometry;
  }

  // A puffy cube: very round corners and faces that bulge out.
  function jellyCube() {
    const geometry = new THREE.BoxGeometry(S, S, S, 18, 18, 18); // many points: smooth curves
    const h = S / 2, radius = 0.25, inner = h - radius;
    const position = geometry.attributes.position;
    const normal = geometry.attributes.normal;
    const v = new THREE.Vector3(), core = new THREE.Vector3(), out = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i);
      const bulge = [v.x, v.y, v.z]
        .map(a => Math.abs(a) > h - 0.001 ? 1 : Math.cos(a / h * Math.PI / 2))
        .reduce((all, part) => all * part, 1);
      core.copy(v).clampScalar(-inner, inner);
      out.copy(v).sub(core).normalize();
      v.copy(core).addScaledVector(out, radius + 0.028 * bulge); // stays inside its own square
      position.setXYZ(i, v.x, v.y, v.z);
      normal.setXYZ(i, out.x, out.y, out.z);
    }
    return geometry;
  }

  // Shiny rubber filled with water: real reflections of a bright sky, a clear coat,
  // light glowing through the thin rubber at the edges and through the water below.
  let balloonSky = null;
  function balloonEnvironment() {
    if (balloonSky) return balloonSky;
    const room = new THREE.Scene();
    room.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vDir;
        void main() {
          float h = vDir.y;
          vec3 c = h > 0.0 ? mix(vec3(0.95, 0.97, 1.0), vec3(0.45, 0.7, 1.0), smoothstep(0.0, 0.8, h))
                           : mix(vec3(0.75, 0.85, 0.6), vec3(0.35, 0.55, 0.3), smoothstep(0.0, 0.4, -h));
          // two soft windows of light, so every balloon gets a crisp highlight
          vec3 d = normalize(vDir);
          c += vec3(5.0) * smoothstep(0.955, 0.985, dot(d, normalize(vec3(-0.5, 0.8, 0.6))));
          c += vec3(1.2, 1.15, 1.0) * smoothstep(0.96, 0.99, dot(d, normalize(vec3(0.7, 0.35, -0.4))));
          gl_FragColor = vec4(c, 1.0);
        }`,
    })));
    const maker = new THREE.PMREMGenerator(renderer);
    balloonSky = maker.fromScene(room, 0.01).texture;
    maker.dispose();
    room.children[0].geometry.dispose();
    room.children[0].material.dispose();
    return balloonSky;
  }

  function waterBalloon(material) {
    material.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <output_fragment>', `
        float facing = abs(dot(normalize(vNormal), normalize(vViewPosition)));
        float rim = pow(1.0 - facing, 2.5);
        // thin, stretched rubber at the edges lets light through: brighter, more colorful
        outgoingLight += diffuseColor.rgb * rim * 0.45;
        // sunlight passing through the water pools at the bottom of each face
        float pool = smoothstep(0.55, 0.0, vUv.y) * smoothstep(0.0, 0.35, vUv.x) * smoothstep(1.0, 0.65, vUv.x);
        outgoingLight += diffuseColor.rgb * pool * 0.28;
        // and the middle is deeper water, a touch darker
        outgoingLight *= 0.92 + 0.12 * (1.0 - facing);
        // a soft shadow where balloons press against each other, along the face edges
        float edge = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
        outgoingLight *= 0.78 + 0.22 * smoothstep(0.0, 0.1, edge);
        #include <output_fragment>`);
    };
    material.customProgramCacheKey = () => 'water-balloon';
    return material;
  }

  // The rubber skin of one balloon face, 512 pixels: uneven thickness, fine grain,
  // stretch lines from where it was tied, air bubbles inside and water drops outside.
  // Returns a color picture and a bump picture (light = raised).
  function balloonSkin(version) {
    let seed = version * 7919 + 3;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const s = 512;
    const knot = [[0.5, 0.04], [0.06, 0.5], [0.94, 0.3], [0.35, 0.96]][version].map(c => c * s);
    const drops = Array.from({ length: 14 + version * 4 }, () => {
      const r = 3 + Math.pow(rand(), 2.5) * 16;
      return [24 + rand() * (s - 48), 24 + rand() * (s - 48), r, 1 + rand() * 0.5];
    });
    const bubbles = Array.from({ length: 4 + version * 2 }, () => [60 + rand() * (s - 120), 40 + rand() * s * 0.4, 2 + rand() * 7]);
    const blotches = Array.from({ length: 45 }, () => [rand() * s, rand() * s, 20 + rand() * 70, rand()]);
    const grain = Array.from({ length: 5000 }, () => [rand() * s, rand() * s, rand()]);

    const map = paint(g => {
      g.fillStyle = '#f3f3f3';
      g.fillRect(0, 0, s, s);
      for (const [x, y, r, light] of blotches) { // thicker and thinner rubber
        const b = g.createRadialGradient(x, y, 0, x, y, r);
        b.addColorStop(0, light > 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(215,215,215,0.28)');
        b.addColorStop(1, 'rgba(240,240,240,0)');
        g.fillStyle = b; g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      for (const [x, y, t] of grain) { // the fine grain of latex
        g.fillStyle = t > 0.5 ? 'rgba(255,255,255,0.25)' : 'rgba(215,215,215,0.14)';
        g.fillRect(x, y, 1, 1);
      }
      const milky = g.createRadialGradient(knot[0], knot[1], 0, knot[0], knot[1], s * 0.3);
      milky.addColorStop(0, 'rgba(255,255,255,0.95)'); // pale where the rubber stretched most
      milky.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = milky; g.fillRect(0, 0, s, s);
      g.lineCap = 'round';
      for (let i = 0; i < 70; i++) { // stretch lines fanning out from the knot
        const a = rand() * Math.PI * 2, from = s * (0.03 + rand() * 0.05), to = s * (0.25 + rand() * 0.6);
        const bend = (rand() - 0.5) * 0.25;
        g.strokeStyle = `rgba(${rand() > 0.5 ? '255,255,255' : '190,190,190'},${0.12 + rand() * 0.2})`;
        g.lineWidth = 0.6 + rand() * 1.4;
        g.beginPath();
        g.moveTo(knot[0] + Math.cos(a) * from, knot[1] + Math.sin(a) * from);
        g.quadraticCurveTo(knot[0] + Math.cos(a + bend) * to * 0.6, knot[1] + Math.sin(a + bend) * to * 0.6,
          knot[0] + Math.cos(a + bend * 2) * to, knot[1] + Math.sin(a + bend * 2) * to);
        g.stroke();
      }
      for (const [x, y, r] of bubbles) { // little air bubbles trapped inside the water
        g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 1.2;
        g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.9)';
        g.beginPath(); g.arc(x - r * 0.35, y - r * 0.35, r * 0.3, 0, 7); g.fill();
      }
      for (const [x, y, r, tall] of drops) { // water drops sitting on the rubber
        g.fillStyle = 'rgba(150,150,160,0.1)'; // a faint shadow under the drop
        g.beginPath(); g.ellipse(x + r * 0.15, y + r * 0.25, r, r * tall, 0, 0, 7); g.fill();
        const body = g.createRadialGradient(x, y + r * 0.3, 0, x, y, r * 1.1);
        body.addColorStop(0, 'rgba(255,255,255,0.95)'); // light focused through the drop
        body.addColorStop(0.5, 'rgba(235,235,240,0.5)');
        body.addColorStop(1, 'rgba(215,215,225,0.4)');
        g.fillStyle = body;
        g.beginPath(); g.ellipse(x, y, r, r * tall, 0, 0, 7); g.fill();
        g.fillStyle = 'rgba(255,255,255,1)'; // the sharp glint on top
        g.beginPath(); g.ellipse(x - r * 0.35, y - r * 0.4 * tall, r * 0.28, r * 0.2, -0.6, 0, 7); g.fill();
      }
    }, s);

    const bump = paint(g => {
      g.fillStyle = '#808080';
      g.fillRect(0, 0, s, s);
      // the rubber itself stays smooth; only the drops stand out
      for (const [x, y, r, tall] of drops) { // drops are domes standing up from the surface
        const dome = g.createRadialGradient(x, y, 0, x, y, r);
        dome.addColorStop(0, '#ffffff');
        dome.addColorStop(0.7, '#c0c0c0');
        dome.addColorStop(1, '#808080');
        g.fillStyle = dome;
        g.beginPath(); g.ellipse(x, y, r, r * tall, 0, 0, 7); g.fill();
      }
    }, s);
    map.anisotropy = bump.anisotropy = 8;
    return { map, bump };
  }

  // One wooden crate face, painted large (512 pixels) so it stays sharp up close.
  // version changes the planks, grain, knots and moss. Returns a color picture
  // and a bump picture (light = raised) that gives the wood real dents and ridges.
  function woodCrate(version) {
    let seed = version * 977 + 13;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const s = 512, k = s / 128;
    const planks = 3 + (version % 2);          // 3 or 4 boards
    const tone = [0, -14, 10, -6][version % 4]; // lighter or darker wood
    const shade = (r, g, b, a) => `rgba(${r + tone},${g + tone},${b + tone},${a})`;
    // The grain lines, shared by both pictures, so the bumps match the color.
    const grain = [];
    const plankH = (s - 16 * k) / planks;
    for (let p = 0; p < planks; p++) {
      const top = 8 * k + p * plankH;
      const knotX = rand() * s, knotY = top + plankH * (0.3 + rand() * 0.4);
      const knotR = (3 + rand() * 6) * k;
      for (let y = top + 2; y < top + plankH; y += 2 + rand() * 4) {
        const pts = [];
        const wave = rand() * 6 + 2, phase = rand() * 7;
        for (let x = -8; x <= s + 8; x += 8) {
          const dx = x - knotX, dy = y - knotY;
          const near = Math.exp(-(dx * dx + dy * dy) / (knotR * knotR * 9));
          pts.push([x, y + Math.sin(x / (40 + wave * 8) + phase) * wave * 0.7 + (dy >= 0 ? 1 : -1) * near * knotR * 1.4]);
        }
        grain.push({ pts, dark: rand(), width: 0.6 + rand() * 2.2 });
      }
      grain.push({ knot: [knotX, knotY, knotR] });
    }
    const drawGrain = (g, color) => {
      for (const line of grain) {
        if (line.knot) continue;
        g.strokeStyle = color(line.dark);
        g.lineWidth = line.width;
        g.beginPath();
        line.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.stroke();
      }
    };
    const nails = [[16, 16], [112, 16], [16, 112], [112, 112], [64, 16], [64, 112]].slice(0, version % 2 ? 6 : 4);
    // moss: lots of tiny tufts, thickest along the top edge
    const moss = Array.from({ length: 700 + version * 250 }, () => [
      rand() * s, Math.pow(rand(), 2.8) * (22 + version * 9) * k, (0.4 + Math.pow(rand(), 2) * 2.2) * k, rand(), rand(),
    ]);
    // a few patches also creep up from a lower corner
    const corner = version % 2 ? s : 0;
    for (let i = 0; i < 160 + version * 60; i++) {
      moss.push([Math.abs(corner - Math.pow(rand(), 2) * 30 * k), s - Math.pow(rand(), 2) * 22 * k, (0.4 + Math.pow(rand(), 2) * 1.8) * k, rand(), rand()]);
    }
    const scratches = Array.from({ length: 10 }, () => [rand() * s, rand() * s, (rand() - 0.5) * 60 * k, (rand() - 0.5) * 12 * k]);

    const map = paint((g) => {
      g.fillStyle = shade(232, 221, 200, 1);
      g.fillRect(0, 0, s, s);
      // each board a slightly different color
      for (let p = 0; p < planks; p++) {
        g.fillStyle = `rgba(${rand() > 0.5 ? '255,240,215' : '150,110,70'},${0.05 + rand() * 0.12})`;
        g.fillRect(0, 8 * k + p * plankH, s, plankH);
      }
      g.filter = 'blur(1.2px)'; // soft, sanded grain rather than sharp lines
      drawGrain(g, d => shade(110, 70, 30, 0.08 + d * 0.2));
      g.filter = 'none';
      for (const line of grain) { // knots: dark rings
        if (!line.knot) continue;
        const [x, y, r] = line.knot;
        const ring = g.createRadialGradient(x, y, 0, x, y, r * 1.6);
        ring.addColorStop(0, 'rgba(70,40,15,0.85)');
        ring.addColorStop(0.45, 'rgba(110,65,25,0.55)');
        ring.addColorStop(1, 'rgba(110,65,25,0)');
        g.fillStyle = ring;
        g.beginPath(); g.ellipse(x, y, r * 2.2, r * 1.3, 0, 0, 7); g.fill();
      }
      g.strokeStyle = 'rgba(120,85,50,0.18)';
      g.lineWidth = 1.5;
      for (const [x, y, dx, dy] of scratches) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + dx, y + dy); g.stroke(); }
      // gaps between the boards
      g.filter = 'blur(0.8px)';
      g.strokeStyle = 'rgba(55,32,14,0.6)';
      g.lineWidth = 2.5 * k / 2;
      for (let p = 1; p < planks; p++) {
        const y = 8 * k + p * plankH;
        g.beginPath(); g.moveTo(0, y); g.lineTo(s, y); g.stroke();
      }
      g.filter = 'none';
      // dirt darkening toward the edges
      const edge = g.createRadialGradient(s / 2, s / 2, s * 0.3, s / 2, s / 2, s * 0.75);
      edge.addColorStop(0, 'rgba(60,35,15,0)');
      edge.addColorStop(1, 'rgba(60,35,15,0.28)');
      g.fillStyle = edge;
      g.fillRect(0, 0, s, s);
      // the frame
      g.strokeStyle = 'rgba(60,35,15,0.78)';
      g.lineWidth = 9 * k;
      g.strokeRect(4 * k, 4 * k, s - 8 * k, s - 8 * k);
      g.strokeStyle = 'rgba(255,235,200,0.18)'; // worn light edge on the frame
      g.lineWidth = 2;
      g.strokeRect(9 * k, 9 * k, s - 18 * k, s - 18 * k);
      for (const [x, y] of nails) {
        const nail = g.createRadialGradient(x * k - 1.5 * k, y * k - 1.5 * k, 0.5, x * k, y * k, 4.5 * k);
        nail.addColorStop(0, '#b8b0a4');
        nail.addColorStop(0.45, '#5a4a3a');
        nail.addColorStop(1, '#2a1e14');
        g.fillStyle = nail;
        g.beginPath(); g.arc(x * k, y * k, 4.5 * k, 0, 7); g.fill();
        g.fillStyle = 'rgba(120,60,20,0.35)'; // a rust stain running down
        g.fillRect(x * k - 1.5 * k, y * k + 4 * k, 3 * k, (4 + rand() * 8) * k);
      }
      g.filter = 'blur(1.5px)'; // soft, fuzzy moss rather than hard dots
      for (const [x, y, r, a, b] of moss) {
        g.fillStyle = `rgba(${70 + a * 80},${130 + b * 90},${40 + a * 30},${0.35 + b * 0.4})`;
        g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      }
    }, s);

    const bump = paint((g) => {
      g.fillStyle = '#8a8a8a';
      g.fillRect(0, 0, s, s);
      g.filter = 'blur(2.5px)'; // gentle ridges, not sharp grooves
      drawGrain(g, d => `rgba(70,70,70,${0.08 + d * 0.16})`);
      g.filter = 'none';
      g.strokeStyle = '#202020'; // gaps between boards sink in
      g.lineWidth = 2.5 * k / 1.5;
      for (let p = 1; p < planks; p++) {
        const y = 8 * k + p * plankH;
        g.beginPath(); g.moveTo(0, y); g.lineTo(s, y); g.stroke();
      }
      g.strokeStyle = '#b0b0b0'; // the frame stands out
      g.lineWidth = 9 * k;
      g.strokeRect(4 * k, 4 * k, s - 8 * k, s - 8 * k);
      g.fillStyle = '#e8e8e8';
      for (const [x, y] of nails) { g.beginPath(); g.arc(x * k, y * k, 4 * k, 0, 7); g.fill(); }
      g.filter = 'blur(3px)';
      for (const [x, y, r] of moss) { g.fillStyle = 'rgba(200,200,200,0.08)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    }, s);
    map.anisotropy = bump.anisotropy = 8;
    return { map, bump };
  }

  const LOOKS = {
    // Squishy water balloons: shiny rubber full of water, beaded with drops.
    // A few versions, so the drops and bubbles differ from balloon to balloon.
    cartoon: () => {
      const VERSIONS = 4;
      const skins = Array.from({ length: VERSIONS }, (_, v) => balloonSkin(v));
      return {
        geometry: jellyCube(),
        jelly: true,
        variants: VERSIONS,
        material: (color, v = 0) => {
          // Real balloons are deeper and richer in color than pastel candy.
          const rich = new THREE.Color(color), hsl = {};
          rich.getHSL(hsl);
          rich.setHSL(hsl.h, Math.min(1, hsl.s * 1.35 + 0.1), hsl.l * 0.8);
          return waterBalloon(new THREE.MeshPhysicalMaterial({
            color: rich, map: skins[v].map, bumpMap: skins[v].bump, bumpScale: 0.3,
            roughness: 0.28, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02,
            envMap: balloonEnvironment(), envMapIntensity: 0.55,
            emissive: rich, emissiveIntensity: 0.06,
          }));
        },
      };
    },

    // Dark glass with glowing frames and circuit lines.
    neon: () => {
      const map = paint((g, s) => {
        g.fillStyle = '#2a2a2a';
        g.fillRect(0, 0, s, s);
        g.strokeStyle = '#ffffff';
        g.lineWidth = 12;
        g.strokeRect(7, 7, s - 14, s - 14);
        g.lineWidth = 3;
        g.strokeStyle = '#8a8a8a';
        g.strokeRect(28, 28, s - 56, s - 56);
        g.beginPath();
        g.moveTo(28, 64); g.lineTo(52, 64); g.lineTo(64, 52); g.lineTo(64, 28);
        g.moveTo(100, 78); g.lineTo(82, 78); g.lineTo(70, 100);
        g.stroke();
      });
      return {
        geometry: new THREE.BoxGeometry(S, S, S),
        edges: 0xffffff,
        pulse: { base: 0.75, swing: 0.2, rate: 3.5 },
        material: color => new THREE.MeshLambertMaterial({
          color, map, emissive: color, emissiveMap: map, emissiveIntensity: 0.75,
        }),
      };
    },

    // Wooden crates with grain, nails and patches of moss.
    // There are a few versions, so the crates in the stack don't all look the same.
    forest: () => {
      const VERSIONS = 4;
      const pictures = Array.from({ length: VERSIONS }, (_, v) => woodCrate(v));
      return {
        geometry: roundedCube(0.07),
        variants: VERSIONS,
        turnable: true, // each crate may be turned a quarter, so the grain runs other ways too
        material: (color, v = 0) => new THREE.MeshPhongMaterial({
          color, map: pictures[v].map, bumpMap: pictures[v].bump, bumpScale: 0.32,
          shininess: 10, specular: 0x1c140a, emissive: color, emissiveIntensity: 0.05,
        }),
      };
    },

    // Rough tombstone rock with cracks that glow from inside.
    nightmare: () => {
      const s = 256, k = s / 128;
      const seed = Array.from({ length: 5 }, () => [Math.random() * s, Math.random() * s]);
      const chips = Array.from({ length: 14 }, () => [Math.random() * s, Math.random() * s, 2 + Math.random() * 6]);
      // The crack paths are worked out once, so the color, bumps and glow all match.
      const paths = seed.map(([x, y]) => {
        const points = [[x, y]];
        let angle = Math.random() * 7;
        for (let i = 0; i < 7; i++) {
          angle += (Math.random() - 0.5) * 1.6;
          x += Math.cos(angle) * 14 * k * 0.8;
          y += Math.sin(angle) * 14 * k * 0.8;
          points.push([x, y]);
        }
        return points;
      });
      const drawCracks = (g, width, count = paths.length) => paths.slice(0, count).forEach(points => {
        g.lineWidth = width;
        g.beginPath();
        points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.stroke();
      });
      const crackAll = (g, width) => drawCracks(g, width);
      const map = paint((g) => {
        g.fillStyle = '#bdb8b6';
        g.fillRect(0, 0, s, s);
        g.filter = 'blur(1.4px)'; // soft, worn stone rather than sharp grit
        for (let i = 0; i < 40; i++) { // weathered patches and water stains
          const x = Math.random() * s, y = Math.random() * s, r = 10 + Math.random() * 40;
          const patch = g.createRadialGradient(x, y, 0, x, y, r);
          patch.addColorStop(0, Math.random() > 0.5 ? 'rgba(90,85,82,0.3)' : 'rgba(240,236,232,0.3)');
          patch.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = patch; g.fillRect(x - r, y - r, r * 2, r * 2);
        }
        speckle(g, s, ['#a19b98', '#d2cdca', '#8a8482', '#b4aeaa'], 1100, 2.2);
        for (let i = 0; i < 30; i++) { // lichen spots
          g.fillStyle = `rgba(${150 + Math.random() * 40},${160 + Math.random() * 40},${110},0.35)`;
          g.beginPath(); g.arc(Math.random() * s, Math.random() * s, 1 + Math.random() * 4, 0, 7); g.fill();
        }
        for (const [x, y, r] of chips) { // chipped spots
          g.fillStyle = 'rgba(70,64,62,0.5)';
          g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
          g.fillStyle = 'rgba(245,240,236,0.35)';
          g.beginPath(); g.arc(x - r * 0.25, y - r * 0.25, r * 0.6, 0, 7); g.fill();
        }
        g.filter = 'blur(0.8px)';
        g.strokeStyle = 'rgba(30,18,18,0.85)';
        crackAll(g, 2.4 * k);
        g.filter = 'none';
        g.lineWidth = 8 * k;
        g.strokeStyle = 'rgba(30,20,20,0.9)';
        g.strokeRect(2 * k, 2 * k, s - 4 * k, s - 4 * k);
        g.lineWidth = 1.5;
        g.strokeStyle = 'rgba(240,235,230,0.35)'; // worn light edge inside the frame
        g.strokeRect(7 * k, 7 * k, s - 14 * k, s - 14 * k);
      }, s);
      const bump = paint((g) => {
        g.fillStyle = '#909090'; g.fillRect(0, 0, s, s);
        g.filter = 'blur(2.5px)'; // gentle hollows, no needle-sharp bumps
        speckle(g, s, ['#7c7c7c', '#a4a4a4', '#888888'], 900, 4);
        for (const [x, y, r] of chips) { g.fillStyle = '#404040'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
        g.filter = 'blur(1.5px)';
        g.strokeStyle = '#303030';
        crackAll(g, 3 * k);
        g.filter = 'none';
      }, s);
      const glow = paint((g) => {
        g.fillStyle = '#1c1c1c';
        g.fillRect(0, 0, s, s);
        g.strokeStyle = '#ffffff';
        g.shadowColor = '#ffffff';
        g.shadowBlur = 8 * k;
        drawCracks(g, 2.5 * k, 3);
      }, s);
      // A cold moonlit rim around each block, so it stands out from the dark.
      const moonRim = material => {
        material.onBeforeCompile = shader => {
          shader.fragmentShader = shader.fragmentShader.replace('#include <output_fragment>', `
            float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.2);
            outgoingLight += vec3(0.42, 0.48, 0.65) * rim * 0.4 + diffuseColor.rgb * 0.06;
            #include <output_fragment>`);
        };
        material.customProgramCacheKey = () => 'moon-rim';
        return material;
      };
      return {
        geometry: roughCube(),
        pulse: { base: 0.55, swing: 0.3, rate: 2.2 },
        material: color => moonRim(new THREE.MeshPhongMaterial({
          color, map, bumpMap: bump, bumpScale: 0.22, shininess: 6, specular: 0x0c0c10,
          emissive: color, emissiveMap: glow, emissiveIntensity: 0.55,
        })),
      };
    },
  };

  // How sharp each floor picture is drawn, in pixels.
  const FLOOR_SIZE = { forest: 512, cartoon: 512, neon: 256, nightmare: 256 };

  // One floor tile; it repeats once per square of the grid.
  const FLOORS = {
    cartoon: (g, s) => { // a glazed biscuit tile: bevelled edge, crumbs, sugar crystals, sprinkles
      const k = s / 256, r = Math.random;
      g.fillStyle = '#ffeec4'; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 40; i++) { // baked, uneven color
        const x = r() * s, y = r() * s, rad = (10 + r() * 40) * k;
        const b = g.createRadialGradient(x, y, 0, x, y, rad);
        b.addColorStop(0, r() > 0.5 ? 'rgba(235,190,120,0.35)' : 'rgba(255,250,225,0.45)');
        b.addColorStop(1, 'rgba(255,240,200,0)');
        g.fillStyle = b; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
      for (let i = 0; i < 1600; i++) { // tiny pores in the biscuit
        g.fillStyle = r() > 0.5 ? 'rgba(210,160,90,0.35)' : 'rgba(255,255,240,0.5)';
        g.beginPath(); g.arc(r() * s, r() * s, (0.4 + r() * 1.2) * k, 0, 7); g.fill();
      }
      // bevelled rim: light on the top-left, darker on the bottom-right
      g.lineWidth = 6 * k;
      g.strokeStyle = 'rgba(255,255,245,0.85)';
      g.beginPath(); g.moveTo(3 * k, s - 3 * k); g.lineTo(3 * k, 3 * k); g.lineTo(s - 3 * k, 3 * k); g.stroke();
      g.strokeStyle = 'rgba(200,140,70,0.6)';
      g.beginPath(); g.moveTo(s - 3 * k, 3 * k); g.lineTo(s - 3 * k, s - 3 * k); g.lineTo(3 * k, s - 3 * k); g.stroke();
      g.strokeStyle = 'rgba(190,130,60,0.35)'; g.lineWidth = 1.5 * k;
      g.strokeRect(10 * k, 10 * k, s - 20 * k, s - 20 * k);
      for (const [x, y] of [[22, 22], [234, 22], [22, 234], [234, 234], [128, 22], [22, 128], [234, 128], [128, 234]]) {
        g.fillStyle = 'rgba(180,120,55,0.45)'; // docking holes, like on a real biscuit
        g.beginPath(); g.arc(x * k, y * k, 3 * k, 0, 7); g.fill();
        g.fillStyle = 'rgba(255,250,230,0.7)';
        g.beginPath(); g.arc(x * k - 0.8 * k, y * k - 0.8 * k, 1.4 * k, 0, 7); g.fill();
      }
      // a glossy sugar-glaze dot in the middle
      const glaze = g.createRadialGradient(s * 0.45, s * 0.43, 4 * k, s / 2, s / 2, s * 0.25);
      glaze.addColorStop(0, '#fff8d8'); glaze.addColorStop(0.65, '#ffe28a'); glaze.addColorStop(1, '#f0bf55');
      g.fillStyle = 'rgba(190,130,50,0.35)';
      g.beginPath(); g.arc(s / 2 + 2 * k, s / 2 + 3 * k, s * 0.235, 0, 7); g.fill();
      g.fillStyle = glaze; g.beginPath(); g.arc(s / 2, s / 2, s * 0.23, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.beginPath(); g.ellipse(s * 0.43, s * 0.41, s * 0.065, s * 0.035, -0.6, 0, 7); g.fill();
      g.beginPath(); g.arc(s * 0.55, s * 0.37, s * 0.012, 0, 7); g.fill();
      for (let i = 0; i < 60; i++) { // sugar crystals sparkling on the glaze
        const a = r() * 7, d = r() * s * 0.2;
        g.fillStyle = `rgba(255,255,255,${0.4 + r() * 0.6})`;
        g.fillRect(s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, 1.5 * k, 1.5 * k);
      }
      const colors = ['#ff6b8b', '#6bc6ff', '#8ee86b', '#ffb84a', '#c08bff', '#ffffff'];
      g.lineCap = 'round';
      for (let i = 0; i < 16; i++) { // sprinkles, each with a little shine
        const a = r() * 7, d = s * (0.29 + r() * 0.15), t = r() * 7;
        const x = s / 2 + Math.cos(a) * d, y = s / 2 + Math.sin(a) * d, dx = Math.cos(t) * 8 * k, dy = Math.sin(t) * 8 * k;
        g.strokeStyle = 'rgba(150,100,40,0.35)'; g.lineWidth = 4.5 * k;
        g.beginPath(); g.moveTo(x + k, y + 1.5 * k); g.lineTo(x + dx + k, y + dy + 1.5 * k); g.stroke();
        g.strokeStyle = colors[i % colors.length]; g.lineWidth = 4 * k;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + dx, y + dy); g.stroke();
        g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 1.2 * k;
        g.beginPath(); g.moveTo(x - k, y - k); g.lineTo(x + dx * 0.6 - k, y + dy * 0.6 - k); g.stroke();
      }
      for (let i = 0; i < 25; i++) { // crumbs
        const x = r() * s, y = r() * s, c = (1 + r() * 2.5) * k;
        g.fillStyle = 'rgba(160,105,45,0.4)'; g.beginPath(); g.arc(x + 0.6 * k, y + 0.8 * k, c, 0, 7); g.fill();
        g.fillStyle = '#e8b870'; g.beginPath(); g.arc(x, y, c, 0, 7); g.fill();
      }
    },
    neon: (g, s) => { // dark glass tile with a circuit and a glowing core
      g.fillStyle = '#0d0b2b'; g.fillRect(0, 0, s, s);
      const sheen = g.createLinearGradient(0, 0, s, s);
      sheen.addColorStop(0, 'rgba(120,80,255,0.12)'); sheen.addColorStop(0.5, 'rgba(0,0,0,0)'); sheen.addColorStop(1, 'rgba(255,40,200,0.08)');
      g.fillStyle = sheen; g.fillRect(0, 0, s, s);
      g.strokeStyle = '#4a2c8f'; g.lineWidth = 8; g.strokeRect(14, 14, s - 28, s - 28);
      g.strokeStyle = 'rgba(176,38,255,0.45)'; g.lineWidth = 2; g.strokeRect(24, 24, s - 48, s - 48);
      g.strokeStyle = 'rgba(80,200,255,0.35)'; g.lineWidth = 2;
      g.beginPath();
      g.moveTo(24, s * 0.35); g.lineTo(s * 0.3, s * 0.35); g.lineTo(s * 0.4, s * 0.45);
      g.moveTo(s - 24, s * 0.7); g.lineTo(s * 0.65, s * 0.7); g.lineTo(s * 0.58, s * 0.6);
      g.stroke();
      for (const [x, y] of [[s * 0.4, s * 0.45], [s * 0.58, s * 0.6]]) {
        g.fillStyle = '#50c8ff'; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill();
      }
      g.shadowColor = '#d060ff'; g.shadowBlur = 14;
      g.fillStyle = '#e080ff'; g.beginPath(); g.arc(s / 2, s / 2, 7, 0, 7); g.fill();
      g.shadowBlur = 0;
    },
    forest: (g, s) => { // packed soil with pebbles, pine needles and little leaves
      g.fillStyle = '#76583a'; g.fillRect(0, 0, s, s);
      const r = Math.random;
      for (let i = 0; i < 60; i++) { // soft darker and lighter patches
        const x = r() * s, y = r() * s, rad = s * (0.05 + r() * 0.12);
        const patch = g.createRadialGradient(x, y, 0, x, y, rad);
        patch.addColorStop(0, r() > 0.5 ? 'rgba(60,42,24,0.35)' : 'rgba(150,118,80,0.25)');
        patch.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = patch; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
      speckle(g, s, ['#5c4128', '#92704a', '#4f3a22', '#a08060'], 2600, 2.2);
      for (let i = 0; i < 70; i++) { // pebbles with a light top and a shadow
        const x = r() * s, y = r() * s, w = 2 + r() * 6, h = w * (0.6 + r() * 0.3);
        g.fillStyle = 'rgba(30,20,10,0.45)';
        g.beginPath(); g.ellipse(x + 1.5, y + 1.5, w, h, 0, 0, 7); g.fill();
        g.fillStyle = ['#9a8f80', '#7d7468', '#b0a594'][i % 3];
        g.beginPath(); g.ellipse(x, y, w, h, r() * 3, 0, 7); g.fill();
        g.fillStyle = 'rgba(255,255,240,0.25)';
        g.beginPath(); g.ellipse(x - w * 0.3, y - h * 0.3, w * 0.4, h * 0.3, 0, 0, 7); g.fill();
      }
      g.lineCap = 'round';
      for (let i = 0; i < 260; i++) { // pine needles
        const x = r() * s, y = r() * s, a = r() * 7, l = 6 + r() * 10;
        g.strokeStyle = r() > 0.4 ? 'rgba(150,100,50,0.8)' : 'rgba(90,60,30,0.8)';
        g.lineWidth = 1;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
      }
      for (let i = 0; i < 24; i++) { // fallen leaves
        const x = r() * s, y = r() * s, a = r() * 7;
        g.save(); g.translate(x, y); g.rotate(a);
        g.fillStyle = ['#c8782a', '#a85a20', '#d8a040', '#7a8a30'][i % 4];
        g.beginPath(); g.ellipse(0, 0, 7, 3.5, 0, 0, 7); g.fill();
        g.strokeStyle = 'rgba(80,40,10,0.6)'; g.lineWidth = 0.8;
        g.beginPath(); g.moveTo(-7, 0); g.lineTo(7, 0); g.stroke();
        g.restore();
      }
      for (let i = 0; i < 40; i++) { // tiny moss tufts
        g.fillStyle = `rgba(${90 + r() * 40},${130 + r() * 50},50,0.7)`;
        g.beginPath(); g.arc(r() * s, r() * s, 1.5 + r() * 3, 0, 7); g.fill();
      }
    },
    nightmare: (g, s) => { // old flagstone, damp, with moss in the seams and a red crack
      g.fillStyle = '#3a2528'; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 30; i++) {
        const x = Math.random() * s, y = Math.random() * s, r = 15 + Math.random() * 40;
        const patch = g.createRadialGradient(x, y, 0, x, y, r);
        patch.addColorStop(0, Math.random() > 0.5 ? 'rgba(20,10,12,0.4)' : 'rgba(110,80,84,0.25)');
        patch.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = patch; g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      speckle(g, s, ['#241416', '#52363a', '#1a0d0f', '#5e4448'], 1400, 2.2);
      g.strokeStyle = '#140808'; g.lineWidth = 6; g.strokeRect(0, 0, s, s); // seams
      for (let i = 0; i < 120; i++) { // moss in the seams
        const side = i % 4, t = Math.random() * s;
        const [x, y] = side === 0 ? [t, 3] : side === 1 ? [t, s - 3] : side === 2 ? [3, t] : [s - 3, t];
        g.fillStyle = `rgba(${50 + Math.random() * 30},${70 + Math.random() * 40},40,0.6)`;
        g.beginPath(); g.arc(x, y, 1 + Math.random() * 3, 0, 7); g.fill();
      }
      g.strokeStyle = '#a01218'; g.lineWidth = 3; crack(g, s / 2, s / 2, 7, 3);
      g.fillStyle = 'rgba(140,160,200,0.12)'; // a wet sheen
      g.beginPath(); g.ellipse(s * 0.35, s * 0.6, s * 0.2, s * 0.08, 0.4, 0, 7); g.fill();
    },
  };

  return {
    create: key => LOOKS[key](),
    floorTexture(key, repeat) {
      const texture = paint(FLOORS[key], FLOOR_SIZE[key] || 128);
      texture.anisotropy = 8;
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(repeat, repeat);
      return texture;
    },
    paint,
    speckle,
    crack,
  };
})();
