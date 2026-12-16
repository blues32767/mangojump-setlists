// 芒果遊樂場：復古怪獸對打機電子寵物模組（自由 5 樂手進化、餵食、清大便、節拍特訓、關燈睡覺、配件商店、一鍵生成小卡）
import {
  A, ROLE_META, ACCESSORIES, beep, playFanfare, showArcadeToast,
  escHtml, todayStrTW, pushCloudSaveDebounced, renderPixelPetSvg
} from './arcade-core.js';

let trainTimer = null;
let trainPos = 0;
let trainDir = 1;
let trainActive = false;
let speechText = '';

function setSpeech(msg) {
  speechText = msg;
  const el = document.getElementById('pet-lcd-speech');
  if (el) el.textContent = msg;
}

function addExp(amount) {
  const s = A.save;
  s.exp = (s.exp || 0) + amount;
  let leveled = false;
  while (s.exp >= (s.expNeed || 30)) {
    s.exp -= (s.expNeed || 30);
    s.lv = (s.lv || 1) + 1;
    s.expNeed = Math.round(30 + s.lv * 18);
    leveled = true;
  }
  if (leveled) {
    playFanfare();
    showArcadeToast(`🎉 升級了！目前 Lv.${s.lv}`);
    setSpeech(`升級到 Lv.${s.lv} 啦！！`);
  }
}

export function petHatch() {
  const s = A.save;
  if (s.stage !== 'egg') return;
  s.stage = 'baby';
  s.lv = 1;
  s.exp = 0;
  s.expNeed = 30;
  s.hunger = 4;
  s.happy = 5;
  s.poops = 0;
  s.mood = 'normal';
  playFanfare();
  setSpeech('哈囉！我是剛孵化的小芒果♪');
  showArcadeToast('🐣 孵化成功！去餵食或特訓升級吧');
  pushCloudSaveDebounced();
  renderPetPanel();
}

export function petFeed() {
  const s = A.save;
  if (s.stage === 'egg') return showArcadeToast('請先點擊孵化芒果蛋！');
  if (s.sleeping) return showArcadeToast('睡覺中不能吃東西喔 💤');
  beep(580, 0.06);
  setTimeout(() => beep(780, 0.08), 70);
  s.hunger = Math.min(5, (s.hunger || 0) + 1);
  s.happy = Math.min(5, (s.happy || 0) + 1);
  if (s.mood === 'moldy') {
    s.mood = 'normal';
    showArcadeToast('✨ 吃了新鮮芒果乾，恢復元氣了！');
  } else {
    showArcadeToast('🥭 餵食成功！飽食 +1、EXP +10');
  }
  if (Math.random() < 0.28) s.poops = Math.min(3, (s.poops || 0) + 1);
  addExp(10);
  setSpeech('好好吃！芒果乾讚啦♪');
  pushCloudSaveDebounced();
  renderPetPanel();
}

export function petClean() {
  const s = A.save;
  if (s.stage === 'egg') return showArcadeToast('蛋還不會大便啦 🥚');
  if ((s.poops || 0) <= 0 && s.mood !== 'moldy') {
    beep(420, 0.06);
    setSpeech('地板超乾淨的喔 ✨');
    return showArcadeToast('目前沒有大便需要清理 ✨');
  }
  const cnt = Math.max(1, s.poops || 0);
  s.poops = 0;
  s.mood = 'normal';
  s.happy = Math.min(5, (s.happy || 0) + 1);
  const reward = cnt * 5;
  s.coins = (s.coins || 0) + reward;
  beep(720, 0.06);
  setTimeout(() => beep(980, 0.09), 70);
  setSpeech('刷刷刷～香噴噴！');
  showArcadeToast(`🧹 清理完成！獲得 +${reward} 🪙`);
  pushCloudSaveDebounced();
  renderPetPanel();
}

export function petToggleSleep() {
  const s = A.save;
  if (s.stage === 'egg') return showArcadeToast('請先孵化芒果蛋！');
  s.sleeping = !s.sleeping;
  beep(s.sleeping ? 330 : 660, 0.08);
  setSpeech(s.sleeping ? 'Zzz... 夢到登上大港主舞台' : '早安！今天要去哪芒？');
  showArcadeToast(s.sleeping ? '💤 已關燈睡覺（離線不扣飽食）' : '☀️ 起床囉！');
  pushCloudSaveDebounced();
  renderPetPanel();
}

export function petStartTrain() {
  const s = A.save;
  if (s.stage === 'egg') return showArcadeToast('請先孵化芒果蛋！');
  if (s.sleeping) return showArcadeToast('睡覺中無法練團 💤');
  if ((s.hunger || 0) <= 1) return showArcadeToast('太餓了！先餵食再練團吧 🥭');
  if (trainActive) {
    // 按下打點判定
    clearInterval(trainTimer);
    trainActive = false;
    const dist = Math.abs(trainPos - 50);
    s.hunger = Math.max(1, (s.hunger || 2) - 1);
    if (dist <= 12) {
      s.coins = (s.coins || 0) + 15;
      s.happy = Math.min(5, (s.happy || 3) + 1);
      addExp(20);
      playFanfare();
      setSpeech('PERFECT 節拍！全場尖叫🔥');
      showArcadeToast('🔥 PERFECT！EXP +20、+15 🪙');
    } else if (dist <= 26) {
      s.coins = (s.coins || 0) + 8;
      addExp(12);
      beep(680, 0.08);
      setSpeech('GOOD！默契越來越好♪');
      showArcadeToast('👍 GOOD！EXP +12、+8 🪙');
    } else {
      s.coins = (s.coins || 0) + 3;
      addExp(6);
      beep(280, 0.1);
      setSpeech('啊～掉拍了，再練一次！');
      showArcadeToast('😅 掉拍了！EXP +6、+3 🪙');
    }
    pushCloudSaveDebounced();
    renderPetPanel();
    return;
  }

  // 啟動節拍條
  trainActive = true;
  trainPos = 5;
  trainDir = 1;
  beep(520, 0.05);
  renderPetPanel();
  clearInterval(trainTimer);
  trainTimer = setInterval(() => {
    trainPos += trainDir * 4.5;
    if (trainPos >= 96) { trainPos = 96; trainDir = -1; }
    if (trainPos <= 4) { trainPos = 4; trainDir = 1; }
    const cursor = document.getElementById('pet-train-cursor');
    if (cursor) cursor.style.left = `${trainPos}%`;
  }, 28);
}

export function petEvolveRole(roleId) {
  const s = A.save;
  if (s.stage === 'egg') return showArcadeToast('請先孵化小芒果！');
  if (!ROLE_META[roleId]) return;
  if (s.stage === roleId) return showArcadeToast(`已經是 ${ROLE_META[roleId].name} 囉！`);
  const unlocked = Array.isArray(s.unlockedRoles) ? s.unlockedRoles : [];
  const isFirstEvo = s.stage === 'baby';
  if (isFirstEvo && (s.lv || 1) < 2) {
    return showArcadeToast('先餵食或特訓升到 Lv.2 就能自由選擇進化路線！');
  }
  const cost = (isFirstEvo || unlocked.includes(roleId)) ? 0 : 40;
  if ((s.coins || 0) < cost) {
    return showArcadeToast(`轉職需 ${cost} 🪙（首次進化免費）`);
  }
  s.coins -= cost;
  s.stage = roleId;
  if (!unlocked.includes(roleId)) {
    s.unlockedRoles = [...unlocked, roleId];
  }
  playFanfare();
  setSpeech(ROLE_META[roleId].quote);
  showArcadeToast(`✨ 進化為【${ROLE_META[roleId].name}】！`);
  pushCloudSaveDebounced();
  renderPetPanel();
}

export function petBuyOrEquipAcc(accId) {
  const s = A.save;
  const item = ACCESSORIES.find(a => a.id === accId);
  if (!item) return;
  const owned = Array.isArray(s.ownedAcc) ? s.ownedAcc : ['none'];
  if (owned.includes(accId)) {
    s.equippedAcc = accId;
    beep(660, 0.06);
    showArcadeToast(`已裝備：${item.name}`);
  } else {
    if ((s.coins || 0) < item.price) {
      return showArcadeToast(`芒果幣不足！需要 ${item.price} 🪙`);
    }
    s.coins -= item.price;
    s.ownedAcc = [...owned, accId];
    s.equippedAcc = accId;
    playFanfare();
    showArcadeToast(`🛍️ 購買並裝備【${item.name}】！`);
  }
  pushCloudSaveDebounced();
  renderPetPanel();
}

export function petDailyRelief() {
  const s = A.save;
  const today = todayStrTW();
  if (s.dailyReliefDate === today) {
    return showArcadeToast('今日領過「給我錢」零用金囉！明天再來 🪙');
  }
  s.dailyReliefDate = today;
  s.coins = (s.coins || 0) + 20;
  playFanfare();
  setSpeech('領到每日零用金 +20 🪙！');
  showArcadeToast('🪙 已領取今日小果子零用金 +20 🪙');
  pushCloudSaveDebounced();
  renderPetPanel();
}

export function petExportCard() {
  const s = A.save;
  const role = ROLE_META[s.stage] || ROLE_META.baby;
  const acc = ACCESSORIES.find(a => a.id === s.equippedAcc) || ACCESSORIES[0];
  const canvas = document.createElement('canvas');
  canvas.width = 540;
  canvas.height = 680;
  const ctx = canvas.getContext('2d');

  // 復古拍立得外框
  ctx.fillStyle = '#FFF9F2';
  ctx.fillRect(0, 0, 540, 680);
  ctx.strokeStyle = '#E67A2E';
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 18, 504, 644);

  // 標題列
  ctx.fillStyle = '#FF6B00';
  ctx.font = 'bold 22px "Red Hat Mono", monospace';
  ctx.fillText('MANGO JUMP // V-PET CARD', 44, 68);
  ctx.fillStyle = '#6B5E51';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(`ID: ${A.userId || 'GUEST'}  •  ${todayStrTW()}`, 44, 96);

  // LCD 背景框
  ctx.fillStyle = '#C7D3A3';
  ctx.fillRect(44, 118, 452, 290);
  ctx.strokeStyle = '#3A4A2E';
  ctx.lineWidth = 6;
  ctx.strokeRect(44, 118, 452, 290);

  // 將像素 SVG 繪製到 Canvas
  const svgStr = renderPixelPetSvg(s.stage, s.equippedAcc, {
    size: 190, sleeping: s.sleeping, moldy: s.mood === 'moldy', cls: ''
  });
  const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.onload = () => {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 175, 162, 190, 190);
    URL.revokeObjectURL(url);

    // 狀態文字
    ctx.fillStyle = '#1E1A16';
    ctx.font = 'bold 28px "Noto Sans TC", sans-serif';
    ctx.fillText(`${role.icon} ${role.name}`, 44, 460);

    ctx.fillStyle = '#4A4036';
    ctx.font = 'bold 18px "Red Hat Mono", monospace';
    ctx.fillText(`LV.${s.lv || 0}   COINS: ${Math.floor(s.coins || 0)}   RPS: ${s.rpsWins || 0}W-${s.rpsLosses || 0}L`, 44, 502);
    ctx.font = '16px "Noto Sans TC", sans-serif';
    ctx.fillText(`裝備配件：${acc.icon} ${acc.name}`, 44, 536);
    ctx.fillText(`倖存者最高紀錄：${s.survivorBest || 0} 秒`, 44, 566);

    ctx.fillStyle = '#FF6B00';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(`「${role.quote}」`, 44, 610);
    ctx.fillStyle = '#9C8F82';
    ctx.font = '13px monospace';
    ctx.fillText('blues32767.github.io/mangojump-setlists/arcade.html', 44, 642);

    const a = document.createElement('a');
    a.download = `mangojump-vpet-${A.userId || 'guest'}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
    showArcadeToast('📸 已下載專屬芒獸拍立得小卡！');
  };
  img.src = url;
}

export function renderPetPanel() {
  const root = document.getElementById('panel-pet');
  if (!root) return;
  const s = A.save;
  const role = ROLE_META[s.stage] || ROLE_META.egg;
  const today = todayStrTW();
  const reliefDone = s.dailyReliefDate === today;
  const heartBar = (n) => '♥'.repeat(Math.max(0, Math.min(5, n))) + '♡'.repeat(Math.max(0, 5 - Math.min(5, n)));
  const poopsHtml = Array.from({ length: s.poops || 0 }).map(() => '<span>💩</span>').join('');
  const bubble = speechText || (s.mood === 'moldy' ? '太久沒理我…長霉了嗚嗚（快餵食或清大便）' : (s.sleeping ? 'Zzz... 充電中' : role.quote));

  const roles = ['vocal', 'guitar', 'bass', 'drum', 'pgm'];
  const roleGridHtml = roles.map(rid => {
    const rm = ROLE_META[rid];
    const active = s.stage === rid;
    const unlocked = (s.unlockedRoles || []).includes(rid);
    const badge = active ? '目前路線' : (s.stage === 'baby' ? 'Lv.2 免費進化' : (unlocked ? '免費切換' : '40 🪙 轉職'));
    return `
      <button type="button" class="arc-card" onclick="petEvolveRole('${rid}')" style="margin:0;padding:0.65rem;text-align:center;cursor:pointer;border-color:${active ? 'var(--accent)' : 'var(--border)'};background:${active ? 'rgba(255,107,0,0.14)' : 'rgba(255,255,255,0.03)'};color:var(--text);">
        <div style="display:flex;justify-content:center;margin-bottom:0.25rem;">${renderPixelPetSvg(rid, 'none', { size: 46, cls: '' })}</div>
        <div style="font-weight:800;font-size:0.8rem;">${escHtml(rm.short)}</div>
        <div style="font-size:0.68rem;color:${active ? 'var(--accent2)' : 'var(--muted)'};margin-top:2px;">${badge}</div>
      </button>`;
  }).join('');

  const accGridHtml = ACCESSORIES.map(acc => {
    const owned = (s.ownedAcc || ['none']).includes(acc.id);
    const equipped = s.equippedAcc === acc.id;
    return `
      <button type="button" class="arc-btn ghost sm" onclick="petBuyOrEquipAcc('${acc.id}')" style="flex-direction:column;gap:2px;padding:0.55rem 0.4rem;border-color:${equipped ? 'var(--accent)' : 'var(--border)'};background:${equipped ? 'rgba(255,107,0,0.16)' : 'rgba(255,255,255,0.03)'};">
        <span style="font-size:1.15rem;">${acc.icon}</span>
        <span style="font-size:0.75rem;font-weight:700;">${escHtml(acc.name)}</span>
        <span style="font-size:0.66rem;color:${equipped ? 'var(--accent2)' : 'var(--muted)'};">${equipped ? '裝備中' : (owned ? '點擊裝備' : `${acc.price} 🪙`)}</span>
      </button>`;
  }).join('');

  root.innerHTML = `
    <div class="digivice-shell">
      <div class="digivice-brand">MANGO JUMP // DIGIVICE V1.0</div>
      <div class="digivice-lcd ${s.sleeping ? 'sleeping' : ''}">
        <div class="lcd-top-bar">
          <span>${escHtml(role.short)}</span>
          <span>LV.${s.lv || 0}</span>
          <span>EXP ${s.exp || 0}/${s.expNeed || 30}</span>
        </div>
        <div class="lcd-stage">
          ${renderPixelPetSvg(s.stage, s.equippedAcc, { size: 84, sleeping: s.sleeping, moldy: s.mood === 'moldy' })}
          <div class="lcd-poops">${poopsHtml}</div>
        </div>
        ${trainActive ? `
          <div style="margin:4px 0;">
            <div style="font-size:0.72rem;font-weight:800;text-align:center;margin-bottom:3px;">🎵 抓準中間綠色節拍再按一次「特訓」！</div>
            <div style="position:relative;height:14px;background:#3a4a2e;border-radius:99px;overflow:hidden;">
              <div style="position:absolute;left:38%;width:24%;top:0;bottom:0;background:#22c55e;"></div>
              <div id="pet-train-cursor" style="position:absolute;left:${trainPos}%;top:0;bottom:0;width:8px;margin-left:-4px;background:#fff;border-radius:4px;"></div>
            </div>
          </div>
        ` : `<div id="pet-lcd-speech" class="lcd-speech">${escHtml(bubble)}</div>`}
        <div class="lcd-stats">
          <span>飽食 ${heartBar(s.hunger ?? 5)}</span>
          <span>心情 ${heartBar(s.happy ?? 5)}</span>
        </div>
      </div>

      ${s.stage === 'egg' ? `
        <div style="margin-top:0.85rem;text-align:center;">
          <button type="button" class="arc-btn" onclick="petHatch()" style="width:100%;font-size:0.95rem;padding:0.72rem;">🥚 點擊孵化我的芒果獸！</button>
        </div>
      ` : `
        <div class="digi-btns">
          <button type="button" class="digi-btn" onclick="petFeed()"><span>🥭</span>餵食</button>
          <button type="button" class="digi-btn" onclick="petClean()"><span>🧹</span>清大便</button>
          <button type="button" class="digi-btn" onclick="petStartTrain()" style="${trainActive ? 'background:#16a34a;color:#fff;border-color:#22c55e;' : ''}"><span>🥁</span>${trainActive ? '打點!' : '特訓'}</button>
          <button type="button" class="digi-btn" onclick="petToggleSleep()"><span>${s.sleeping ? '☀️' : '💤'}</span>${s.sleeping ? '起床' : '睡覺'}</button>
        </div>
      `}
    </div>

    <div class="arc-card" style="margin-top:1rem;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.65rem;">
        <div>
          <div class="arc-h2" style="margin:0;">🎸 自由選擇 5 大樂手進化路線</div>
          <div class="arc-sub" style="margin:2px 0 0;">升到 Lv.2 即可免費選路線（純外觀與專屬對戰特效，不影響剪刀石頭布公平性）</div>
        </div>
        <div style="display:flex;gap:0.4rem;">
          <button type="button" class="arc-btn ghost sm" onclick="petDailyRelief()" ${reliefDone ? 'disabled' : ''}>${reliefDone ? '今日已領' : '🪙 領每日20幣'}</button>
          <button type="button" class="arc-btn sm" onclick="petExportCard()">📸 存小卡</button>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(108px,1fr));gap:0.5rem;">
        ${roleGridHtml}
      </div>
    </div>

    <div class="arc-card">
      <div class="arc-h2">🛍️ 芒果醬限定像素配件</div>
      <div class="arc-sub">用特訓、對打、樂透或台股賺到的芒果幣幫芒獸換裝！</div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:0.5rem;">
        ${accGridHtml}
      </div>
    </div>
  `;
}

export function initPetModule() {
  window.petHatch = petHatch;
  window.petFeed = petFeed;
  window.petClean = petClean;
  window.petToggleSleep = petToggleSleep;
  window.petStartTrain = petStartTrain;
  window.petEvolveRole = petEvolveRole;
  window.petBuyOrEquipAcc = petBuyOrEquipAcc;
  window.petDailyRelief = petDailyRelief;
  window.petExportCard = petExportCard;
  renderPetPanel();
}
