// Animated score counter at the top.
//
// The big score at the top: counts up to the new value with a little bounce.

const Scoreboard = (() => {
  const number = document.getElementById('score');
  const card = document.getElementById('score-card');
  const format = value => value.toLocaleString('en-US');

  let shown = 0, target = 0, from = 0, since = 0, counting = false;

  // Counts up toward the new score in half a second instead of jumping to it.
  function count(now) {
    const part = Math.max(0, Math.min(1, (now - since) / 500));
    shown = Math.round(from + (target - from) * (1 - Math.pow(1 - part, 3)));
    number.textContent = format(shown);
    counting = shown < target;
    if (counting) requestAnimationFrame(count);
  }

  return {
    set(value) {
      if (value === target) return;
      const gained = value > target;
      target = value;
      if (!gained) { // a new game starts again from zero at once
        shown = value;
        counting = false;
        number.textContent = format(value);
        return;
      }
      card.classList.remove('bump');
      void card.offsetWidth; // restarts the animation
      card.classList.add('bump');
      from = shown;
      since = performance.now();
      if (!counting) {
        counting = true;
        requestAnimationFrame(count);
      }
    },
  };
})();
