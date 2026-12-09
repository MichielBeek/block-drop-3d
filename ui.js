// Settings menu and game-over screen.
//
// Menu extras: theme cards, grid-size chips, the speed slider fill and the game-over card.
// The game itself still reads the hidden lists (theme-select, size-select); these set them.

const UI = (() => {
  const themeCards = document.getElementById('theme-cards');
  const sizeChips = document.getElementById('size-chips');
  const graphicsChips = document.getElementById('graphics-chips');

  function choose(list, value) {
    if (list.value === value) return;
    list.value = value;
    list.dispatchEvent(new Event('change'));
  }

  function markChosen() {
    for (const card of themeCards.children) card.classList.toggle('active', card.dataset.key === themeSelect.value);
    for (const chip of sizeChips.children) chip.classList.toggle('active', chip.dataset.size === sizeSelect.value);
    for (const chip of graphicsChips.children) chip.classList.toggle('active', chip.dataset.level === graphicsLevel);
  }

  // Graphics: rebuild the current world with the new setting.
  Object.entries(GRAPHICS).forEach(([level, g]) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip';
    chip.dataset.level = level;
    chip.textContent = g.name;
    chip.addEventListener('click', () => {
      if (level === graphicsLevel) return;
      chooseGraphics(level);
      applyTheme(themeSelect.value);
      markChosen();
    });
    graphicsChips.appendChild(chip);
  });

  Object.entries(THEMES).forEach(([key, t]) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'theme-card';
    card.dataset.key = key;
    // A small picture of the world; the color gradient shows while it loads.
    card.innerHTML = `<span class="swatch" style="background:${t.ui.swatch}"><img src="thumbs/${key}.jpg" alt="" loading="lazy"></span>${t.name}`;
    card.addEventListener('click', () => {
      choose(themeSelect, key);
      markChosen();
    });
    themeCards.appendChild(card);
  });

  [...sizeSelect.options].forEach(option => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip';
    chip.dataset.size = option.value;
    chip.textContent = `${option.value} × ${option.value}`;
    chip.addEventListener('click', () => {
      choose(sizeSelect, option.value);
      markChosen();
    });
    sizeChips.appendChild(chip);
  });
  markChosen();

  // The colored part of the speed slider.
  const fillSpeed = () => speedSlider.style.setProperty('--fill', `${(speedSlider.value - 1) / 9 * 100}%`);
  speedSlider.addEventListener('input', fillSpeed);
  fillSpeed();

  // ---------- Game over ----------

  const BEST_KEY = 'block-drop-3d-best';
  const readBest = () => { try { return Number(localStorage.getItem(BEST_KEY)) || 0; } catch { return 0; } };
  const saveBest = value => { try { localStorage.setItem(BEST_KEY, value); } catch { /* private mode */ } };
  const format = value => value.toLocaleString('en-US');

  function gameOver(final) {
    let best = readBest();
    const isBest = final > best;
    if (isBest) {
      best = final;
      saveBest(best);
    }
    document.getElementById('best-score').textContent = format(best);
    document.getElementById('final-lines').textContent = format(cleared);
    document.getElementById('final-level').textContent = level;
    document.getElementById('final-time').textContent = document.getElementById('time').textContent;
    document.getElementById('new-best').classList.toggle('hidden', !isBest);

    const stars = final >= 10000 ? 3 : final >= 2500 ? 2 : final > 0 ? 1 : 0;
    document.querySelectorAll('#stars svg').forEach((star, i) => {
      star.classList.toggle('lit', i < stars);
      star.style.animationDelay = `${0.35 + i * 0.22}s`;
    });

    const number = document.getElementById('final-score');
    const start = performance.now();
    const tick = now => {
      const part = Math.min(1, (now - start) / 900);
      number.textContent = format(Math.round(final * (1 - Math.pow(1 - part, 3))));
      if (part < 1) requestAnimationFrame(tick);
    };
    number.textContent = '0';
    requestAnimationFrame(tick);
  }

  return { gameOver };
})();

// The fonts change the size of the score panel, so frame the pit again once they arrive.
if (document.fonts) document.fonts.ready.then(() => placeCamera());
