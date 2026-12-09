import { S } from './state.js';
import { openSongModal } from './analysis.js';

const MAP_SIZE = 1024;
const MAP_MASK = 1023;
const WATER_H = 34;
const VIEW_MODES = ['3RD', 'COCKPIT', 'ISO', 'TOP'];
const LIGHT_LABELS = ['日', '夕', '夜'];

const VIEW_PRESETS = [
  { back: 44, side: 0, up: 16, lookAhead: 58, lookUp: 2, pitch: -0.09, cockpit: 0 },
  { back: -4, side: 0, up: 3, lookAhead: 95, lookUp: 0, pitch: 0.0, cockpit: 1 },
  { back: 74, side: 46, up: 66, lookAhead: 24, lookUp: -6, pitch: -0.58, cockpit: 0 },
  { back: 12, side: 0, up: 125, lookAhead: 18, lookUp: -18, pitch: -1.18, cockpit: 0 }
];

const LIGHT_THEMES = [
  { skyTop: [46, 126, 212], skyHor: [176, 222, 248], fog: [168, 214, 242], mul: [1.0, 1.0, 1.0], sun: [255, 248, 200], cloudTop: [255, 255, 255], cloudMid: [224, 232, 242], cloudBot: [158, 178, 204] },
  { skyTop: [44, 34, 88], skyHor: [248, 128, 66], fog: [236, 124, 72], mul: [1.14, 0.78, 0.62], sun: [255, 194, 96], cloudTop: [255, 214, 172], cloudMid: [224, 146, 124], cloudBot: [122, 74, 98] },
  { skyTop: [6, 12, 34], skyHor: [22, 42, 82], fog: [18, 36, 72], mul: [0.36, 0.44, 0.68], sun: [215, 232, 255], cloudTop: [124, 144, 178], cloudMid: [78, 96, 130], cloudBot: [42, 54, 84] }
];

function packABGR(r, g, b) {
  return (255 << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function generateWorldMaps() {
  const heightMap = new Uint8Array(MAP_SIZE * MAP_SIZE);
  const colorMap = new Uint32Array(MAP_SIZE * MAP_SIZE);
  const k1 = (Math.PI * 2) / MAP_SIZE;
  const k2 = k1 * 2;
  const k3 = k1 * 4;
  const k4 = k1 * 8;
  const k5 = k1 * 16;

  for (let y = 0; y < MAP_SIZE; y++) {
    const sy1 = Math.sin(y * k1), cy1 = Math.cos(y * k1);
    const sy2 = Math.sin(y * k2 + 1.1), cy2 = Math.cos(y * k2 + 0.5);
    const sy3 = Math.sin(y * k3 + 2.3), cy3 = Math.cos(y * k3 - 0.8);
    const sy4 = Math.sin(y * k4 - 1.4), sy5 = Math.sin(y * k5 + 0.7);
    const row = y * MAP_SIZE;
    for (let x = 0; x < MAP_SIZE; x++) {
      const sx1 = Math.sin(x * k1 + 0.4), cx1 = Math.cos(x * k1);
      const sx2 = Math.sin(x * k2 - 0.7), cx2 = Math.cos(x * k2 + 1.3);
      const sx3 = Math.sin(x * k3 + 1.9), cx3 = Math.cos(x * k3 - 0.4);
      const sx4 = Math.sin(x * k4 + 0.9), sx5 = Math.cos(x * k5 - 1.1);
      let v = (sx1 * cy1 + cx1 * sy1) * 0.42
        + (sx2 * cy2 + cx2 * sy2) * 0.34
        + (sx3 * cy3 - cx3 * sy3) * 0.22
        + Math.sin((x + y) * k2 + 0.6) * 0.24
        + Math.cos((x - y) * k3 - 0.5) * 0.14
        + (sx4 * sy4) * 0.11
        + (sx5 * sy5) * 0.05;
      const island = Math.max(0, v - 0.08);
      const peak = Math.pow(island, 1.45) * 195;
      const h = clamp(Math.round(WATER_H - 16 + v * 28 + peak), 4, 245);
      heightMap[row + x] = h;
    }
  }

  for (let y = 0; y < MAP_SIZE; y++) {
    const row = y * MAP_SIZE;
    const prevY = ((y - 2) & MAP_MASK) * MAP_SIZE;
    for (let x = 0; x < MAP_SIZE; x++) {
      const h = heightMap[row + x];
      const hL = heightMap[row + ((x - 2) & MAP_MASK)];
      const hU = heightMap[prevY + x];
      const slope = clamp((h - hL) * 0.65 + (h - hU) * 0.55, -24, 24);
      const grain = (((x * 37 + y * 17) ^ (x * y)) & 15) - 7;
      let r, g, b;
      if (h < 22) {
        r = 16; g = 66 + (h >> 1); b = 138 + h;
      } else if (h <= WATER_H) {
        const t = (h - 22) / (WATER_H - 22);
        r = 24 + t * 28; g = 112 + t * 62; b = 178 + t * 34;
      } else if (h <= 37) {
        r = 228; g = 242; b = 246;
      } else if (h <= 46) {
        r = 228 + grain; g = 204 + grain; b = 148 + (grain >> 1);
      } else if (h <= 78) {
        r = 56 + slope * 0.9 + grain; g = 138 + slope * 1.4 + grain; b = 52 + slope * 0.5;
      } else if (h <= 118) {
        r = 42 + slope * 0.8 + grain; g = 114 + slope * 1.3 + grain; b = 48 + slope * 0.5;
      } else if (h <= 172) {
        r = 116 + slope * 1.6 + grain; g = 112 + slope * 1.5 + grain; b = 108 + slope * 1.4;
      } else {
        r = 232 + slope * 0.9; g = 238 + slope * 0.9; b = 246 + slope * 0.7;
      }
      colorMap[row + x] = packABGR(clamp(r | 0, 8, 255), clamp(g | 0, 8, 255), clamp(b | 0, 8, 255));
    }
  }
  return { heightMap, colorMap };
}

function buildJetVoxels(isEnemy) {
  const cTop = isEnemy ? packABGR(64, 70, 82) : packABGR(255, 183, 3);
  const cMid = isEnemy ? packABGR(38, 42, 50) : packABGR(251, 133, 0);
  const cSide = isEnemy ? packABGR(26, 29, 36) : packABGR(232, 93, 4);
  const cTip = isEnemy ? packABGR(239, 35, 60) : packABGR(255, 248, 231);
  const cGlass = isEnemy ? packABGR(255, 77, 109) : packABGR(128, 237, 255);
  const cNoz = packABGR(46, 52, 62);
  const vox = [];
  const add = (x, y, z, color) => vox.push({ x, y, z, color });

  for (let z = -6; z <= 7; z++) {
    add(0, 0, z, z >= 5 ? cTip : cTop);
    if (z >= -5 && z <= 5) { add(-1, 0, z, cMid); add(1, 0, z, cMid); add(0, -1, z, cSide); }
    if (z >= -5 && z <= 2) { add(-1, -1, z, cSide); add(1, -1, z, cSide); }
  }
  for (let z = 0; z <= 3; z++) {
    add(0, 1, z, cGlass);
    if (z === 1 || z === 2) add(0, 1.5, z, cGlass);
  }
  for (let x = 2; x <= 7; x++) {
    const zBack = -3 + Math.floor((x - 2) * 0.45);
    const zFront = 1 - Math.floor((x - 2) * 0.35);
    for (let z = zBack; z <= zFront; z++) {
      const col = x >= 6 ? cTip : (z === zFront ? cTop : cMid);
      add(x, -0.2, z, col);
      add(-x, -0.2, z, col);
    }
  }
  for (let i = 0; i < 3; i++) {
    const x = 1.6 + i * 0.55, y = 0.8 + i * 0.8, z = -4.5 - i * 0.5;
    add(x, y, z, i === 2 ? cTip : cSide);
    add(-x, y, z, i === 2 ? cTip : cSide);
  }
  add(-1, -0.3, -6.4, cNoz);
  add(1, -0.3, -6.4, cNoz);
  return vox;
}

const PLAYER_VOXELS = buildJetVoxels(false);
const ENEMY_VOXELS = buildJetVoxels(true);

function initAudio(state) {
  if (state.audio || state.muted) return;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  try {
    state.audio = new Ctx();
  } catch (e) { /* audio blocked */ }
}

function playSfx(state, kind) {
  if (state.muted) return;
  initAudio(state);
  const ctx = state.audio;
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  const now = ctx.currentTime;
  const gain = ctx.createGain();
  gain.connect(ctx.destination);

  if (kind === 'gun') {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.065);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    osc.start(now);
    osc.stop(now + 0.075);
  } else if (kind === 'missile') {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.24);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    osc.start(now);
    osc.stop(now + 0.28);
  } else if (kind === 'explosion') {
    const len = Math.floor(ctx.sampleRate * 0.32);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(520, now);
    flt.frequency.exponentialRampToValueAtTime(75, now + 0.3);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    src.connect(flt);
    flt.connect(gain);
    src.start(now);
  } else if (kind === 'pickup' || kind === 'vinyl') {
    const notes = kind === 'vinyl' ? [523, 659, 784, 1046] : [587, 880];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      g.gain.setValueAtTime(0.06, now + idx * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.09);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.095);
    });
  }
}

function makeClouds(cx, cy) {
  const list = [];
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2 + Math.random() * 0.35;
    const dist = 70 + Math.random() * 320;
    const puffs = [];
    const n = 5 + Math.floor(Math.random() * 4);
    for (let p = 0; p < n; p++) {
      puffs.push({ dx: (Math.random() - 0.5) * 34, dy: (Math.random() - 0.5) * 26, dz: (Math.random() - 0.3) * 10, r: 9 + Math.random() * 9 });
    }
    list.push({ x: cx + Math.cos(ang) * dist, y: cy + Math.sin(ang) * dist, z: 168 + Math.random() * 68, puffs });
  }
  return list;
}

function spawnEnemy(state) {
  const ang = state.yaw + (Math.random() - 0.5) * 2.4;
  const dist = 160 + Math.random() * 200;
  return {
    x: state.x + Math.sin(ang) * dist,
    y: state.y - Math.cos(ang) * dist,
    z: clamp(state.z + (Math.random() - 0.5) * 36, 72, 168),
    yaw: ang + Math.PI + (Math.random() - 0.5) * 0.9,
    pitch: 0,
    roll: 0,
    turn: (Math.random() < 0.5 ? -1 : 1) * (0.28 + Math.random() * 0.35),
    hp: 3,
    hitFlash: 0
  };
}

function makePixelFlight() {
  const canvas = document.createElement('canvas');
  canvas.id = 'pixel-sky-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const controls = document.createElement('div');
  controls.id = 'pixel-flight-controls';
  controls.innerHTML =
    '<button type="button" class="pixel-launch">✈️ 試飛彩蛋</button>' +
    '<div class="pixel-game-ui" hidden>' +
      '<div class="pixel-score">SCORE <b>0</b>　SONGS <b>0</b>　MSL <em>6</em></div>' +
      '<div class="pixel-actions">' +
        '<button type="button" class="pixel-view" title="切換視角 (V)">VIEW 3RD</button>' +
        '<button type="button" class="pixel-light" title="切換日/夕/夜">日</button>' +
        '<button type="button" class="pixel-mute" title="靜音切換">🔊</button>' +
        '<button type="button" class="pixel-exit">EXIT 返回資訊</button>' +
      '</div>' +
      '<button type="button" class="pixel-banner" hidden></button>' +
      '<div class="pixel-dashboard">MANGO ACE 2.5D<br><span>SPD</span> <b>180</b> <span>KT</span>　<span>ALT</span> <i>110</i><br><span>BOOST</span> <strong>OFF</strong></div>' +
      '<div class="pixel-touch-pad">' +
        '<button type="button" class="pt-btn pt-gun" data-act="gun">GUN</button>' +
        '<button type="button" class="pt-btn pt-msl" data-act="missile">MISSILE</button>' +
        '<button type="button" class="pt-btn pt-bst" data-act="boost">BOOST</button>' +
        '<button type="button" class="pt-btn pt-loop" data-act="loop">LOOP</button>' +
      '</div>' +
    '</div>';
  document.body.prepend(canvas, controls);

  const maps = generateWorldMaps();
  const state = {
    canvas, ctx: canvas.getContext('2d'), controls,
    maps, imgData: null, buf32: null, depth: null, objMask: null,
    running: false, playing: false, frame: 0, previous: 0,
    x: 512, y: 512, z: 112, yaw: 0, pitch: 0, roll: 0,
    loopT: 0, boost: false, firing: false, fireCd: 0, mslCd: 0, missilesLeft: 6,
    score: 0, songs: 0, light: 0, viewIdx: 0, muted: false, shake: 0,
    cam: { back: 44, side: 0, up: 16, lookAhead: 58, lookUp: 2, pitch: -0.09, cockpit: 0 },
    keys: {}, joy: { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0, dx: 0, dy: 0 },
    clouds: makeClouds(512, 512), items: [], enemies: [], bullets: [], missiles: [],
    explosions: [], trails: [], smoke: [], bannerSong: '', audio: null, abort: null
  };

  controls.querySelector('.pixel-launch').addEventListener('click', () => {
    initAudio(state);
    state.playing = true;
    state.z = Math.max(state.z, 108);
    if (!state.enemies.length) {
      for (let i = 0; i < 4; i++) state.enemies.push(spawnEnemy(state));
    }
    document.documentElement.classList.add('pixel-playing');
    controls.querySelector('.pixel-game-ui').hidden = false;
  });
  controls.querySelector('.pixel-exit').addEventListener('click', () => exitFlight(state));
  controls.querySelector('.pixel-light').addEventListener('click', e => {
    state.light = (state.light + 1) % 3;
    e.currentTarget.textContent = LIGHT_LABELS[state.light];
  });
  controls.querySelector('.pixel-view').addEventListener('click', () => cycleView(state));
  controls.querySelector('.pixel-mute').addEventListener('click', e => {
    state.muted = !state.muted;
    e.currentTarget.textContent = state.muted ? '🔇' : '🔊';
  });
  controls.querySelector('.pixel-banner').addEventListener('click', () => {
    if (state.bannerSong) openSongModal(state.bannerSong);
  });

  controls.querySelectorAll('.pt-btn').forEach(btn => {
    const act = btn.dataset.act;
    const onDown = e => {
      e.preventDefault();
      e.stopPropagation();
      initAudio(state);
      btn.classList.add('pressed');
      if (act === 'gun') state.firing = true;
      else if (act === 'boost') state.boost = true;
      else if (act === 'missile') fireMissile(state);
      else if (act === 'loop') triggerLoop(state);
    };
    const onUp = () => {
      btn.classList.remove('pressed');
      if (act === 'gun') state.firing = false;
      else if (act === 'boost') state.boost = false;
    };
    btn.addEventListener('pointerdown', onDown);
    btn.addEventListener('pointerup', onUp);
    btn.addEventListener('pointercancel', onUp);
    btn.addEventListener('pointerleave', onUp);
  });
  return state;
}

function cycleView(state) {
  state.viewIdx = (state.viewIdx + 1) % VIEW_MODES.length;
  const btn = state.controls.querySelector('.pixel-view');
  if (btn) btn.textContent = `VIEW ${VIEW_MODES[state.viewIdx]}`;
}

function triggerLoop(state) {
  if (state.loopT <= 0) state.loopT = 1.0;
}

function exitFlight(state) {
  state.playing = false;
  state.boost = false;
  state.firing = false;
  state.keys = {};
  state.joy.active = false;
  state.joy.dx = 0;
  state.joy.dy = 0;
  document.documentElement.classList.remove('pixel-playing');
  state.controls.querySelector('.pixel-game-ui').hidden = true;
}

function resizeFlight(state) {
  const scale = innerWidth > 900 ? 3.2 : 3;
  const w = clamp(Math.ceil(innerWidth / scale), 240, 440);
  const h = clamp(Math.ceil(innerHeight / scale), 150, 280);
  state.canvas.width = w;
  state.canvas.height = h;
  state.ctx.imageSmoothingEnabled = false;
  state.imgData = state.ctx.createImageData(w, h);
  state.buf32 = new Uint32Array(state.imgData.data.buffer);
  state.depth = new Float32Array(w * h);
  state.objMask = new Uint8Array(w * h);
}

function startFlight(state) {
  if (state.running) return;
  state.running = true;
  state.previous = 0;
  state.abort = new AbortController();
  const options = { signal: state.abort.signal };
  resizeFlight(state);

  window.addEventListener('resize', () => resizeFlight(state), options);
  window.addEventListener('keydown', e => {
    if (!state.playing || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    initAudio(state);
    state.keys[e.code] = true;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.code === 'Space') state.firing = true;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') state.boost = true;
    if (e.code === 'KeyM' && !e.repeat) fireMissile(state);
    if (e.code === 'KeyL' && !e.repeat) triggerLoop(state);
    if (e.code === 'KeyV' && !e.repeat) cycleView(state);
  }, options);
  window.addEventListener('keyup', e => {
    state.keys[e.code] = false;
    if (e.code === 'Space') state.firing = false;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') state.boost = false;
  }, options);
  window.addEventListener('blur', () => {
    state.keys = {};
    state.firing = false;
    state.boost = false;
    state.joy.active = false;
    state.joy.dx = 0;
    state.joy.dy = 0;
  }, options);

  state.canvas.addEventListener('pointerdown', e => {
    if (!state.playing) return;
    initAudio(state);
    if (e.clientX <= innerWidth * 0.62 && !state.joy.active) {
      state.joy = { active: true, id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
      try { state.canvas.setPointerCapture(e.pointerId); } catch (err) { }
    }
  }, options);
  state.canvas.addEventListener('pointermove', e => {
    if (!state.playing || !state.joy.active || e.pointerId !== state.joy.id) return;
    const maxR = 54;
    const rawX = e.clientX - state.joy.ox;
    const rawY = e.clientY - state.joy.oy;
    const dist = Math.hypot(rawX, rawY) || 1;
    const mag = Math.min(dist, maxR);
    state.joy.x = state.joy.ox + (rawX / dist) * mag;
    state.joy.y = state.joy.oy + (rawY / dist) * mag;
    state.joy.dx = clamp(rawX / maxR, -1, 1);
    state.joy.dy = clamp(rawY / maxR, -1, 1);
  }, options);
  const endJoy = e => {
    if (state.joy.active && e.pointerId === state.joy.id) {
      state.joy.active = false;
      state.joy.id = null;
      state.joy.dx = 0;
      state.joy.dy = 0;
    }
  };
  state.canvas.addEventListener('pointerup', endJoy, options);
  state.canvas.addEventListener('pointercancel', endJoy, options);

  state.frame = requestAnimationFrame(t => drawFlight(state, t));
}

export function setPixelTheme(enabled) {
  if (enabled) {
    if (!S.pixelFlight) S.pixelFlight = makePixelFlight();
    S.pixelFlight.canvas.hidden = false;
    S.pixelFlight.controls.hidden = false;
    startFlight(S.pixelFlight);
  } else if (S.pixelFlight) {
    const state = S.pixelFlight;
    state.running = false;
    cancelAnimationFrame(state.frame);
    state.abort?.abort();
    exitFlight(state);
    state.canvas.hidden = true;
    state.controls.hidden = true;
  }
}

function getForward(yaw, pitch) {
  const cp = Math.cos(pitch);
  return { fx: Math.sin(yaw) * cp, fy: -Math.cos(yaw) * cp, fz: Math.sin(pitch) };
}

function fireGun(state) {
  const fwd = getForward(state.yaw, state.pitch);
  const rx = Math.cos(state.yaw), ry = Math.sin(state.yaw);
  for (const side of [-4.5, 4.5]) {
    state.bullets.push({
      x: state.x + rx * side + fwd.fx * 8,
      y: state.y + ry * side + fwd.fy * 8,
      z: state.z + fwd.fz * 8,
      vx: fwd.fx * 340, vy: fwd.fy * 340, vz: fwd.fz * 340,
      age: 0
    });
  }
  playSfx(state, 'gun');
}

function findLockTarget(state) {
  let best = null, bestScore = 1e9;
  const fwd = getForward(state.yaw, state.pitch);
  for (const en of state.enemies) {
    const dx = en.x - state.x, dy = en.y - state.y, dz = en.z - state.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > 340 || dist < 10) continue;
    const dot = (dx * fwd.fx + dy * fwd.fy + dz * fwd.fz) / dist;
    if (dot > 0.45 && dist * (1.4 - dot) < bestScore) {
      bestScore = dist * (1.4 - dot);
      best = en;
    }
  }
  return best;
}

function fireMissile(state) {
  if (state.missilesLeft <= 0 || state.mslCd > 0) return;
  state.missilesLeft--;
  state.mslCd = 0.45;
  const fwd = getForward(state.yaw, state.pitch);
  state.missiles.push({
    x: state.x + fwd.fx * 10, y: state.y + fwd.fy * 10, z: state.z - 2,
    vx: fwd.fx * 190, vy: fwd.fy * 190, vz: fwd.fz * 190,
    target: findLockTarget(state), age: 0
  });
  playSfx(state, 'missile');
}

function spawnExplosion(state, x, y, z) {
  state.shake = Math.max(state.shake, 0.35);
  playSfx(state, 'explosion');
  for (let i = 0; i < 24; i++) {
    const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.5) * Math.PI;
    const spd = 25 + Math.random() * 80;
    state.explosions.push({
      x, y, z,
      vx: Math.cos(a) * Math.cos(e) * spd,
      vy: Math.sin(a) * Math.cos(e) * spd,
      vz: Math.sin(e) * spd,
      age: 0, maxAge: 0.45 + Math.random() * 0.4
    });
  }
}

function updateSimulation(state, dt, time) {
  const k = state.keys;
  let turnIn = 0, pitchIn = 0;
  if (state.playing) {
    if (k.KeyA || k.ArrowLeft) turnIn -= 1;
    if (k.KeyD || k.ArrowRight) turnIn += 1;
    if (k.KeyW || k.ArrowUp) pitchIn += 1;
    if (k.KeyS || k.ArrowDown) pitchIn -= 1;
    if (state.joy.active) {
      turnIn = clamp(turnIn + state.joy.dx * 1.25, -1, 1);
      pitchIn = clamp(pitchIn - state.joy.dy * 1.15, -1, 1);
    }
    state.yaw += turnIn * 1.95 * dt;
    state.roll = lerp(state.roll, turnIn * 0.78, Math.min(1, dt * 7));
    if (state.loopT > 0) {
      state.loopT = Math.max(0, state.loopT - dt * 0.9);
      state.pitch = (1 - state.loopT) * Math.PI * 2;
    } else {
      state.pitch = lerp(state.pitch, pitchIn * 0.46, Math.min(1, dt * 6));
    }
  } else {
    state.yaw += dt * 0.14;
    state.roll = lerp(state.roll, 0.22, dt * 3);
    state.pitch = Math.sin(time * 0.0007) * 0.06;
  }

  const speed = state.playing ? (state.boost ? 148 : 88) : 52;
  const fwd = getForward(state.yaw, state.pitch);
  state.x += fwd.fx * speed * dt;
  state.y += fwd.fy * speed * dt;
  state.z += fwd.fz * speed * dt;

  const ground = state.maps.heightMap[((state.y & MAP_MASK) * MAP_SIZE) + (state.x & MAP_MASK)];
  const minZ = Math.max(WATER_H + 16, ground + 18);
  if (state.z < minZ) state.z = lerp(state.z, minZ + 6, Math.min(1, dt * 8));
  if (state.z > 225) state.z = 225;

  const preset = VIEW_PRESETS[state.viewIdx];
  const blend = 1 - Math.exp(-6 * dt);
  for (const key of Object.keys(state.cam)) {
    state.cam[key] = lerp(state.cam[key], preset[key], blend);
  }

  state.shake = Math.max(0, state.shake - dt);
  state.fireCd = Math.max(0, state.fireCd - dt);
  state.mslCd = Math.max(0, state.mslCd - dt);
  if (state.playing && state.firing && state.fireCd <= 0) {
    state.fireCd = 0.11;
    fireGun(state);
  }

  // Clouds recycle around player
  for (const c of state.clouds) {
    const dx = c.x - state.x, dy = c.y - state.y;
    if (dx * dx + dy * dy > 440 * 440) {
      const a = state.yaw + (Math.random() - 0.5) * 1.8;
      const d = 280 + Math.random() * 140;
      c.x = state.x + Math.sin(a) * d;
      c.y = state.y - Math.cos(a) * d;
    }
  }

  // Wingtip condensation trails & exhaust smoke
  const rx = Math.cos(state.yaw), ry = Math.sin(state.yaw);
  if (Math.random() < 0.75) {
    const wingSpan = 6.8;
    const rz = -Math.sin(state.roll) * wingSpan;
    const rc = Math.cos(state.roll) * wingSpan;
    state.trails.push({ x: state.x + rx * rc, y: state.y + ry * rc, z: state.z + rz, age: 0 });
    state.trails.push({ x: state.x - rx * rc, y: state.y - ry * rc, z: state.z - rz, age: 0 });
    state.smoke.push({ x: state.x - fwd.fx * 7, y: state.y - fwd.fy * 7, z: state.z - fwd.fz * 7, age: 0, boost: state.boost });
  }
  state.trails = state.trails.filter(p => { p.age += dt; return p.age < 0.85; });
  state.smoke = state.smoke.filter(p => { p.age += dt; return p.age < 0.55; });

  if (!state.playing) return;

  // Collectibles: Mangoes & Vinyls
  while (state.items.length < 14) {
    const a = state.yaw + (Math.random() - 0.5) * 2.5;
    const d = 95 + Math.random() * 240;
    state.items.push({
      x: state.x + Math.sin(a) * d,
      y: state.y - Math.cos(a) * d,
      z: clamp(state.z + (Math.random() - 0.5) * 34, 62, 168),
      vinyl: Math.random() < 0.32
    });
  }
  state.items = state.items.filter(it => {
    const d = Math.hypot(it.x - state.x, it.y - state.y, it.z - state.z);
    if (d < 16) {
      if (it.vinyl) {
        state.songs++;
        playSfx(state, 'vinyl');
        const songs = S.appData.songs || [];
        if (songs.length) {
          state.bannerSong = songs[Math.floor(Math.random() * songs.length)];
          const b = state.controls.querySelector('.pixel-banner');
          b.textContent = `💿 UNLOCKED: 《${state.bannerSong}》`;
          b.hidden = false;
        }
      } else {
        state.score += 100;
        playSfx(state, 'pickup');
      }
      return false;
    }
    return d < 420;
  });

  // Enemies
  while (state.enemies.length < 4) state.enemies.push(spawnEnemy(state));
  for (const en of state.enemies) {
    en.yaw += en.turn * dt;
    en.roll = clamp(en.turn * 1.4, -0.65, 0.65);
    en.x += Math.sin(en.yaw) * 62 * dt;
    en.y -= Math.cos(en.yaw) * 62 * dt;
    en.hitFlash = Math.max(0, en.hitFlash - dt);
    if (Math.hypot(en.x - state.x, en.y - state.y) > 420) {
      Object.assign(en, spawnEnemy(state));
    }
  }

  // Bullets
  state.bullets = state.bullets.filter(b => {
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.age += dt;
    for (let i = state.enemies.length - 1; i >= 0; i--) {
      const en = state.enemies[i];
      if (Math.hypot(b.x - en.x, b.y - en.y, b.z - en.z) < 13) {
        en.hp--;
        en.hitFlash = 0.12;
        if (en.hp <= 0) {
          spawnExplosion(state, en.x, en.y, en.z);
          state.enemies.splice(i, 1);
          state.score += 300;
          state.missilesLeft = Math.min(9, state.missilesLeft + 2);
        }
        return false;
      }
    }
    return b.age < 1.3;
  });

  // Homing Missiles
  state.missiles = state.missiles.filter(m => {
    m.age += dt;
    if (m.target && state.enemies.includes(m.target)) {
      const dx = m.target.x - m.x, dy = m.target.y - m.y, dz = m.target.z - m.z;
      const dist = Math.hypot(dx, dy, dz) || 1;
      const spd = 225;
      m.vx = lerp(m.vx, (dx / dist) * spd, Math.min(1, dt * 7));
      m.vy = lerp(m.vy, (dy / dist) * spd, Math.min(1, dt * 7));
      m.vz = lerp(m.vz, (dz / dist) * spd, Math.min(1, dt * 7));
    }
    m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
    state.smoke.push({ x: m.x, y: m.y, z: m.z, age: 0.1, boost: true });
    for (let i = state.enemies.length - 1; i >= 0; i--) {
      const en = state.enemies[i];
      if (Math.hypot(m.x - en.x, m.y - en.y, m.z - en.z) < 15) {
        spawnExplosion(state, en.x, en.y, en.z);
        state.enemies.splice(i, 1);
        state.score += 300;
        state.missilesLeft = Math.min(9, state.missilesLeft + 2);
        return false;
      }
    }
    return m.age < 2.6;
  });

  state.explosions = state.explosions.filter(p => {
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.age += dt;
    return p.age < p.maxAge;
  });

  // Update DOM HUD
  const scoreNums = state.controls.querySelectorAll('.pixel-score b');
  if (scoreNums.length >= 2) {
    scoreNums[0].textContent = state.score;
    scoreNums[1].textContent = state.songs;
  }
  const mslEl = state.controls.querySelector('.pixel-score em');
  if (mslEl) mslEl.textContent = state.missilesLeft;
  const dashB = state.controls.querySelector('.pixel-dashboard b');
  if (dashB) dashB.textContent = Math.round(speed * 2.1);
  const dashAlt = state.controls.querySelector('.pixel-dashboard i');
  if (dashAlt) dashAlt.textContent = Math.round(state.z);
  const dashStrong = state.controls.querySelector('.pixel-dashboard strong');
  if (dashStrong) dashStrong.textContent = state.boost ? 'ON' : 'OFF';
}

function buildCamera(state) {
  const c = state.cam;
  const sy = Math.sin(state.yaw), cy = Math.cos(state.yaw);
  const rx = cy, ry = sy;
  const shX = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 7 : 0;
  const shZ = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 7 : 0;
  const x = state.x - sy * c.back + rx * c.side + shX;
  const y = state.y + cy * c.back + ry * c.side;
  const z = state.z + c.up + shZ;
  const tx = state.x + sy * c.lookAhead;
  const ty = state.y - cy * c.lookAhead;
  const tz = state.z + c.lookUp + Math.sin(state.pitch) * 18;
  const dx = tx - x, dy = ty - y, dz = tz - z;
  const len = Math.hypot(dx, dy, dz) || 1;
  const fx = dx / len, fy = dy / len, fz = dz / len;
  const yaw = Math.atan2(fx, -fy);
  const pitch = Math.asin(clamp(fz, -0.98, 0.98));
  const roll = state.roll * (c.cockpit > 0.5 ? 0.85 : 0.22);
  // Camera orthonormal basis (right, up, forward)
  const r0x = Math.cos(yaw), r0y = Math.sin(yaw), r0z = 0;
  const u0x = -Math.sin(yaw) * Math.sin(pitch), u0y = Math.cos(yaw) * Math.sin(pitch), u0z = Math.cos(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const rightX = r0x * cr - u0x * sr, rightY = r0y * cr - u0y * sr, rightZ = r0z * cr - u0z * sr;
  const upX = r0x * sr + u0x * cr, upY = r0y * sr + u0y * cr, upZ = r0z * sr + u0z * cr;
  const fov = state.canvas.width * 0.72;
  return { x, y, z, yaw, pitch, roll, fx, fy, fz, rightX, rightY, rightZ, upX, upY, upZ, fov };
}

function project3D(cam, wx, wy, wz, w, h) {
  const dx = wx - cam.x, dy = wy - cam.y, dz = wz - cam.z;
  const vz = dx * cam.fx + dy * cam.fy + dz * cam.fz;
  if (vz <= 2.5) return null;
  const vx = dx * cam.rightX + dy * cam.rightY + dz * cam.rightZ;
  const vy = dx * cam.upX + dy * cam.upY + dz * cam.upZ;
  const s = cam.fov / vz;
  return { sx: w * 0.5 + vx * s, sy: h * 0.5 - vy * s, depth: vz, scale: s };
}

function renderSkyAndTerrain(state, cam, time) {
  const { buf32, depth, objMask, maps, canvas } = state;
  const w = canvas.width, h = canvas.height;
  const pal = LIGHT_THEMES[state.light];
  const [stR, stG, stB] = pal.skyTop;
  const [shR, shG, shB] = pal.skyHor;
  const [fgR, fgG, fgB] = pal.fog;
  const [mR, mG, mB] = pal.mul;
  const horizon = Math.round(h * 0.5 + Math.tan(cam.pitch) * cam.fov);

  depth.fill(1e9);
  objMask.fill(0);

  for (let y = 0; y < h; y++) {
    const t = clamp(y / Math.max(1, horizon), 0, 1);
    const col = packABGR(lerp(stR, shR, t) | 0, lerp(stG, shG, t) | 0, lerp(stB, shB, t) | 0);
    const off = y * w;
    buf32.fill(col, off, off + w);
  }

  // Night stars
  if (state.light === 2) {
    const starCol = packABGR(235, 244, 255);
    for (let i = 0; i < 55; i++) {
      const sx = ((i * 97 - Math.round(cam.yaw * 120)) % w + w) % w;
      const sy = (i * 53) % Math.max(1, Math.min(h - 1, horizon));
      buf32[sy * w + sx] = starCol;
    }
  }

  // Sun / Moon disc
  const sunAng = 0.65;
  const sunDx = Math.atan2(Math.sin(sunAng - cam.yaw), Math.cos(sunAng - cam.yaw));
  if (Math.abs(sunDx) < 1.0) {
    const sx = Math.round(w * 0.5 + Math.tan(sunDx) * cam.fov);
    const sy = Math.round(horizon - h * (state.light === 1 ? 0.08 : 0.26));
    const rad = state.light === 1 ? 12 : 8;
    const sCol = packABGR(pal.sun[0], pal.sun[1], pal.sun[2]);
    for (let dy = -rad; dy <= rad; dy++) {
      const py = sy + dy;
      if (py < 0 || py >= h) continue;
      for (let dx = -rad; dx <= rad; dx++) {
        const px = sx + dx;
        if (px >= 0 && px < w && dx * dx + dy * dy <= rad * rad) buf32[py * w + px] = sCol;
      }
    }
  }

  // Voxel Space Raycasting
  const hMap = maps.heightMap, cMap = maps.colorMap;
  const maxDist = 470;
  const halfW = w * 0.5;
  const sparkleTick = Math.floor(time * 0.008);
  const sinY = Math.sin(cam.yaw), cosY = Math.cos(cam.yaw);
  const fovInv = 1 / cam.fov;

  for (let sx = 0; sx < w; sx++) {
    const rx = (sx - halfW) * fovInv;
    const dirX = sinY + cosY * rx;
    const dirY = -cosY + sinY * rx;
    let yBot = h;
    let dz = 1.35;

    for (let z = 6; z < maxDist && yBot > 0; z += dz) {
      dz += 0.022;
      const wx = cam.x + dirX * z;
      const wy = cam.y + dirY * z;
      const idx = ((wy & MAP_MASK) * MAP_SIZE) + (wx & MAP_MASK);
      const mh = hMap[idx];
      const topY = Math.floor(((cam.z - mh) / z) * cam.fov + horizon);
      if (topY >= yBot) continue;

      const y0 = topY < 0 ? 0 : topY;
      const fogT = clamp((z - 120) / (maxDist - 120), 0, 1);
      const fog2 = fogT * fogT;
      const raw = cMap[idx];
      let r = (raw & 255) * mR;
      let g = ((raw >> 8) & 255) * mG;
      let b = ((raw >> 16) & 255) * mB;

      // Cloud shadow projection on ground/ocean
      for (let ci = 0; ci < state.clouds.length; ci++) {
        const cl = state.clouds[ci];
        const cdx = wx - cl.x, cdy = wy - cl.y;
        if (cdx * cdx + cdy * cdy < 420) {
          r *= 0.72; g *= 0.74; b *= 0.8;
          break;
        }
      }

      // Night searchlight illumination near player nose
      if (state.light === 2 && z < 160) {
        const pdx = wx - (state.x + Math.sin(state.yaw) * 48);
        const pdy = wy - (state.y - Math.cos(state.yaw) * 48);
        const p2 = pdx * pdx + pdy * pdy;
        if (p2 < 1100) {
          const lit = (1 - p2 / 1100) * 95;
          r += lit; g += lit * 0.94; b += lit * 0.7;
        }
      }

      const fr = clamp(lerp(r, fgR, fog2), 0, 255) | 0;
      const fg = clamp(lerp(g, fgG, fog2), 0, 255) | 0;
      const fb = clamp(lerp(b, fgB, fog2), 0, 255) | 0;
      const col = packABGR(fr, fg, fb);

      for (let py = y0; py < yBot; py++) {
        const pIdx = py * w + sx;
        buf32[pIdx] = col;
        depth[pIdx] = z;
      }

      // Anti-streak ocean sparkle: ONLY top 1px of water column!
      if (mh <= WATER_H && topY >= 0 && topY < yBot && fogT < 0.72) {
        const hash = (((wx | 0) * 73856093) ^ ((wy | 0) * 19349663) ^ (sparkleTick * 83492791)) & 255;
        const thresh = state.light === 1 ? 246 : 250;
        if (hash > thresh) {
          buf32[topY * w + sx] = state.light === 1 ? packABGR(255, 224, 152) : packABGR(240, 250, 255);
        }
      }
      yBot = y0;
    }
  }
}

function drawDepthSquare(state, sx, sy, size, d, col, markObj) {
  const { buf32, depth, objMask, canvas } = state;
  const w = canvas.width, h = canvas.height;
  const half = Math.max(1, Math.round(size * 0.5));
  const x0 = Math.max(0, Math.round(sx) - half);
  const x1 = Math.min(w - 1, Math.round(sx) + half);
  const y0 = Math.max(0, Math.round(sy) - half);
  const y1 = Math.min(h - 1, Math.round(sy) + half);
  for (let y = y0; y <= y1; y++) {
    const row = y * w;
    for (let x = x0; x <= x1; x++) {
      const idx = row + x;
      if (d < depth[idx]) {
        depth[idx] = d;
        buf32[idx] = col;
        if (markObj) objMask[idx] = markObj;
      }
    }
  }
}

function renderClouds(state, cam) {
  const { canvas } = state;
  const w = canvas.width, h = canvas.height;
  const pal = LIGHT_THEMES[state.light];
  const cTop = packABGR(pal.cloudTop[0], pal.cloudTop[1], pal.cloudTop[2]);
  const cMid = packABGR(pal.cloudMid[0], pal.cloudMid[1], pal.cloudMid[2]);
  const cBot = packABGR(pal.cloudBot[0], pal.cloudBot[1], pal.cloudBot[2]);

  for (const cl of state.clouds) {
    for (const p of cl.puffs) {
      const pr = project3D(cam, cl.x + p.dx, cl.y + p.dy, cl.z + p.dz, w, h);
      if (!pr || pr.depth > 430) continue;
      const rad = pr.scale * p.r;
      if (rad < 1.2 || pr.sx < -rad || pr.sx > w + rad || pr.sy < -rad || pr.sy > h + rad) continue;
      drawDepthSquare(state, pr.sx, pr.sy + rad * 0.22, rad * 1.45, pr.depth + 0.5, cBot, 0);
      drawDepthSquare(state, pr.sx, pr.sy, rad * 1.35, pr.depth, cMid, 0);
      drawDepthSquare(state, pr.sx, pr.sy - rad * 0.24, rad * 1.05, pr.depth - 0.5, cTop, 0);
    }
  }
}

function renderVoxelJet(state, cam, x, y, z, yaw, pitch, roll, voxels, scale, isBoost, flash, navLights) {
  const { buf32, depth, objMask, canvas } = state;
  const w = canvas.width, h = canvas.height;
  const sy = Math.sin(yaw), cy = Math.cos(yaw);
  const sp = Math.sin(pitch), cp = Math.cos(pitch);
  const sr = Math.sin(roll), cr = Math.cos(roll);
  let minX = w, minY = h, maxX = 0, maxY = 0;

  const transform = (lx, ly, lz) => {
    const rx = lx * cr - ly * sr, ry = lx * sr + ly * cr;
    const py = ry * cp - lz * sp, pz = ry * sp + lz * cp;
    return [
      x + (rx * cy + pz * sy) * scale,
      y + (rx * sy - pz * cy) * scale,
      z + py * scale
    ];
  };

  const flashCol = packABGR(255, 255, 255);
  for (let i = 0; i < voxels.length; i++) {
    const v = voxels[i];
    const [wx, wy, wz] = transform(v.x, v.y, v.z);
    const pr = project3D(cam, wx, wy, wz, w, h);
    if (!pr || pr.depth > 380) continue;
    const sz = Math.max(1.4, pr.scale * scale * 1.25);
    drawDepthSquare(state, pr.sx, pr.sy, sz, pr.depth, flash ? flashCol : v.color, 1);
    const pad = Math.ceil(sz * 0.6) + 2;
    if (pr.sx - pad < minX) minX = Math.max(1, Math.floor(pr.sx - pad));
    if (pr.sy - pad < minY) minY = Math.max(1, Math.floor(pr.sy - pad));
    if (pr.sx + pad > maxX) maxX = Math.min(w - 2, Math.ceil(pr.sx + pad));
    if (pr.sy + pad > maxY) maxY = Math.min(h - 2, Math.ceil(pr.sy + pad));
  }

  // Auto 1px charcoal outline around jet silhouette
  const outlineCol = packABGR(20, 20, 24);
  for (let py = minY; py <= maxY; py++) {
    const row = py * w;
    for (let px = minX; px <= maxX; px++) {
      const idx = row + px;
      if (objMask[idx] !== 0) continue;
      if (objMask[idx - 1] === 1 || objMask[idx + 1] === 1 || objMask[idx - w] === 1 || objMask[idx + w] === 1) {
        buf32[idx] = outlineCol;
        objMask[idx] = 2;
      }
    }
  }
  for (let py = minY; py <= maxY; py++) {
    const row = py * w;
    for (let px = minX; px <= maxX; px++) objMask[row + px] = 0;
  }

  // Twin afterburner exhaust flames
  const flameLen = isBoost ? 4 : 2;
  const fColors = [packABGR(255, 246, 168), packABGR(255, 162, 32), packABGR(255, 72, 16), packABGR(210, 48, 12)];
  for (const ex of [-1, 1]) {
    for (let f = 0; f < flameLen; f++) {
      const [wx, wy, wz] = transform(ex, -0.3, -7.2 - f * (1.2 + Math.random() * 0.5));
      const pr = project3D(cam, wx, wy, wz, w, h);
      if (pr) drawDepthSquare(state, pr.sx, pr.sy, Math.max(1.2, pr.scale * scale * (1.1 - f * 0.18)), pr.depth, fColors[f], 0);
    }
  }

  // Night navigation lights
  if (navLights) {
    const [lx, ly, lz] = transform(-7.2, -0.2, -1);
    const [rx2, ry2, rz2] = transform(7.2, -0.2, -1);
    const pl = project3D(cam, lx, ly, lz, w, h);
    const pr2 = project3D(cam, rx2, ry2, rz2, w, h);
    if (pl) drawDepthSquare(state, pl.sx, pl.sy, 2.2, pl.depth - 0.5, packABGR(255, 52, 52), 0);
    if (pr2) drawDepthSquare(state, pr2.sx, pr2.sy, 2.2, pr2.depth - 0.5, packABGR(64, 255, 120), 0);
  }
}

function renderEntities(state, cam, time) {
  const { canvas } = state;
  const w = canvas.width, h = canvas.height;

  // Wingtip trails & smoke
  for (const t of state.trails) {
    const pr = project3D(cam, t.x, t.y, t.z, w, h);
    if (pr && pr.depth < 340) drawDepthSquare(state, pr.sx, pr.sy, Math.max(1, (1 - t.age) * 1.8), pr.depth, packABGR(244, 248, 255), 0);
  }
  for (const s of state.smoke) {
    const pr = project3D(cam, s.x, s.y, s.z, w, h);
    if (pr && pr.depth < 340) {
      const col = s.boost ? packABGR(255, 198, 120) : packABGR(175, 184, 196);
      drawDepthSquare(state, pr.sx, pr.sy, Math.max(1.2, (1 - s.age * 1.5) * 3.0), pr.depth, col, 0);
    }
  }

  // Collectibles (Mango & Vinyl)
  for (const it of state.items) {
    const bob = Math.sin(time * 0.005 + it.x) * 2.5;
    const pr = project3D(cam, it.x, it.y, it.z + bob, w, h);
    if (!pr || pr.depth > 380) continue;
    const sz = clamp(pr.scale * 7.5, 3, 14);
    if (it.vinyl) {
      drawDepthSquare(state, pr.sx, pr.sy, sz, pr.depth, packABGR(26, 28, 36), 0);
      drawDepthSquare(state, pr.sx, pr.sy, sz * 0.45, pr.depth - 0.2, packABGR(255, 122, 26), 0);
    } else {
      drawDepthSquare(state, pr.sx, pr.sy, sz, pr.depth, packABGR(255, 174, 0), 0);
      drawDepthSquare(state, pr.sx, pr.sy - sz * 0.42, sz * 0.35, pr.depth - 0.2, packABGR(72, 186, 62), 0);
    }
  }

  // Bullets & Missiles
  const redCol = packABGR(255, 62, 48);
  const mslCol = packABGR(255, 244, 180);
  for (const b of state.bullets) {
    const pr = project3D(cam, b.x, b.y, b.z, w, h);
    if (pr) drawDepthSquare(state, pr.sx, pr.sy, Math.max(1.6, pr.scale * 2.2), pr.depth, redCol, 0);
  }
  for (const m of state.missiles) {
    const pr = project3D(cam, m.x, m.y, m.z, w, h);
    if (pr) drawDepthSquare(state, pr.sx, pr.sy, Math.max(2.2, pr.scale * 3.2), pr.depth, mslCol, 0);
  }

  // Explosions
  for (const p of state.explosions) {
    const pr = project3D(cam, p.x, p.y, p.z, w, h);
    if (!pr) continue;
    const k = p.age / p.maxAge;
    const col = k < 0.3 ? packABGR(255, 248, 172) : k < 0.65 ? packABGR(255, 118, 22) : packABGR(90, 82, 86);
    drawDepthSquare(state, pr.sx, pr.sy, Math.max(1.5, pr.scale * (1 - k) * 9), pr.depth, col, 0);
  }

  // Enemies
  for (const en of state.enemies) {
    renderVoxelJet(state, cam, en.x, en.y, en.z, en.yaw, en.pitch, en.roll, ENEMY_VOXELS, 1.05, false, en.hitFlash > 0, state.light === 2);
  }

  // Wingmen (based on attended events: >=3 -> 1, >=8 -> 2)
  const attended = S.currentUser?.attendedIds?.length || 0;
  const wingCount = attended >= 8 ? 2 : attended >= 3 ? 1 : 0;
  const rx = Math.cos(state.yaw), ry = Math.sin(state.yaw);
  const bx = -Math.sin(state.yaw), by = Math.cos(state.yaw);
  for (let i = 0; i < wingCount; i++) {
    const side = i === 0 ? -1 : 1;
    renderVoxelJet(
      state, cam,
      state.x + rx * side * 22 + bx * 14,
      state.y + ry * side * 22 + by * 14,
      state.z - 2, state.yaw, state.pitch, state.roll,
      PLAYER_VOXELS, 0.72, state.boost, false, state.light === 2
    );
  }

  // Player Mango Ace (fade out in cockpit view)
  if (state.cam.cockpit < 0.75) {
    renderVoxelJet(state, cam, state.x, state.y, state.z, state.yaw, state.pitch, state.roll, PLAYER_VOXELS, 1.0, state.boost, false, state.light === 2);
  }
}

function renderHudOverlay(state, cam) {
  const { ctx, canvas } = state;
  const w = canvas.width, h = canvas.height;
  if (!state.playing) return;

  // Boost radial speed lines
  if (state.boost) {
    ctx.strokeStyle = 'rgba(255, 240, 200, 0.35)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + (state.previous * 0.005);
      ctx.beginPath();
      ctx.moveTo(w * 0.5 + Math.cos(a) * w * 0.36, h * 0.5 + Math.sin(a) * h * 0.36);
      ctx.lineTo(w * 0.5 + Math.cos(a) * w * 0.56, h * 0.5 + Math.sin(a) * h * 0.56);
      ctx.stroke();
    }
  }

  // Enemy lock-on reticle & off-screen red indicators
  const locked = findLockTarget(state);
  for (const en of state.enemies) {
    const pr = project3D(cam, en.x, en.y, en.z, w, h);
    if (pr && pr.sx > 6 && pr.sx < w - 6 && pr.sy > 6 && pr.sy < h - 6) {
      const isLock = en === locked;
      ctx.strokeStyle = isLock ? '#FFE047' : 'rgba(255, 92, 92, 0.75)';
      ctx.lineWidth = 1;
      const r = isLock ? 8 : 5;
      ctx.strokeRect(Math.round(pr.sx - r), Math.round(pr.sy - r), r * 2, r * 2);
      if (isLock) {
        ctx.fillStyle = '#FFE047';
        ctx.font = 'bold 7px monospace';
        ctx.fillText('LOCK', Math.round(pr.sx - 9), Math.round(pr.sy - r - 2));
      }
    } else {
      const dx = en.x - cam.x, dy = en.y - cam.y;
      const rel = Math.atan2(dx * cam.rightX + dy * cam.rightY, dx * cam.fx + dy * cam.fy);
      const ex = clamp(w * 0.5 + Math.sin(rel) * (w * 0.46), 6, w - 6);
      const ey = clamp(h * 0.5 - Math.cos(rel) * (h * 0.44), 6, h - 6);
      ctx.fillStyle = '#FF3B30';
      ctx.fillRect(Math.round(ex - 2), Math.round(ey - 2), 4, 4);
    }
  }

  // Cockpit HUD (fades smoothly via cam.cockpit)
  if (state.cam.cockpit > 0.15) {
    ctx.save();
    ctx.globalAlpha = state.cam.cockpit;
    // Mango Orange nose edge
    ctx.fillStyle = '#FB8500';
    ctx.beginPath();
    ctx.moveTo(w * 0.34, h);
    ctx.lineTo(w * 0.46, h * 0.84);
    ctx.lineTo(w * 0.54, h * 0.84);
    ctx.lineTo(w * 0.66, h);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#141418';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Green fighter HUD crosshair & dynamic roll attitude bar
    ctx.translate(w * 0.5, h * 0.5);
    ctx.strokeStyle = '#4ADE80';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.moveTo(-14, 0); ctx.lineTo(-4, 0);
    ctx.moveTo(4, 0); ctx.lineTo(14, 0);
    ctx.moveTo(0, -12); ctx.lineTo(0, -4);
    ctx.stroke();
    ctx.rotate(-state.roll);
    const pitchShift = state.pitch * 36;
    ctx.beginPath();
    ctx.moveTo(-36, pitchShift); ctx.lineTo(-14, pitchShift);
    ctx.moveTo(14, pitchShift); ctx.lineTo(36, pitchShift);
    ctx.stroke();
    ctx.restore();
  }

  // Virtual touch joystick visual
  if (state.joy.active) {
    const sx = (state.joy.ox / innerWidth) * w;
    const sy = (state.joy.oy / innerHeight) * h;
    const tx = (state.joy.x / innerWidth) * w;
    const ty = (state.joy.y / innerHeight) * h;
    ctx.strokeStyle = 'rgba(255, 220, 140, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sx, sy, 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 183, 3, 0.75)';
    ctx.beginPath();
    ctx.arc(tx, ty, 7, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFlight(state, time) {
  if (!state.running || !document.documentElement.classList.contains('pixel')) return;
  const dt = Math.min((time - (state.previous || time)) / 1000, 0.05);
  state.previous = time;

  updateSimulation(state, dt, time);
  const cam = buildCamera(state);
  renderSkyAndTerrain(state, cam, time);
  renderClouds(state, cam);
  renderEntities(state, cam, time);
  state.ctx.putImageData(state.imgData, 0, 0);
  renderHudOverlay(state, cam);

  state.frame = requestAnimationFrame(next => drawFlight(state, next));
}
