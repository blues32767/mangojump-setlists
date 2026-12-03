import { S } from './state.js';
import { openSongModal } from './analysis.js';

const PLANE = [
  '0000001000000', '0000001000000', '0000002000000', '0000002000000',
  '0000022200000', '0222222222220', '0022222222200', '0000022200000',
  '0000022200000', '0000222220000', '0000200020000'
];

function makePixelFlight() {
  const canvas = document.createElement('canvas');
  canvas.id = 'pixel-sky-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const controls = document.createElement('div');
  controls.id = 'pixel-flight-controls';
  controls.innerHTML = '<button type="button" class="pixel-launch">✈️ 試飛彩蛋</button><div class="pixel-game-ui" hidden><div class="pixel-score">SCORE <b>0</b>　 SONGS <b>0</b></div><div class="pixel-actions"><button type="button" class="pixel-light">日</button><button type="button" class="pixel-exit">EXIT 返回資訊</button></div><button type="button" class="pixel-banner" hidden></button><div class="pixel-dashboard">MANGO FLIGHT<br><span>巡航速度</span> <b>120</b> <span>KT</span><br><span>BOOST</span> <strong>OFF</strong></div></div>';
  document.body.prepend(canvas, controls);
  const state = { canvas, ctx: canvas.getContext('2d'), controls, running: false, playing: false, frame: 0, previous: 0, x: 0, y: 0, angle: 0, targetX: 0, targetY: 0, boost: false, score: 0, songs: 0, light: 0, items: [], trails: [], bannerSong: '', abort: null };
  controls.querySelector('.pixel-launch').addEventListener('click', () => { state.playing = true; state.targetX = innerWidth / 2; state.targetY = innerHeight / 2; document.documentElement.classList.add('pixel-playing'); controls.querySelector('.pixel-game-ui').hidden = false; });
  controls.querySelector('.pixel-exit').addEventListener('click', () => exitFlight(state));
  controls.querySelector('.pixel-light').addEventListener('click', event => { state.light = (state.light + 1) % 3; event.currentTarget.textContent = ['日', '夕', '夜'][state.light]; });
  controls.querySelector('.pixel-banner').addEventListener('click', () => { if (state.bannerSong) openSongModal(state.bannerSong); });
  return state;
}

function exitFlight(state) {
  state.playing = false;
  state.boost = false;
  document.documentElement.classList.remove('pixel-playing');
  state.controls.querySelector('.pixel-game-ui').hidden = true;
}

function resizeFlight(state) {
  state.canvas.width = Math.max(1, Math.ceil(innerWidth / 3));
  state.canvas.height = Math.max(1, Math.ceil(innerHeight / 3));
  state.ctx.imageSmoothingEnabled = false;
}

function startFlight(state) {
  if (state.running) return;
  state.running = true;
  state.previous = 0;
  state.abort = new AbortController();
  const options = { signal: state.abort.signal };
  resizeFlight(state);
  window.addEventListener('resize', () => resizeFlight(state), options);
  window.addEventListener('pointermove', event => { if (state.playing) { state.targetX = event.clientX; state.targetY = event.clientY; } }, options);
  window.addEventListener('pointerdown', event => { if (state.playing && event.target === state.canvas) { state.targetX = event.clientX; state.targetY = event.clientY; state.boost = event.pointerType === 'mouse'; } }, options);
  window.addEventListener('pointerup', () => { state.boost = false; }, options);
  window.addEventListener('pointercancel', () => { state.boost = false; }, options);
  window.addEventListener('keydown', event => { if (state.playing && event.code === 'Space' && !event.repeat && !/^(BUTTON|INPUT|TEXTAREA)$/.test(event.target.tagName)) { event.preventDefault(); state.boost = true; } }, options);
  window.addEventListener('keyup', event => { if (event.code === 'Space') state.boost = false; }, options);
  window.addEventListener('blur', () => { state.boost = false; }, options);
  state.frame = requestAnimationFrame(time => drawFlight(state, time));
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

function terrainHeight(x, y) {
  return Math.sin(x * 0.008) + Math.cos(y * 0.009) + Math.sin((x + y) * 0.006) + Math.cos(Math.hypot(x - 220, y - 160) * 0.009);
}

function drawPlane(ctx, x, y, angle, scale, shadow = false) {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  if (shadow) {
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = '#071a27';
    PLANE.forEach((row, rowIndex) => [...row].forEach((pixel, column) => { if (pixel !== '0') ctx.fillRect(column - 6, rowIndex - 5, 1, 1); }));
  } else {
    for (let layer = 0; layer < 11; layer++) {
      ctx.fillStyle = layer < 3 ? '#8c351c' : layer < 7 ? '#db5016' : layer < 10 ? '#ff771c' : '#ffc45a';
      PLANE.forEach((row, rowIndex) => [...row].forEach((pixel, column) => {
        if (pixel !== '0' && (layer < 8 || (column >= 5 && column <= 7 && rowIndex > 1 && rowIndex < 9))) ctx.fillRect(column - 6, rowIndex - 5 - layer * 0.22, 1, 1);
      }));
    }
    ctx.fillStyle = '#85dff1';
    ctx.fillRect(-1, -4, 2, 3);
  }
  ctx.restore();
}

function drawFlight(state, time) {
  if (!state.running || !document.documentElement.classList.contains('pixel')) return;
  const dt = Math.min((time - (state.previous || time)) / 1000, 0.05);
  state.previous = time;
  const { ctx, canvas } = state;
  const width = canvas.width, height = canvas.height;
  const speed = state.playing ? (state.boost ? 105 : 54) : 25;
  if (state.playing) {
    const dx = state.targetX / 3 - width / 2, dy = state.targetY / 3 - height / 2;
    if (Math.hypot(dx, dy) > 5) {
      const desired = Math.atan2(dy, dx) + Math.PI / 2;
      const difference = Math.atan2(Math.sin(desired - state.angle), Math.cos(desired - state.angle));
      state.angle += Math.max(-2.8 * dt, Math.min(2.8 * dt, difference));
    }
  } else state.angle += dt * 0.22;
  state.x += Math.sin(state.angle) * speed * dt;
  state.y -= Math.cos(state.angle) * speed * dt;
  const offsetX = state.x - width / 2, offsetY = state.y - height / 2;
  const ocean = ctx.createLinearGradient(0, 0, 0, height);
  ocean.addColorStop(0, '#1e64a8'); ocean.addColorStop(1, '#2b82c9');
  ctx.fillStyle = ocean; ctx.fillRect(0, 0, width, height);
  const tile = 8;
  for (let screenY = -tile; screenY < height + tile; screenY += tile) {
    for (let screenX = -tile; screenX < width + tile; screenX += tile) {
      const worldX = Math.floor((screenX + offsetX) / tile) * tile;
      const worldY = Math.floor((screenY + offsetY) / tile) * tile;
      const x = Math.round(worldX - offsetX), y = Math.round(worldY - offsetY);
      const terrain = terrainHeight(worldX, worldY);
      if (terrain > 0.3) {
        ctx.fillStyle = terrain < 0.65 ? '#e6d29c' : terrain < 1.25 ? '#58a832' : terrain < 2.1 ? '#74c442' : '#8bd253';
        ctx.fillRect(x, y, tile + 1, tile + 1);
        if (terrain > 2.3 && Math.abs(Math.sin(worldX * 0.15 + worldY * 0.12)) > 0.97) { ctx.fillStyle = '#929c91'; ctx.fillRect(x + 2, y + 2, 4, 3); }
      } else if (Math.sin(worldX * 0.2 + worldY * 0.13 + time * 0.0015) > 0.975) {
        ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillRect(x, y, 5, 1);
      }
    }
  }
  for (let index = 0; index < 9; index++) {
    const cloudX = ((index * 113 - offsetX * 0.24 + time * 0.004) % (width + 90) + width + 90) % (width + 90) - 45;
    const cloudY = ((index * 71 - offsetY * 0.24) % (height + 70) + height + 70) % (height + 70) - 35;
    ctx.fillStyle = 'rgba(8,31,44,.14)'; ctx.fillRect(cloudX + 8, cloudY + 9, 31, 8);
    ctx.fillStyle = 'rgba(255,255,255,.65)'; ctx.fillRect(cloudX, cloudY, 32, 8); ctx.fillRect(cloudX + 7, cloudY - 4, 18, 4);
  }
  if (state.light) { ctx.fillStyle = state.light === 1 ? 'rgba(255,100,30,.24)' : 'rgba(1,10,45,.62)'; ctx.fillRect(0, 0, width, height); }
  if (state.light === 2) {
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    for (let index = 0; index < 45; index++) ctx.fillRect((index * 83) % width, (index * 47) % height, 1, 1);
    ctx.save(); ctx.translate(width / 2, height / 2); ctx.rotate(state.angle); ctx.fillStyle = 'rgba(255,246,170,.15)'; ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(-42, -100); ctx.lineTo(42, -100); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  if (state.playing) {
    while (state.items.length < 14) {
      const radius = 60 + Math.random() * Math.max(width, height) * 0.8, angle = Math.random() * Math.PI * 2;
      state.items.push({ x: state.x + Math.cos(angle) * radius, y: state.y + Math.sin(angle) * radius, vinyl: Math.random() < 0.3 });
    }
    state.items = state.items.filter(item => {
      const x = item.x - offsetX, y = item.y - offsetY;
      if (Math.hypot(item.x - state.x, item.y - state.y) < 12) {
        if (item.vinyl) {
          state.songs++;
          const songs = S.appData.songs || [];
          if (songs.length) {
            state.bannerSong = songs[Math.floor(Math.random() * songs.length)];
            const banner = state.controls.querySelector('.pixel-banner'); banner.textContent = `UNLOCKED: 《${state.bannerSong}》`; banner.hidden = false;
          }
        } else state.score += 100;
        return false;
      }
      if (Math.hypot(item.x - state.x, item.y - state.y) > Math.max(width, height) * 1.8) return false;
      if (x > -20 && x < width + 20 && y > -20 && y < height + 20) {
        ctx.fillStyle = item.vinyl ? 'rgba(155,220,255,.45)' : 'rgba(255,218,61,.45)'; ctx.beginPath(); ctx.arc(x, y, 8 + Math.sin(time * 0.005), 0, Math.PI * 2); ctx.fill();
        ctx.font = '12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(item.vinyl ? '💿' : '🥭', x, y + 4);
      }
      return true;
    });
    const numbers = state.controls.querySelectorAll('.pixel-score b'); numbers[0].textContent = state.score; numbers[1].textContent = state.songs;
    state.controls.querySelector('.pixel-dashboard b').textContent = state.boost ? '220' : '120';
    state.controls.querySelector('.pixel-dashboard strong').textContent = state.boost ? 'ON' : 'OFF';
  }
  if (Math.random() < 0.6) state.trails.push({ x: state.x, y: state.y, age: 0 });
  state.trails = state.trails.filter(trail => { trail.age += dt; return trail.age < 1.4; });
  state.trails.forEach(trail => { ctx.fillStyle = `rgba(255,255,255,${(1 - trail.age / 1.4) * 0.55})`; ctx.fillRect(Math.round(trail.x - offsetX), Math.round(trail.y - offsetY), 3, 3); });
  const count = S.currentUser?.attendedIds?.length || 0;
  const wingmen = count >= 8 ? 2 : count >= 3 ? 1 : 0;
  for (let index = 0; index < wingmen; index++) {
    const side = index ? 1 : -1, x = width / 2 + Math.cos(state.angle) * side * 20 - Math.sin(state.angle) * 18, y = height / 2 + Math.sin(state.angle) * side * 20 + Math.cos(state.angle) * 18;
    drawPlane(ctx, x + 3, y + 5, state.angle, 1, true); drawPlane(ctx, x, y, state.angle, 1);
  }
  drawPlane(ctx, width / 2 + 5, height / 2 + 8, state.angle, 2, true);
  drawPlane(ctx, width / 2, height / 2, state.angle, 2);
  state.frame = requestAnimationFrame(next => drawFlight(state, next));
}