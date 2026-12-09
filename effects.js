// Particles, light beams and screen shake.
//
// Game effects: particles, light beams, screen shake and floating text.
// Each theme chooses its particle shape and colors in themes.js ("fx").

const FX = (() => {
  const group = new THREE.Group();
  scene.add(group);

  const items = []; // everything that is currently animating
  let shake = 0;

  // Particle pictures, drawn in code so there is nothing to download.
  const textures = {};
  function texture(shape) {
    if (textures[shape]) return textures[shape];
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    if (shape === 'square') {
      g.fillRect(14, 20, 36, 24);
    } else if (shape === 'leaf') {
      g.beginPath();
      g.moveTo(6, 32);
      g.quadraticCurveTo(32, 4, 58, 32);
      g.quadraticCurveTo(32, 60, 6, 32);
      g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.35)';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(8, 32);
      g.lineTo(56, 32);
      g.stroke();
    } else if (shape === 'star') { // a four-pointed twinkle
      g.beginPath();
      g.moveTo(32, 2);
      g.quadraticCurveTo(36, 28, 62, 32);
      g.quadraticCurveTo(36, 36, 32, 62);
      g.quadraticCurveTo(28, 36, 2, 32);
      g.quadraticCurveTo(28, 28, 32, 2);
      g.fill();
    } else { // 'glow': a soft round dot
      const fade = g.createRadialGradient(32, 32, 2, 32, 32, 31);
      fade.addColorStop(0, 'rgba(255,255,255,1)');
      fade.addColorStop(0.35, 'rgba(255,255,255,0.8)');
      fade.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = fade;
      g.fillRect(0, 0, 64, 64);
    }
    textures[shape] = new THREE.CanvasTexture(c);
    return textures[shape];
  }

  function add(object, life, update) {
    group.add(object);
    items.push({ object, life, age: 0, update });
  }

  function particle({ at, velocity, color, shape = 'glow', scale = 0.3,
                      life = 0.8, gravity = 9, drag = 0.5, additive = false }) {
    if (items.length > 700) return;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: texture(shape), color, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    }));
    sprite.position.copy(at);
    sprite.scale.set(scale, scale, 1);
    sprite.material.rotation = Math.random() * Math.PI * 2;
    const spin = (Math.random() - 0.5) * 10;
    add(sprite, life * (0.7 + Math.random() * 0.6), (item, dt, t) => {
      velocity.y -= gravity * dt;
      velocity.multiplyScalar(Math.max(0, 1 - drag * dt));
      sprite.position.addScaledVector(velocity, dt);
      sprite.material.rotation += spin * dt;
      sprite.material.opacity = Math.min(1, (1 - t) * 2.5);
    });
  }

  const random = spread => (Math.random() - 0.5) * 2 * spread;
  const pick = list => list[Math.floor(Math.random() * list.length)];

  // A glowing box that grows and fades: used for flashes, beams and drop trails.
  function glowBox(sizeVector, at, color, life, grow, opacity = 0.9) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(sizeVector.x, sizeVector.y, sizeVector.z),
      new THREE.MeshBasicMaterial({
        color, transparent: true, opacity,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
    mesh.position.copy(at);
    add(mesh, life, (item, dt, t) => {
      mesh.scale.set(1 + grow.x * t, 1 + grow.y * t, 1 + grow.z * t);
      mesh.material.opacity = opacity * (1 - t);
    });
  }

  // A flat ring that spreads out over the pit, like a shockwave.
  function shockwave(at, color, reach) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 64), new THREE.MeshBasicMaterial({
      color, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(at);
    add(ring, 0.6, (item, dt, t) => {
      ring.scale.setScalar(0.5 + reach * (1 - Math.pow(1 - t, 3)));
      ring.material.opacity = 0.9 * (1 - t);
    });
  }

  // Text that floats up from a spot in the pit.
  function popup(text, at, className) {
    const element = document.createElement('div');
    element.className = className;
    element.textContent = text;
    if (at) {
      const p = at.clone().project(camera);
      element.style.left = `${(p.x + 1) / 2 * stage.clientWidth}px`;
      element.style.top = `${(1 - p.y) / 2 * stage.clientHeight}px`;
    }
    element.addEventListener('animationend', () => element.remove());
    stage.appendChild(element);
  }

  return {
    particle,

    // Speed lines behind a fast-falling block. strength: 0 to 1.
    streak(cubes, strength) {
      const top = new Map(); // highest cube per column
      for (const c of cubes) {
        const key = `${c.x},${c.y}`;
        if (!top.has(key) || c.z > top.get(key).z) top.set(key, c);
      }
      for (const c of top.values()) {
        const at = toWorld(c.x, c.y, c.z);
        at.y += 1.4;
        glowBox(new THREE.Vector3(0.6, 2 * strength, 0.6), at, theme.blocks[c.type], 0.14,
                new THREE.Vector3(-0.8, 0.4, -0.8), 0.45 * strength);
      }
    },

    // A block landed. dropped > 0 means it was a Space-bar drop.
    land(cubes, dropped) {
      const bottom = new Map(); // lowest cube per column
      for (const c of cubes) {
        const key = `${c.x},${c.y}`;
        if (!bottom.has(key) || c.z < bottom.get(key).z) bottom.set(key, c);
      }
      for (const c of bottom.values()) {
        const base = toWorld(c.x, c.y, c.z);
        base.y -= 0.45;
        const count = dropped ? 9 : 4;
        for (let i = 0; i < count; i++) {
          const angle = Math.random() * Math.PI * 2;
          const push = 1.2 + Math.random() * (dropped ? 2.5 : 1);
          particle({
            at: base.clone().add(new THREE.Vector3(random(0.4), 0, random(0.4))),
            velocity: new THREE.Vector3(Math.cos(angle) * push, Math.random() * 1.5, Math.sin(angle) * push),
            color: theme.fx.dust, scale: 0.45, life: 0.55, gravity: 1, drag: 3,
          });
        }
        if (dropped > 1) {
          const height = Math.min(dropped, HEIGHT);
          glowBox(new THREE.Vector3(0.5, height, 0.5),
                  toWorld(c.x, c.y, c.z).add(new THREE.Vector3(0, height / 2, 0)),
                  theme.blocks[c.type], 0.28, new THREE.Vector3(-0.9, 0, -0.9), 0.55);
        }
      }
      if (dropped) shake = Math.min(1, 0.25 + dropped * 0.05);
    },

    // Lines were cleared. Gets the result from clearFullLines() in game.js.
    clear({ lines, points, combo, removed, beams }) {
      const style = theme.fx;
      const middle = new THREE.Vector3();
      for (const cube of removed) {
        const at = toWorld(cube.x, cube.y, cube.z);
        middle.add(at);
        glowBox(new THREE.Vector3(0.96, 0.96, 0.96), at, 0xffffff, 0.3,
                new THREE.Vector3(0.5, 0.5, 0.5));
        for (let i = 0; i < 14; i++) {
          particle({
            at: at.clone(),
            velocity: new THREE.Vector3(random(4), random(2) + 3.5, random(4)),
            color: style.colors ? pick(style.colors) : theme.blocks[cube.type],
            shape: style.shape, scale: style.scale, life: style.life,
            gravity: style.gravity, drag: style.drag, additive: style.additive,
          });
        }
      }
      for (const [from, to] of beams) {
        const a = toWorld(...from), b = toWorld(...to);
        const alongX = Math.abs(a.x - b.x) > 0;
        glowBox(new THREE.Vector3(alongX ? size + 0.6 : 0.2, 0.2, alongX ? 0.2 : size + 0.6),
                a.add(b).multiplyScalar(0.5), style.beam, 0.55,
                new THREE.Vector3(alongX ? 0.3 : 1.4, 1.4, alongX ? 1.4 : 0.3), 0.65);
      }
      // twinkling stars along each cleared line
      for (const [from, to] of beams) {
        const a = toWorld(...from), b = toWorld(...to);
        for (let i = 0; i < 10; i++) {
          particle({
            at: a.clone().lerp(b, Math.random()).add(new THREE.Vector3(random(0.3), random(0.3), random(0.3))),
            velocity: new THREE.Vector3(random(1.5), 2 + Math.random() * 2.5, random(1.5)),
            color: pick([0xffffff, 0xfff3a0, style.beam]), shape: 'star', scale: 0.55,
            life: 0.9, gravity: 1.5, drag: 1.5, additive: true,
          });
        }
      }
      middle.divideScalar(removed.length);
      shockwave(middle, style.beam, size * 0.9 + lines);

      // every jelly cube left in the stack wobbles, starting nearest the clear
      for (const cube of stackGroup.children) {
        if (!cube.userData.jelly) continue;
        const distance = cube.position.distanceTo(middle);
        Jelly.kick(cube.userData.jelly, 3.5 / (1 + distance * 0.15), distance * 0.02);
      }

      if (lines > 1 || combo > 1) {
        const flash = document.getElementById('flash');
        flash.classList.remove('go');
        void flash.offsetWidth; // restarts the animation
        flash.classList.add('go');
      }

      shake = Math.min(1.2, 0.35 + lines * 0.2);
      popup(`+${points.toLocaleString('en-US')}`, middle, 'popup');
      if (lines > 1) {
        popup(lines === 2 ? 'DOUBLE!' : lines === 3 ? 'TRIPLE!' : `MEGA x${lines}!`, null, 'banner');
      }
      if (combo > 1) {
        popup(`COMBO x${combo}!`, null, 'banner combo-banner');
        shake = Math.min(1.5, shake + combo * 0.1);
      }
    },

    // A big banner and a ring of sparks when the level goes up.
    levelUp(level) {
      popup(`LEVEL ${level}!`, null, 'banner level-banner');
      const middle = new THREE.Vector3(0, 0.2, 0);
      shockwave(middle, 0x9fe8ff, size * 0.9);
      shake = Math.max(shake, 0.4);
    },

    reset() {
      items.forEach(({ object }) => {
        group.remove(object);
        object.material.dispose();
        if (object.isMesh) object.geometry.dispose();
      });
      items.length = 0;
      shake = 0;
      stage.querySelectorAll('.popup, .banner').forEach(e => e.remove());
    },

    update(dt) {
      for (let i = items.length - 1; i >= 0; i--) {
        const item = items[i];
        item.age += dt;
        if (item.age >= item.life) {
          group.remove(item.object);
          item.object.material.dispose();
          if (item.object.isMesh) item.object.geometry.dispose();
          items.splice(i, 1);
        } else {
          item.update(item, dt, item.age / item.life);
        }
      }
      shake = Math.max(0, shake - dt * 3);
      const jolt = shake * shake * 9;
      renderer.domElement.style.transform =
        jolt > 0.1 ? `translate(${random(jolt)}px, ${random(jolt)}px)` : '';
    },
  };
})();
