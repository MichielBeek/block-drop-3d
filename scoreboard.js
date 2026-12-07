// The big arcade score: chunky pixel digits drawn in code.

const Scoreboard = (() => {
  // Each digit is 5 dots wide and 7 high; 1 means lit.
  const DIGITS = [
    '01110 10001 10011 10101 11001 10001 01110',
    '00100 01100 00100 00100 00100 00100 01110',
    '01110 10001 00001 00010 00100 01000 11111',
    '11111 00010 00100 00010 00001 10001 01110',
    '00010 00110 01010 10010 11111 00010 00010',
    '11111 10000 11110 00001 00001 10001 01110',
    '00110 01000 10000 11110 10001 10001 01110',
    '11111 00001 00010 00100 01000 01000 01000',
    '01110 10001 10001 01110 10001 10001 01110',
    '01110 10001 10001 01111 00001 00010 01100',
  ].map(digit => digit.split(' '));

  const DOT = 6;      // size of one dot in picture pixels
  const PLACES = 6;   // digits shown, with leading zeros
  const canvas = document.getElementById('score-board');
  canvas.width = PLACES * DOT * 6 - DOT;
  canvas.height = DOT * 7;
  const g = canvas.getContext('2d');

  let shown = 0, target = 0, counting = false;

  function draw() {
    g.clearRect(0, 0, canvas.width, canvas.height);
    const text = String(shown).padStart(PLACES, '0').slice(-PLACES);
    const leading = PLACES - String(shown).length;
    [...text].forEach((character, place) => {
      DIGITS[character].forEach((row, y) => {
        [...row].forEach((bit, x) => {
          if (bit !== '1') return;
          // Leading zeros stay dim, like unlit lamps.
          g.fillStyle = place < leading ? '#4a3414' : y < 3 ? '#fff35c' : y < 5 ? '#ffc01f' : '#ff7a1f';
          g.fillRect((place * 6 + x) * DOT, y * DOT, DOT, DOT);
        });
      });
    });
  }

  // Counts up toward the new score in half a second instead of jumping to it.
  let from = 0, since = 0;
  function count(now) {
    const part = Math.max(0, Math.min(1, (now - since) / 500));
    shown = Math.round(from + (target - from) * part);
    draw();
    counting = shown < target;
    if (counting) requestAnimationFrame(count);
  }

  draw();

  return {
    set(value) {
      if (value === target) return;
      canvas.setAttribute('aria-label', `Score ${value}`);
      const gained = value > target;
      target = value;
      if (!gained) { // a new game starts again from zero at once
        shown = value;
        counting = false;
        draw();
        return;
      }
      canvas.parentElement.classList.remove('bump');
      void canvas.offsetWidth; // restarts the animation
      canvas.parentElement.classList.add('bump');
      from = shown;
      since = performance.now();
      if (!counting) {
        counting = true;
        requestAnimationFrame(count);
      }
    },
  };
})();
