// 芒果遊樂場：90 秒開圈倖存者（單手虛擬搖桿割草 + 自動射擊 + Roguelike 3 選 1 隨機稀有技能卡）
import {
  A, ROLE_META, beep, playFanfare, showArcadeToast,
  escHtml, pushCloudSaveDebounced
} from './arcade-core.js';

const GAME_DURATION = 90;
const SKILL_POOL = [
  { id: 'fireRate', rarity: 'R',   name: '雙踏加速',     desc: '自動攻擊間隔縮短 22%',        apply: g => { g.fireInterval = Math.max(140, g.fireInterval * 0.78); } },
  { id: 'multi',    rarity: 'SR',  name: '分身彈幕 +1',  desc: '每次多發射 1 發音符子彈',      apply: g => { g.projCount += 1; } },
  { id: 'speed',    rarity: 'N',   name: '開圈神走位',   desc: '移動速度 +18%',               apply: g => { g.player.speed *= 1.18; } },
  { id: 'dmg',      rarity: 'R',   name: '破音大聲公',   desc: '子彈傷害 +1',                 apply: g => { g.projDmg += 1; } },
  { id: 'heal',     rarity: 'N',   name: '新鮮芒果乾',   desc: '立即回復 2 格血量',            apply: g => { g.player.hp = Math.min(g.player.maxHp, g.player.hp + 2); } },
  { id: 'nova',     rarity: 'SSR', name: '世界第一大合唱', desc: '立即清場震退周圍怪並 +1 傷害', apply: g => { g.projDmg += 1; g.enemies.forEach(e => { e.hp -= 3; }); } },
  { id: 'magnet',   rarity: 'SR',  name: '大合照磁鐵',   desc: '經驗寶石吸附範圍加倍',         apply: g => { g.magnetRange *= 1.8; } }
];

let g = null;
let rafId = null;
let keys = {};
let joy = { active: false, sx: 0, sy: 0, dx: 0, dy: 0 };

function createGame() {
  return {
    running: true,
    paused: false,
    over: false,
    won: false,
    elapsed: 0,
    lastTs: performance.now(),
    fireAcc: 0,
    spawnAcc: 0,
    fireInterval: 460,
    projCount: 1,
    projDmg: 1,
    magnetRange: 55,
    lv: 1,
    exp: 0,
    expNeed: 5,
    kills: 0,
    player: { x: 180, y: 230, r: 14, hp: 5, maxHp: 5, speed: 145, invuln: 0 },
    bullets: [],
    enemies: [],
    gems: [],
    choices: null
  };
}

function stopLoop() {
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
}

export function survivorStart() {
  stopLoop();
  g = createGame();
  beep(660, 0.08);
  renderSurvivorPanel();
  bindCanvasControls();
  rafId = requestAnimationFrame(loop);
}

export function survivorPickSkill(idx) {
  if (!g || !g.choices || !g.choices[idx]) return;
  const sk = g.choices[idx];
  sk.apply(g);
  g.choices = null;
  g.paused = false;
  g.lastTs = performance.now();
  beep(880, 0.08);
  renderSkillOverlay();
}

function finishGame(won) {
  g.running = false;
  g.over = true;
  g.won = won;
  stopLoop();
  const sec = Math.min(GAME_DURATION, Math.floor(g.elapsed));
  const reward = won ? 50 : Math.max(5, Math.floor(sec / 3));
  A.save.coins = (A.save.coins || 0) + reward;
  if (sec > (A.save.survivorBest || 0)) A.save.survivorBest = sec;
  if (won) playFanfare();
  else beep(220, 0.16);
  showArcadeToast(won ? `🔥 撐過 90 秒開圈通關！獲得 +${reward} 🪙` : `💥 撐了 ${sec} 秒！獲得 +${reward} 🪙`);
  pushCloudSaveDebounced();
  renderSurvivorPanel();
}

function openLevelUp() {
  g.paused = true;
  const shuffled = [...SKILL_POOL].sort(() => Math.random() - 0.5);
  g.choices = shuffled.slice(0, 3);
  playFanfare();
  renderSkillOverlay();
}

function renderSkillOverlay() {
  const box = document.getElementById('surv-skill-modal');
  if (!box) return;
  if (!g || !g.choices) {
    box.style.display = 'none';
    box.innerHTML = '';
    return;
  }
  box.style.display = 'flex';
  const badgeColor = { N: '#9ca3af', R: '#38bdf8', SR: '#c084fc', SSR: '#facc15' };
  box.innerHTML = `
    <div style="width:92%;max-width:330px;background:#161820;border:2px solid var(--accent);border-radius:14px;padding:0.9rem;">
      <div style="text-align:center;font-weight:900;font-size:0.96rem;margin-bottom:0.65rem;color:var(--accent2);">⬆️ LV.${g.lv} 隨機技能 3 選 1</div>
      <div style="display:grid;gap:0.5rem;">
        ${g.choices.map((c, i) => `
          <button type="button" onclick="survivorPickSkill(${i})" style="text-align:left;padding:0.65rem 0.75rem;border-radius:10px;border:1px solid ${badgeColor[c.rarity] || '#666'};background:rgba(255,255,255,0.05);color:#fff;cursor:pointer;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong style="font-size:0.88rem;">${escHtml(c.name)}</strong>
              <span class="pixel-font" style="font-size:0.7rem;font-weight:900;color:${badgeColor[c.rarity]};">[${c.rarity}]</span>
            </div>
            <div style="font-size:0.74rem;color:#cbd5e1;margin-top:3px;">${escHtml(c.desc)}</div>
          </button>
        `).join('')}
      </div>
    </div>`;
}

function bindCanvasControls() {
  const cv = document.getElementById('surv-canvas');
  if (!cv) return;
  const onDown = (e) => {
    const pt = e.touches ? e.touches[0] : e;
    const rect = cv.getBoundingClientRect();
    joy.active = true;
    joy.sx = pt.clientX - rect.left;
    joy.sy = pt.clientY - rect.top;
    joy.dx = 0;
    joy.dy = 0;
  };
  const onMove = (e) => {
    if (!joy.active) return;
    if (e.cancelable) e.preventDefault();
    const pt = e.touches ? e.touches[0] : e;
    const rect = cv.getBoundingClientRect();
    const cx = pt.clientX - rect.left;
    const cy = pt.clientY - rect.top;
    const vx = cx - joy.sx;
    const vy = cy - joy.sy;
    const len = Math.hypot(vx, vy) || 1;
    const clamp = Math.min(1, len / 36);
    joy.dx = (vx / len) * clamp;
    joy.dy = (vy / len) * clamp;
  };
  const onUp = () => { joy.active = false; joy.dx = 0; joy.dy = 0; };
  cv.onpointerdown = onDown;
  cv.onpointermove = onMove;
  cv.onpointerup = onUp;
  cv.onpointercancel = onUp;
  cv.ontouchstart = onDown;
  cv.ontouchmove = onMove;
  cv.ontouchend = onUp;
}

function loop(now) {
  if (!g || !g.running) return;
  const dt = Math.min(0.05, (now - g.lastTs) / 1000);
  g.lastTs = now;

  if (!g.paused) {
    update(dt);
    draw();
  }
  if (g.running) rafId = requestAnimationFrame(loop);
}

function update(dt) {
  g.elapsed += dt;
  if (g.elapsed >= GAME_DURATION) {
    finishGame(true);
    return;
  }

  // 移動
  let mx = joy.dx;
  let my = joy.dy;
  if (keys.ArrowLeft || keys.KeyA) mx -= 1;
  if (keys.ArrowRight || keys.KeyD) mx += 1;
  if (keys.ArrowUp || keys.KeyW) my -= 1;
  if (keys.ArrowDown || keys.KeyS) my += 1;
  const ml = Math.hypot(mx, my);
  if (ml > 1) { mx /= ml; my /= ml; }
  g.player.x = Math.max(18, Math.min(342, g.player.x + mx * g.player.speed * dt));
  g.player.y = Math.max(18, Math.min(442, g.player.y + my * g.player.speed * dt));
  if (g.player.invuln > 0) g.player.invuln -= dt;

  // 生怪（隨時間加速）
  g.spawnAcc += dt * 1000;
  const spawnInterval = Math.max(320, 1050 - g.elapsed * 7.5);
  if (g.spawnAcc >= spawnInterval) {
    g.spawnAcc = 0;
    const edge = Math.floor(Math.random() * 4);
    let x = 0, y = 0;
    if (edge === 0) { x = Math.random() * 360; y = -12; }
    else if (edge === 1) { x = 372; y = Math.random() * 460; }
    else if (edge === 2) { x = Math.random() * 360; y = 472; }
    else { x = -12; y = Math.random() * 460; }
    g.enemies.push({
      x, y,
      r: 11,
      hp: 1 + Math.floor(g.elapsed / 32),
      speed: 44 + g.elapsed * 0.48
    });
  }

  // 自動朝最近敵人射擊
  g.fireAcc += dt * 1000;
  if (g.fireAcc >= g.fireInterval && g.enemies.length) {
    g.fireAcc = 0;
    let nearest = g.enemies[0];
    let bestD = Infinity;
    for (const e of g.enemies) {
      const d = Math.hypot(e.x - g.player.x, e.y - g.player.y);
      if (d < bestD) { bestD = d; nearest = e; }
    }
    const baseAngle = Math.atan2(nearest.y - g.player.y, nearest.x - g.player.x);
    for (let i = 0; i < g.projCount; i++) {
      const spread = (i - (g.projCount - 1) / 2) * 0.22;
      const a = baseAngle + spread;
      g.bullets.push({ x: g.player.x, y: g.player.y, vx: Math.cos(a) * 280, vy: Math.sin(a) * 280, life: 1.5 });
    }
    beep(740, 0.025, 'triangle', 0.025);
  }

  // 更新子彈
  for (const b of g.bullets) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
  }
  g.bullets = g.bullets.filter(b => b.life > 0 && b.x > -20 && b.x < 380 && b.y > -20 && b.y < 480);

  // 更新敵人與碰撞
  for (const e of g.enemies) {
    const dx = g.player.x - e.x;
    const dy = g.player.y - e.y;
    const len = Math.hypot(dx, dy) || 1;
    e.x += (dx / len) * e.speed * dt;
    e.y += (dy / len) * e.speed * dt;

    // 子彈命中
    for (const b of g.bullets) {
      if (b.life > 0 && Math.hypot(b.x - e.x, b.y - e.y) < e.r + 6) {
        e.hp -= g.projDmg;
        b.life = 0;
      }
    }

    // 撞到玩家
    if (e.hp > 0 && g.player.invuln <= 0 && Math.hypot(g.player.x - e.x, g.player.y - e.y) < g.player.r + e.r - 3) {
      g.player.hp -= 1;
      g.player.invuln = 0.75;
      beep(190, 0.12);
      if (g.player.hp <= 0) {
        finishGame(false);
        return;
      }
    }
  }

  // 清除死亡敵人並掉寶石
  const alive = [];
  for (const e of g.enemies) {
    if (e.hp <= 0) {
      g.kills += 1;
      g.gems.push({ x: e.x, y: e.y });
    } else {
      alive.push(e);
    }
  }
  g.enemies = alive;

  // 吸取經驗寶石
  const keepGems = [];
  for (const gm of g.gems) {
    const d = Math.hypot(g.player.x - gm.x, g.player.y - gm.y);
    if (d < g.magnetRange) {
      gm.x += ((g.player.x - gm.x) / (d || 1)) * 220 * dt;
      gm.y += ((g.player.y - gm.y) / (d || 1)) * 220 * dt;
    }
    if (d < g.player.r + 8) {
      g.exp += 1;
      if (g.exp >= g.expNeed) {
        g.exp -= g.expNeed;
        g.lv += 1;
        g.expNeed = Math.round(g.expNeed * 1.45 + 2);
        openLevelUp();
      }
    } else {
      keepGems.push(gm);
    }
  }
  g.gems = keepGems;
}

function draw() {
  const cv = document.getElementById('surv-canvas');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#0f1219';
  ctx.fillRect(0, 0, 360, 460);

  // 舞台格線
  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth = 1;
  for (let x = 0; x < 360; x += 30) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 460); ctx.stroke(); }
  for (let y = 0; y < 460; y += 30) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(360, y); ctx.stroke(); }

  // 經驗寶石
  ctx.fillStyle = '#38bdf8';
  for (const gm of g.gems) {
    ctx.fillRect(gm.x - 3, gm.y - 3, 6, 6);
  }

  // 子彈（音符光球）
  ctx.fillStyle = '#facc15';
  for (const b of g.bullets) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // 敵人
  for (const e of g.enemies) {
    ctx.fillStyle = e.hp > 1 ? '#a855f7' : '#ef4444';
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillRect(e.x - 4, e.y - 3, 2, 2);
    ctx.fillRect(e.x + 2, e.y - 3, 2, 2);
  }

  // 玩家（像素芒果）
  if (g.player.invuln <= 0 || Math.floor(g.elapsed * 16) % 2 === 0) {
    ctx.fillStyle = '#ff8524';
    ctx.beginPath();
    ctx.arc(g.player.x, g.player.y, g.player.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(g.player.x - 3, g.player.y - g.player.r - 4, 7, 4);
    ctx.fillStyle = '#111';
    ctx.fillRect(g.player.x - 5, g.player.y - 3, 3, 4);
    ctx.fillRect(g.player.x + 2, g.player.y - 3, 3, 4);
  }

  // HUD
  const remain = Math.max(0, Math.ceil(GAME_DURATION - g.elapsed));
  ctx.fillStyle = 'rgba(0,0,0,0.58)';
  ctx.fillRect(0, 0, 360, 32);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px "Red Hat Mono", monospace';
  ctx.fillText(`HP ${'♥'.repeat(Math.max(0, g.player.hp))}`, 10, 21);
  ctx.fillStyle = '#facc15';
  ctx.fillText(`TIME ${remain}s`, 144, 21);
  ctx.fillStyle = '#38bdf8';
  ctx.fillText(`LV.${g.lv} K:${g.kills}`, 262, 21);
}

export function renderSurvivorPanel() {
  const root = document.getElementById('panel-survivor');
  if (!root) return;
  const role = ROLE_META[A.save.stage] || ROLE_META.baby;

  root.innerHTML = `
    <div class="arc-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;">
        <div>
          <div class="arc-h2" style="margin:0;">🔥 90 秒開圈倖存者</div>
          <div class="arc-sub" style="margin:2px 0 0;">單手滑動螢幕走位（電腦可用 WASD/方向鍵）！自動射擊＋升級隨機抽技能，撐過 90 秒拿 +50 🪙</div>
        </div>
        <span class="pixel-font" style="font-size:0.78rem;color:var(--accent2);">最高紀錄：${A.save.survivorBest || 0} 秒</span>
      </div>
    </div>

    <div class="arc-card" style="text-align:center;position:relative;">
      <div class="surv-canvas-wrap" style="position:relative;">
        <canvas id="surv-canvas" width="360" height="460" style="width:100%;height:auto;display:block;touch-action:none;"></canvas>
        <div id="surv-skill-modal" style="display:none;position:absolute;inset:0;background:rgba(0,0,0,0.72);align-items:center;justify-content:center;z-index:5;"></div>
        ${(!g || g.over) ? `
          <div style="position:absolute;inset:0;background:rgba(15,17,22,0.82);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:1.2rem;gap:0.65rem;">
            <div style="font-size:2rem;">${g && g.won ? '🏆' : '🔥'}</div>
            <div style="font-weight:900;font-size:1.05rem;">${g && g.over ? (g.won ? '開圈通關！世界第一！' : `本局撐過 ${Math.floor(g.elapsed)} 秒・擊敗 ${g.kills} 隻`) : `出戰角色：${escHtml(role.name)}`}</div>
            <div style="font-size:0.8rem;color:var(--muted);">按住畫面任意處拖曳即可單手控制走位</div>
            <button type="button" class="arc-btn" onclick="survivorStart()" style="padding:0.7rem 1.5rem;font-size:0.95rem;">${g && g.over ? '🔄 再開一局' : '▶ 開始 90 秒開圈！'}</button>
          </div>
        ` : ''}
      </div>
    </div>
  `;
}

export function initSurvivorModule() {
  window.survivorStart = survivorStart;
  window.survivorPickSkill = survivorPickSkill;
  window.addEventListener('keydown', e => { keys[e.code] = true; });
  window.addEventListener('keyup', e => { keys[e.code] = false; });
  renderSurvivorPanel();
}
