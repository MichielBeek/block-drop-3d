// Makes the blocks squish and wobble.
//
// Squishiness. A "spring" holds how squashed something is and how fast that changes:
// give it a kick and it wobbles back and forth until it comes to rest.

const Jelly = (() => {
  const STIFF = 420;  // higher = faster wobble
  const DAMPING = 9;  // higher = stops wobbling sooner

  const spring = () => ({ value: 0, velocity: 0, delay: 0, waiting: 0 });

  // Kick a spring, now or after a delay (so a hit can ripple through the stack).
  function kick(s, strength, delay = 0) {
    if (delay > 0) {
      s.delay = delay;
      s.waiting = strength;
    } else {
      s.velocity += strength;
    }
  }

  // Move a spring along by dt seconds, pulling it toward "target".
  function step(s, dt, target = 0) {
    if (s.delay > 0) {
      s.delay -= dt;
      if (s.delay <= 0) s.velocity += s.waiting;
    }
    // Small steps keep the wobble stable even when the screen stutters.
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 240) {
      const h = Math.min(left, 1 / 240);
      s.velocity += (-STIFF * (s.value - target) - DAMPING * s.velocity) * h;
      s.value += s.velocity * h;
    }
  }

  const shear = new THREE.Matrix4(), scale = new THREE.Matrix4(), turn = new THREE.Matrix4();

  // Writes a squashed and leaning shape into "matrix".
  // squash > 0 is flat and wide, < 0 is tall and thin. The bottom stays where it is.
  function shape(matrix, position, squash, leanX, leanZ, halfHeight, quaternion) {
    const s = Math.max(-0.4, Math.min(0.45, squash));
    matrix.makeTranslation(position.x, position.y - s * halfHeight, position.z);
    shear.makeShear(0, 0, leanX, leanZ, 0, 0); // the top slides, the bottom follows
    scale.makeScale(1 + s * 0.7, 1 - s, 1 + s * 0.7);
    matrix.multiply(shear).multiply(scale);
    if (quaternion) matrix.multiply(turn.makeRotationFromQuaternion(quaternion));
    return matrix;
  }

  return { spring, kick, step, shape };
})();
