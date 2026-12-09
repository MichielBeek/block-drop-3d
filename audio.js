// Music and sound effects.
//
// All sound is made in code with the browser's Web Audio system: no sound files.
// Each theme has its own instrument, notes, tempo and background atmosphere.

const Sound = (() => {
  // root: lowest note in Hz. scale and chords are in half steps above the root.
  const STYLES = {
    cartoon: { wave: 'triangle', root: 262, scale: [0, 2, 4, 7, 9], chords: [0, 5, 7, 5], tempo: 116 },
    neon:    { wave: 'sawtooth', root: 220, scale: [0, 3, 5, 7, 10], chords: [0, -4, 3, -2], tempo: 104 },
    forest:  { wave: 'sine',     root: 294, scale: [0, 2, 4, 7, 9], chords: [0, 5, -3, 7], tempo: 76 },
    nightmare: { wave: 'square', root: 147, scale: [0, 1, 3, 6, 7], chords: [0, 1, 0, -5], tempo: 62 },
  };

  let audio = null;   // created on the first click; browsers don't allow it earlier
  let master, effects, music, noiseBuffer, timer;
  let muted = false;
  let themeKey = 'cartoon';
  let step = 0, nextTime = 0;

  const style = () => STYLES[themeKey];
  const note = halfSteps => style().root * Math.pow(2, halfSteps / 12);
  const scaleNote = i => {
    const s = style().scale;
    return note(s[i % s.length] + 12 * Math.floor(i / s.length));
  };

  // One note. "to" makes the pitch slide.
  function tone({ freq, to, length = 0.15, wave = style().wave, volume = 0.2,
                  at = audio.currentTime, attack = 0.005, out = effects, lowpass }) {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, at);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, at + length);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    let source = osc;
    // Sawtooth and square waves are harsh, so soften them with a filter.
    if (lowpass || wave === 'sawtooth' || wave === 'square') {
      const filter = audio.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpass || 1800;
      osc.connect(filter);
      source = filter;
    }
    source.connect(gain).connect(out);
    osc.start(at);
    osc.stop(at + length + 0.05);
  }

  // A burst of hiss, filtered into a thud, a whoosh or wind.
  function noise({ length = 0.2, volume = 0.2, freq = 800, to, filter = 'lowpass',
                   at = audio.currentTime, attack = 0.005, out = effects }) {
    const source = audio.createBufferSource();
    const shape = audio.createBiquadFilter();
    const gain = audio.createGain();
    source.buffer = noiseBuffer;
    source.loop = true;
    shape.type = filter;
    shape.frequency.setValueAtTime(freq, at);
    if (to) shape.frequency.exponentialRampToValueAtTime(to, at + length);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(shape).connect(gain).connect(out);
    source.start(at, Math.random());
    source.stop(at + length + 0.05);
  }

  // Background music: called for every eighth note.
  function playStep(n, at) {
    const s = style();
    const beat = 60 / s.tempo;
    const chord = s.chords[Math.floor(n / 16) % s.chords.length];
    const play = options => tone({ at, out: music, ...options });
    const chance = p => Math.random() < p;

    if (n % 16 === 0) { // a soft chord underneath
      [0, 7, 12].forEach(interval => play({
        freq: note(chord + interval), wave: 'sine', length: beat * 8, volume: 0.07, attack: beat,
      }));
    }

    if (themeKey === 'cartoon') {
      if (n % 2 === 0) play({ freq: note(chord + (n % 4 ? 7 : 0) - 12), wave: 'triangle', length: 0.2, volume: 0.22 });
      if (chance(0.45)) play({ freq: scaleNote(5 + Math.floor(Math.random() * 5)), length: 0.18, volume: 0.09 });
    } else if (themeKey === 'neon') {
      const arp = [0, 7, 12, 15, 19, 15, 12, 7];
      play({ freq: note(chord + arp[n % 8]), length: 0.22, volume: 0.07, lowpass: 900 + 800 * Math.sin(n / 10) });
      if (n % 4 === 0) play({ freq: 130, to: 40, wave: 'sine', length: 0.2, volume: 0.35 });
      if (n % 8 === 0) play({ freq: note(chord - 24), length: beat * 3, volume: 0.14, lowpass: 400 });
      if (n % 4 === 2) noise({ at, out: music, length: 0.06, volume: 0.05, freq: 6000, filter: 'highpass' });
    } else if (themeKey === 'forest') {
      if (chance(0.22)) play({ freq: scaleNote(5 + Math.floor(Math.random() * 6)), length: 0.9, volume: 0.09 });
      if (n % 16 === 0) noise({ at, out: music, length: beat * 8, volume: 0.05, freq: 400, to: 900, attack: beat * 3 });
      if (chance(0.09)) { // a bird
        const pitch = 2200 + Math.random() * 1400;
        const calls = 2 + Math.floor(Math.random() * 3);
        for (let i = 0; i < calls; i++) {
          play({ at: at + i * 0.11, freq: pitch, to: pitch * 1.35, wave: 'sine', length: 0.08, volume: 0.05 });
        }
      }
    } else { // nightmare
      if (n % 8 === 0 || n % 8 === 1) { // heartbeat
        play({ freq: 75, to: 38, wave: 'sine', length: 0.22, volume: n % 8 ? 0.3 : 0.45 });
      }
      if (n % 16 === 0) play({ freq: note(chord - 12) * 1.01, wave: 'sawtooth', length: beat * 8, volume: 0.06, lowpass: 260, attack: beat * 2 });
      if (chance(0.07)) play({ freq: scaleNote(10 + Math.floor(Math.random() * 5)), to: scaleNote(9), wave: 'sine', length: 1.6, volume: 0.05, attack: 0.5 });
    }
  }

  // Schedules notes a little ahead of time, so they stay in rhythm.
  function schedule() {
    if (audio.state !== 'running') return;
    if (nextTime < audio.currentTime) nextTime = audio.currentTime + 0.05;
    while (nextTime < audio.currentTime + 0.3) {
      playStep(step++, nextTime);
      nextTime += 60 / style().tempo / 2;
    }
  }

  const ready = () => audio && !muted;

  document.addEventListener('visibilitychange', () => {
    if (!audio) return;
    if (document.hidden) audio.suspend(); else audio.resume();
  });

  // iPhones treat game sound like a ringtone: the silent switch mutes it, and the
  // sound can stop after a call or locking the screen. These three fixes undo that.
  function wakeIPhone() {
    // 1. Newer iPhones: say this is real playback, like music, not a ringtone.
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* older phone */ }
    // 2. Older iPhones: a silent, looping sound file does the same.
    const phone = navigator.maxTouchPoints > 0 && !navigator.audioSession;
    if (phone && !silence) {
      const rate = 8000, samples = rate / 2;
      const wav = new DataView(new ArrayBuffer(44 + samples * 2));
      const text = (at, word) => [...word].forEach((c, i) => wav.setUint8(at + i, c.charCodeAt(0)));
      text(0, 'RIFF'); wav.setUint32(4, 36 + samples * 2, true); text(8, 'WAVEfmt ');
      wav.setUint32(16, 16, true); wav.setUint16(20, 1, true); wav.setUint16(22, 1, true);
      wav.setUint32(24, rate, true); wav.setUint32(28, rate * 2, true);
      wav.setUint16(32, 2, true); wav.setUint16(34, 16, true);
      text(36, 'data'); wav.setUint32(40, samples * 2, true);
      silence = new Audio(URL.createObjectURL(new Blob([wav], { type: 'audio/wav' })));
      silence.loop = true;
      silence.setAttribute('playsinline', '');
    }
    if (silence) silence.play().catch(() => { /* tried again on the next touch */ });
    // 3. A tiny sound played right inside the tap unlocks the speaker.
    const blip = audio.createBufferSource();
    blip.buffer = audio.createBuffer(1, 1, audio.sampleRate);
    blip.connect(audio.destination);
    blip.start(0);
    audio.resume();
  }
  let silence = null;

  // Any touch or click wakes the sound again if the phone stopped it.
  for (const type of ['touchend', 'pointerdown', 'keydown']) {
    document.addEventListener(type, () => {
      if (audio && (audio.state !== 'running' || (silence && silence.paused))) wakeIPhone();
    }, true);
  }

  return {
    start() {
      if (!audio) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        audio = new AudioContext();
        master = audio.createGain();
        master.gain.value = muted ? 0 : 0.7;
        master.connect(audio.createDynamicsCompressor()).connect(audio.destination);
        // compressor above keeps many sounds at once from crackling
        effects = audio.createGain();
        effects.connect(master);
        music = audio.createGain();
        music.gain.value = 0.5;
        music.connect(master);
        noiseBuffer = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        timer = setInterval(schedule, 100);
      }
      wakeIPhone();
    },

    // Returns true when the sound is now off.
    toggle() {
      muted = !muted;
      if (audio) master.gain.value = muted ? 0 : 0.7;
      return muted;
    },

    setTheme(key) {
      themeKey = key;
      step = 0;
    },

    move() {
      if (ready()) tone({ freq: scaleNote(10), length: 0.05, volume: 0.06 });
    },

    rotate() {
      if (!ready()) return;
      tone({ freq: scaleNote(5), to: scaleNote(8), length: 0.1, volume: 0.14 });
      noise({ length: 0.1, volume: 0.05, freq: 1500, to: 4000, filter: 'bandpass' });
    },

    blocked() {
      if (ready()) tone({ freq: 110, to: 80, wave: 'square', length: 0.1, volume: 0.12, lowpass: 600 });
    },

    land(hard) {
      if (!ready()) return;
      tone({ freq: hard ? 160 : 120, to: 40, wave: 'sine', length: 0.2, volume: hard ? 0.5 : 0.3 });
      noise({ length: hard ? 0.25 : 0.1, volume: hard ? 0.3 : 0.12, freq: hard ? 900 : 500, to: 100 });
      if (themeKey === 'cartoon') { // a springy "boing" for the jelly
        tone({ freq: 190, to: 430, wave: 'sine', length: 0.12, volume: 0.18, at: audio.currentTime + 0.03 });
        tone({ freq: 380, to: 230, wave: 'sine', length: 0.16, volume: 0.12, at: audio.currentTime + 0.14 });
      }
    },

    // A rising whoosh when you start falling fast.
    rush() {
      if (ready()) noise({ length: 0.6, volume: 0.09, freq: 300, to: 3500, filter: 'bandpass', attack: 0.3 });
    },

    // A soft click when a block settles for good.
    lock() {
      if (ready()) tone({ freq: scaleNote(2), to: scaleNote(0), length: 0.08, volume: 0.1 });
    },

    clear(lines, combo = 1) {
      if (!ready()) return;
      const count = Math.min(4 + lines * 2, 14);
      const lift = Math.min(combo - 1, 6); // the chime climbs with the combo
      for (let i = 0; i < count; i++) {
        tone({ freq: scaleNote(5 + lift + i), length: 0.35, volume: 0.15, at: audio.currentTime + i * 0.055 });
      }
      noise({ length: 0.5, volume: 0.12, freq: 500, to: 7000, filter: 'bandpass' });
    },

    // A rising fanfare when the level goes up.
    levelUp() {
      if (!ready()) return;
      [0, 2, 4, 7, 9, 12].forEach((n, i) => tone({
        freq: scaleNote(n + 3), length: 0.3, volume: 0.16, at: audio.currentTime + i * 0.07,
      }));
      noise({ length: 0.7, volume: 0.1, freq: 400, to: 6000, filter: 'bandpass', attack: 0.2 });
    },

    thunder() {
      if (!ready()) return;
      noise({ length: 2.2, volume: 0.35, freq: 600, to: 60, attack: 0.05 });
      tone({ freq: 70, to: 30, wave: 'sine', length: 1.4, volume: 0.25 });
    },

    gameOver() {
      if (!ready()) return;
      [7, 5, 3, 1, 0].forEach((n, i) => tone({
        freq: scaleNote(n), length: 0.45, volume: 0.2, at: audio.currentTime + 0.25 + i * 0.22,
      }));
    },
  };
})();
