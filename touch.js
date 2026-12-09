// Touch controls for phones and tablets. They call the same Actions as the mouse and keyboard.
//
//   Drag one finger   move the block, one square per short stretch (your finger never covers it)
//   Quick tap         next position
//   Quick flick       tip the block that way
//   Swipe down        in the top half of the screen: drop it fast
//   Two fingers       turn the camera
//   Buttons           previous / next position, spin flat, and hold to fall faster

const Touch = (() => {
  const IS_TOUCH = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  if (IS_TOUCH) document.body.classList.add('touch');

  const TAP_PIXELS = 12;    // moved less than this: a tap
  const FLICK_PIXELS = 30;  // moved at least this, quickly: a flick
  const QUICK = 170;        // milliseconds: a tap or flick is over before this
  const STEP_PIXELS = 34;   // finger travel for one square
  const SWIPE_PIXELS = 45;  // a downward swipe this long drops the block

  const area = renderer.domElement;
  let finger = null;        // the one finger moving the block
  let pair = null;          // two fingers turning the camera: their last middle point

  const middle = touches => ({
    x: (touches[0].clientX + touches[1].clientX) / 2,
    y: (touches[0].clientY + touches[1].clientY) / 2,
  });

  area.addEventListener('touchstart', event => {
    event.preventDefault();
    if (event.touches.length >= 2) {   // a second finger: switch to turning the camera
      finger = null;
      pair = middle(event.touches);
      return;
    }
    const t = event.touches[0];
    finger = { id: t.identifier, startX: t.clientX, startY: t.clientY, x: t.clientX, y: t.clientY,
               since: performance.now(), dragging: false,
               top: t.clientY < window.innerHeight / 2 };  // swipes down here drop the block
  }, { passive: false });

  area.addEventListener('touchmove', event => {
    event.preventDefault();
    if (pair && event.touches.length >= 2) {
      const now = middle(event.touches);
      Actions.turnCamera((now.x - pair.x) * 1.4, (now.y - pair.y) * 1.4);
      pair = now;
      return;
    }
    if (!finger) return;
    const t = [...event.touches].find(e => e.identifier === finger.id);
    if (!t) return;
    if (finger.done) return;
    // A swipe down in the top half drops the block fast, until it lands.
    const down = t.clientY - finger.startY, side = Math.abs(t.clientX - finger.startX);
    if (finger.top && !finger.dragging && down > SWIPE_PIXELS && down > side * 2 &&
        performance.now() - finger.since < 350) {
      Actions.fallFast(true);
      finger.done = true;
      return;
    }
    // Wait a moment before moving, so a quick flick doesn't drag the block along.
    if (!finger.dragging && performance.now() - finger.since < (finger.top ? QUICK + 80 : QUICK)) return;
    if (!finger.dragging) {
      finger.dragging = true;
      finger.x = finger.startX;
      finger.y = finger.startY;
    }
    while (t.clientX - finger.x > STEP_PIXELS) { Actions.step(1, 0); finger.x += STEP_PIXELS; }
    while (finger.x - t.clientX > STEP_PIXELS) { Actions.step(-1, 0); finger.x -= STEP_PIXELS; }
    while (finger.y - t.clientY > STEP_PIXELS) { Actions.step(0, 1); finger.y -= STEP_PIXELS; }  // up = away
    while (t.clientY - finger.y > STEP_PIXELS) { Actions.step(0, -1); finger.y += STEP_PIXELS; }
  }, { passive: false });

  function release(event) {
    event.preventDefault();
    if (pair) {
      if (event.touches.length < 2) pair = null;
      return;
    }
    if (!finger) return;
    const t = [...event.changedTouches].find(e => e.identifier === finger.id);
    if (!t) return;
    if (finger.done) { finger = null; return; }
    const dx = t.clientX - finger.startX, dy = t.clientY - finger.startY;
    const quick = performance.now() - finger.since < QUICK + 80;
    if (!finger.dragging && quick) {
      const distance = Math.hypot(dx, dy);
      if (distance < TAP_PIXELS) Actions.nextPosition();
      else if (distance >= FLICK_PIXELS) {
        if (Math.abs(dx) > Math.abs(dy)) Actions.tipSideways(Math.sign(dx));
        else Actions.tipForward(Math.sign(dy));
      }
    }
    finger = null;
  }
  area.addEventListener('touchend', release, { passive: false });
  area.addEventListener('touchcancel', release, { passive: false });

  // ---------- The buttons ----------

  const press = (id, action) => {
    const button = document.getElementById(id);
    button.addEventListener('pointerdown', event => {
      event.preventDefault();
      action();
      button.classList.add('pressed');
    });
    const up = () => button.classList.remove('pressed');
    button.addEventListener('pointerup', up);
    button.addEventListener('pointerleave', up);
    button.addEventListener('pointercancel', up);
  };
  press('touch-previous', () => Actions.previousPosition());
  press('touch-next', () => Actions.nextPosition());
  press('touch-spin', () => Actions.spinFlat(1));

  const drop = document.getElementById('touch-drop');
  drop.addEventListener('pointerdown', event => {
    event.preventDefault();
    try { drop.setPointerCapture(event.pointerId); } catch { /* keep going without it */ }
    drop.classList.add('pressed');
    Actions.fallFast(true);
  });
  const letGo = () => { drop.classList.remove('pressed'); Actions.fallFast(false); };
  drop.addEventListener('pointerup', letGo);
  drop.addEventListener('pointercancel', letGo);
  drop.addEventListener('lostpointercapture', letGo);

  // The buttons take room at the bottom, so frame the pit again.
  if (IS_TOUCH) placeCamera();

  return { IS_TOUCH };
})();
