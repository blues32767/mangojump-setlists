// MJ 即時連線聊天室 — 擴充派對／破冰小遊戲模組（5 款：少數決、心理計時王、異口同聲、瞎掰王、誰是臥底）

export const EXTRA_GAME_NAMES = {
  minority: '少數決二選一',
  timer: '心理計時王',
  jinx: '異口同聲',
  fibbage: '瞎掰王',
  undercover: '誰是臥底'
};

// 1. 少數決／默契二選一題庫（芒果醬＋日常破冰）
const MINORITY_BANK = [
  { q: '跨年專場安可只能唱一首，你想聽？', a: '我喜歡你', b: '戰神阿基里斯' },
  { q: '聽團現場你平常站哪裡？', a: '衝前排開圈跳爆', b: '中後排舒服搖擺' },
  { q: '宵夜只能選一樣，你選？', a: '鹹酥雞配九層塔', b: '熱騰騰滷味' },
  { q: '手搖飲甜度派別？', a: '微糖以上才好喝', b: '無糖才是王道' },
  { q: '看戶外音樂祭突然下大雨？', a: '穿雨衣淋雨照衝', b: '躲帳篷邊聽邊看' },
  { q: '滷肉飯靈魂配菜？', a: '半熟荷包蛋', b: '入味滷蛋＋筍絲' },
  { q: '如果中樂透一億，第一件事？', a: '立刻提離職爽玩', b: '先存起來裝沒事' },
  { q: '出門聽團最怕遇到哪件事？', a: '手機電量剩 5%', b: '忘記帶門票／證件' },
  { q: '芒果醬的歌你最常在哪種時候聽？', a: '通勤上班提神', b: '半夜emo循環' },
  { q: '買周邊你屬於哪一派？', a: '毛巾必收（現場甩）', b: '衣服／小物實用派' },
  { q: '火鍋沾醬一定要加？', a: '沙茶醬＋蒜泥', b: '清爽醬油＋蔥花' },
  { q: '跟朋友約吃飯，對方遲到 15 分鐘？', a: '完全沒差慢慢來', b: '心裡已經在倒數' },
  { q: '冬天最幸福的事？', a: '窩棉被滑手機', b: '吃滾燙麻辣鍋' },
  { q: '去 KTV 必點的收尾歌風？', a: '嗨爆全場搖滾樂', b: '全場大合唱抒情歌' },
  { q: '旅行你是哪一派？', a: '行程表排到每一小時', b: '睡到自然醒隨緣走' },
  { q: '排隊進場無聊時你都在幹嘛？', a: '滑手機／玩聊天室', b: '跟旁邊小果子搭話' },
  { q: '早餐店飲料信仰？', a: '大冰奶（腸胃挑戰）', b: '冰紅茶／豆漿' },
  { q: '看演唱會手機錄影派別？', a: '全程收起來用眼睛看', b: '最愛的那首錄個30秒' }
];

// 2. 異口同聲（聯想詞對對碰）提示詞庫
const JINX_PROMPTS = [
  '夏天', '便利商店', '演唱會', '芒果醬', '宵夜', '跨年', '下雨天', '早餐店',
  '吉他', '海邊', '夜市', '泡麵', '咖啡廳', '週末', '高中', '捷運',
  '火鍋', '貓咪', '手搖飲', 'KTV', '旅行', '熬夜', '星期一', '烤肉'
];

// 3. 瞎掰王（偽冷知識猜真假）題庫
const FIBBAGE_BANK = [
  { q: '芒果醬早期在地下室練團與創作的起點空間，叫什麼名字？', ans: '小肉舖' },
  { q: '郭佐治國中時曾把對愛情的渴望投射在哪一種食物上，還寫了一堆情詩？', ans: '奶油口味車輪餅' },
  { q: '章魚身體裡總共有幾顆心臟？', ans: '3顆' },
  { q: '日本法律規定，哪種動物不能在北海道被當作一般寵物隨意棄養且被稱為雪之妖精？', ans: '銀喉長尾山雀' },
  { q: '歷史上最短的一場戰爭（英桑戰爭）只打了大約多久就結束？', ans: '38分鐘' },
  { q: '香蕉在植物學分類上，其實屬於哪一種果實？', ans: '漿果' },
  { q: '世界上唯一不會變質過期的天然食物是什麼？', ans: '蜂蜜' },
  { q: '無尾熊的指紋跟哪一種生物極度相似，連顯微鏡都難以分辨？', ans: '人類' },
  { q: '在太空站裡，太空人沒辦法自然做到哪一個日常生理反應？', ans: '打嗝' },
  { q: '「夏威夷披薩」其實是哪一個國家的人發明的？', ans: '加拿大' },
  { q: '長頸鹿的舌頭是什麼顏色的（為了防曬）？', ans: '紫黑色' },
  { q: '企鵝向心儀對象求婚時，通常會送給對方什麼東西？', ans: '光滑的小石頭' },
  { q: '人類剛出生時大約有 300 塊骨頭，長大成人後會癒合成幾塊？', ans: '206塊' },
  { q: '在瑞士，只養「一隻」哪種寵物是違法的（怕牠孤單）？', ans: '天竺鼠' },
  { q: '台灣便利商店最早引進的 24 小時現煮熱食經典品項之一「關東煮」，在日文原本叫什麼？', ans: '御田' }
];

// 4. 誰是臥底（芒果醬＋日常詞對）
const UNDERCOVER_PAIRS = [
  ['夏夜晚風', '冬日暖陽'],
  ['小肉舖', '燒肉店'],
  ['芒果冰', '草莓冰'],
  ['滷肉飯', '控肉飯'],
  ['珍珠奶茶', '烏龍拿鐵'],
  ['吉他', '貝斯'],
  ['夜市', '菜市場'],
  ['跨年', '過年'],
  ['鹹酥雞', '雞排'],
  ['演唱會', '音樂祭'],
  ['泡麵', '拉麵'],
  ['捷運', '高鐵'],
  ['雨衣', '雨傘'],
  ['咖啡', '紅茶'],
  ['火鍋', '薑母鴨'],
  ['貓咪', '狗狗'],
  ['口罩', '墨鏡'],
  ['吉他手', '鼓手']
];

function shuffleArr(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function normWord(s) {
  return String(s || '').normalize('NFKC').trim().toLowerCase().replace(/[\s\p{P}]+/gu, '');
}

export function initExtraGames(ctx) {
  const { S, db, ref, set, update, serverNow, esc, ic, showToast, canControlGame, getEligibleGamePlayers, beginGameRecruit, pushSysMsg, isEventRoom } = ctx;

  // ===== 啟動邏輯（7 秒招募結束後由 launchGameAfterRecruit 呼叫） =====
  async function launchExtraGame(g, joinedUids, names) {
    const now = serverNow();
    const base = {
      type: g.type,
      inviteId: g.inviteId || ('g_' + now),
      startedBy: g.startedBy || S.uid,
      activeUids: joinedUids,
      names,
      scores: Object.fromEntries(joinedUids.map(u => [u, 0]))
    };

    if (g.type === 'minority') {
      const qOrder = shuffleArr(MINORITY_BANK.map((_, i) => i)).slice(0, 3);
      const q = MINORITY_BANK[qOrder[0]];
      await set(ref(db, `rooms/${S.roomId}/game`), Object.assign(base, {
        phase: 'picking',
        rule: g.rule || 'minority', // 'minority'（選少數得分）or 'majority'（默契多數得分）
        round: 1,
        totalRounds: 3,
        qOrder,
        curQ: q,
        deadline: now + 10500,
        picks: null,
        lastSummary: ''
      }));
      return true;
    }

    if (g.type === 'timer') {
      const targetSec = Number(g.targetSec) || 7;
      await set(ref(db, `rooms/${S.roomId}/game`), Object.assign(base, {
        phase: 'running',
        targetSec,
        startAt: now + 1200,
        deadline: now + 1200 + (targetSec + 5) * 1000,
        stops: null
      }));
      return true;
    }

    if (g.type === 'jinx') {
      const prompts = shuffleArr(JINX_PROMPTS).slice(0, 3);
      await set(ref(db, `rooms/${S.roomId}/game`), Object.assign(base, {
        phase: 'typing',
        round: 1,
        totalRounds: 3,
        prompts,
        prompt: prompts[0],
        deadline: now + 13500,
        words: null,
        lastMatches: null
      }));
      return true;
    }

    if (g.type === 'fibbage') {
      const qOrder = shuffleArr(FIBBAGE_BANK.map((_, i) => i)).slice(0, 3);
      const item = FIBBAGE_BANK[qOrder[0]];
      await set(ref(db, `rooms/${S.roomId}/game`), Object.assign(base, {
        phase: 'writing',
        round: 1,
        totalRounds: 3,
        qOrder,
        curQ: item,
        deadline: now + 26000,
        fakes: null,
        options: null,
        votes: null,
        lastSummary: ''
      }));
      return true;
    }

    if (g.type === 'undercover') {
      const pair = UNDERCOVER_PAIRS[Math.floor(Math.random() * UNDERCOVER_PAIRS.length)];
      const swap = Math.random() < 0.5;
      const civWord = swap ? pair[1] : pair[0];
      const spyWord = swap ? pair[0] : pair[1];
      const spyUid = joinedUids[Math.floor(Math.random() * joinedUids.length)];
      const words = {};
      joinedUids.forEach(u => { words[u] = (u === spyUid) ? spyWord : civWord; });
      await set(ref(db, `rooms/${S.roomId}/game`), Object.assign(base, {
        phase: 'describe',
        round: 1,
        aliveUids: joinedUids,
        spyUid,
        civWord,
        spyWord,
        words,
        deadline: now + 36000,
        votes: null,
        lastMsg: '請先偷看自己的詞，並在下方聊天室用一句話形容（別直接講出那個詞）！'
      }));
      return true;
    }

    return false;
  }

  // ===== 渲染入口 =====
  function renderExtraGameStage(root, g) {
    if (g.type === 'minority') { renderMinority(root, g); return true; }
    if (g.type === 'timer') { renderTimer(root, g); return true; }
    if (g.type === 'jinx') { renderJinx(root, g); return true; }
    if (g.type === 'fibbage') { renderFibbage(root, g); return true; }
    if (g.type === 'undercover') { renderUndercover(root, g); return true; }
    return false;
  }

  // --- 1. 少數決／默契二選一 ---
  function renderMinority(root, g) {
    const host = canControlGame(), eligible = getEligibleGamePlayers();
    const rule = g.rule || 'minority';
    if (!g.phase || g.phase === 'idle') {
      root.innerHTML = `
        <div class="rm-card-title" style="margin-bottom:0.35rem;">${ic('scale')} 少數決／默契二選一（3 回合）</div>
        <p class="rm-sub" style="margin-bottom:0.65rem;">10 秒盲選二選一，開票瞬間看全場默契！可參賽 <strong>${eligible.length}</strong> 人。</p>
        ${host ? `
          <div class="rm-seg-group" style="margin-bottom:0.65rem;">
            <button type="button" class="rm-seg-btn ${rule === 'minority' ? 'active' : ''}" onclick="setExtraCfg('rule','minority')">少數決（選少數得分）</button>
            <button type="button" class="rm-seg-btn ${rule === 'majority' ? 'active' : ''}" onclick="setExtraCfg('rule','majority')">默契王（選多數得分）</button>
          </div>
          <button type="button" class="rm-btn primary full" ${eligible.length < 2 ? 'disabled' : ''} onclick="startExtraGame('minority')">${eligible.length < 2 ? '至少需要 2 位玩家' : '發起二選一（7 秒招募）'}</button>
        ` : `<div class="rm-sub" style="text-align:center;">等待開始二選一...</div>`}
      `;
      return;
    }

    const q = g.curQ || {};
    const active = g.activeUids || [], picks = g.picks || {}, myPick = picks[S.uid], amPlaying = active.includes(S.uid);
    const names = g.names || {};
    if (g.phase === 'picking') {
      const rem = Math.max(0, Math.ceil(((g.deadline || 0) - serverNow()) / 1000));
      root.innerHTML = `
        <div class="rm-card-head" style="margin-bottom:0.3rem;">
          <span class="rm-tag live">第 ${g.round}/${g.totalRounds || 3} 題 · ${rule === 'minority' ? '少數得分' : '多數得分'}</span>
          <span class="rm-tag mono" id="ex-timer">${rem} 秒</span>
        </div>
        <div style="font-weight:900;font-size:0.92rem;margin-bottom:0.6rem;">${esc(q.q)}</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.45rem;">
          <button type="button" class="rm-btn ${myPick === 'A' ? 'primary' : 'outline'}" ${(!amPlaying || myPick) ? 'disabled' : ''} onclick="pickMinority('A')">A. ${esc(q.a)}</button>
          <button type="button" class="rm-btn ${myPick === 'B' ? 'primary' : 'outline'}" ${(!amPlaying || myPick) ? 'disabled' : ''} onclick="pickMinority('B')">B. ${esc(q.b)}</button>
        </div>
        <div class="rm-sub" style="margin-top:0.45rem;text-align:center;">已作答 ${Object.keys(picks).length} / ${active.length} 人${myPick ? `（你已選 ${myPick}）` : ''}</div>
      `;
      return;
    }

    const cntA = Object.values(picks).filter(v => v === 'A').length;
    const cntB = Object.values(picks).filter(v => v === 'B').length;
    const tot = Math.max(1, cntA + cntB);
    const pctA = Math.round((cntA / tot) * 100), pctB = 100 - pctA;
    const sb = Object.entries(g.scores || {}).sort((a, b) => b[1] - a[1]);
    root.innerHTML = `
      <div class="rm-card-head" style="margin-bottom:0.3rem;">
        <span class="rm-tag live">${g.phase === 'over' ? '最終結算' : `第 ${g.round} 題開票`}</span>
        ${host ? `<button type="button" class="rm-chip-btn" onclick="resetCurrentGame()">回設定</button>` : ''}
      </div>
      <div style="font-weight:800;font-size:0.86rem;margin-bottom:0.4rem;">${esc(q.q)}</div>
      <div style="font-size:0.78rem;margin-bottom:0.45rem;display:grid;gap:0.28rem;">
        <div><strong>A. ${esc(q.a)}</strong>：${cntA} 票 (${pctA}%)</div>
        <div><strong>B. ${esc(q.b)}</strong>：${cntB} 票 (${pctB}%)</div>
      </div>
      <div class="rm-sub" style="color:var(--accent-dark);font-weight:800;margin-bottom:0.45rem;">${esc(g.lastSummary || '')}</div>
      <div class="rm-score-list">${sb.slice(0, 5).map(([u, sc], i) => `<div class="rm-score-row"><span><strong>#${i + 1}</strong> ${esc(names[u] || '玩家')}</span><span class="mono">${sc} 分</span></div>`).join('')}</div>
      ${host && g.phase === 'reveal' ? `<button type="button" class="rm-btn primary full" style="margin-top:0.55rem;" onclick="nextMinorityRound()">下一題</button>` : ''}
      ${host && g.phase === 'over' ? `<button type="button" class="rm-btn primary full" style="margin-top:0.55rem;" onclick="startExtraGame('minority')">再來一局</button>` : ''}
    `;
  }

  // --- 2. 心理計時王（Stop the Timer） ---
  function renderTimer(root, g) {
    const host = canControlGame(), eligible = getEligibleGamePlayers();
    const targetSec = Number(g.targetSec) || 7;
    if (!g.phase || g.phase === 'idle') {
      root.innerHTML = `
        <div class="rm-card-title" style="margin-bottom:0.35rem;">${ic('timer')} 心理計時王（盲測秒數）</div>
        <p class="rm-sub" style="margin-bottom:0.6rem;">純點按鈕、0 打字！2 秒後計時隱藏成 <code>??.??</code>，憑內心節奏在最接近目標秒數時按下停止！可參賽 <strong>${eligible.length}</strong> 人。</p>
        ${host ? `
          <div class="rm-seg-group" style="margin-bottom:0.65rem;">
            <button type="button" class="rm-seg-btn ${targetSec === 5 ? 'active' : ''}" onclick="setExtraCfg('targetSec',5)">5.00 秒</button>
            <button type="button" class="rm-seg-btn ${targetSec === 7 ? 'active' : ''}" onclick="setExtraCfg('targetSec',7)">7.00 秒</button>
            <button type="button" class="rm-seg-btn ${targetSec === 10 ? 'active' : ''}" onclick="setExtraCfg('targetSec',10)">10.00 秒</button>
          </div>
          <button type="button" class="rm-btn primary full" onclick="startExtraGame('timer')">發起心理計時（7 秒招募）</button>
        ` : `<div class="rm-sub" style="text-align:center;">等待開始心理計時王...</div>`}
      `;
      return;
    }

    const active = g.activeUids || [], stops = g.stops || {}, names = g.names || {};
    const myStop = stops[S.uid], amPlaying = active.includes(S.uid);
    if (g.phase === 'running') {
      const now = serverNow();
      const elapsed = (now - (g.startAt || now)) / 1000;
      const disp = elapsed < 0 ? '預備...' : (elapsed < 2 ? elapsed.toFixed(2) + ' 秒' : '??.?? 秒');
      root.innerHTML = `
        <div class="rm-card-head" style="margin-bottom:0.35rem;">
          <span class="rm-tag live">目標：${targetSec.toFixed(2)} 秒</span>
          <span class="rm-tag mono">${Object.keys(stops).length} / ${active.length} 已停</span>
        </div>
        <div id="ex-stop-clock" class="mono" style="text-align:center;font-size:1.9rem;font-weight:900;color:var(--accent);margin:0.35rem 0 0.65rem;">${myStop !== undefined ? `已鎖定 (${Number(myStop).toFixed(2)}s)` : disp}</div>
        <button type="button" id="ex-stop-btn" class="rm-btn primary full" style="padding:0.85rem;font-size:1rem;" ${(!amPlaying || myStop !== undefined || elapsed < 0) ? 'disabled' : ''} onclick="tapStopTimer()">
          ${myStop !== undefined ? '已停錶，等待開牌...' : (elapsed < 0 ? '即將開始...' : `感覺到 ${targetSec}.00 秒了！按下停止`)}
        </button>
      `;
      return;
    }

    const ranked = active.map(u => {
      const v = stops[u];
      const diff = v !== undefined ? Math.abs(v - targetSec) : 999;
      return { uid: u, name: names[u] || '玩家', val: v, diff };
    }).sort((a, b) => a.diff - b.diff);

    root.innerHTML = `
      <div class="rm-card-head" style="margin-bottom:0.35rem;">
        <span class="rm-tag live">開牌結算 · 目標 ${targetSec.toFixed(2)} 秒</span>
        ${host ? `<button type="button" class="rm-chip-btn" onclick="resetCurrentGame()">回設定</button>` : ''}
      </div>
      <div class="rm-score-list">
        ${ranked.map((r, i) => `<div class="rm-score-row">
          <span><strong>#${i + 1}</strong> ${esc(r.name)}</span>
          <span class="mono" style="color:${i === 0 ? 'var(--ok)' : 'var(--muted)'};">${r.val !== undefined ? `${r.val.toFixed(2)}s（差 ${r.diff.toFixed(2)}s）` : '逾時未按'}</span>
        </div>`).join('')}
      </div>
      ${host ? `<button type="button" class="rm-btn primary full" style="margin-top:0.55rem;" onclick="startExtraGame('timer')">再挑戰一次</button>` : ''}
    `;
  }

  // --- 3. 異口同聲（聯想對對碰） ---
  function renderJinx(root, g) {
    const host = canControlGame(), eligible = getEligibleGamePlayers();
    if (!g.phase || g.phase === 'idle') {
      root.innerHTML = `
        <div class="rm-card-title" style="margin-bottom:0.35rem;">${ic('sparkles')} 異口同聲（聯想對對碰）</div>
        <p class="rm-sub" style="margin-bottom:0.65rem;">看到提示詞後 13 秒內輸入「第一個聯想到的詞」（2–4 字），跟任一位玩家寫出<strong>一模一樣的詞</strong>就電波配對成功得分！可參賽 <strong>${eligible.length}</strong> 人。</p>
        ${host ? `<button type="button" class="rm-btn primary full" ${eligible.length < 2 ? 'disabled' : ''} onclick="startExtraGame('jinx')">${eligible.length < 2 ? '至少需要 2 位玩家' : '發起異口同聲（7 秒招募）'}</button>` : `<div class="rm-sub" style="text-align:center;">等待開始異口同聲...</div>`}
      `;
      return;
    }

    const active = g.activeUids || [], words = g.words || {}, names = g.names || {};
    const myWord = words[S.uid], amPlaying = active.includes(S.uid);
    if (g.phase === 'typing') {
      const rem = Math.max(0, Math.ceil(((g.deadline || 0) - serverNow()) / 1000));
      root.innerHTML = `
        <div class="rm-card-head" style="margin-bottom:0.3rem;">
          <span class="rm-tag live">第 ${g.round}/${g.totalRounds || 3} 題</span>
          <span class="rm-tag mono" id="ex-timer">${rem} 秒</span>
        </div>
        <div style="text-align:center;margin:0.35rem 0 0.55rem;">
          <div style="font-size:0.72rem;color:var(--muted);">看到這個詞，你第一個想到什麼？</div>
          <div style="font-size:1.45rem;font-weight:900;color:var(--accent);margin-top:2px;">「${esc(g.prompt)}」</div>
        </div>
        ${amPlaying && !myWord ? `
          <form style="display:flex;gap:0.4rem;" onsubmit="event.preventDefault(); submitJinxWord();">
            <input type="text" id="ex-jinx-inp" class="rm-input" maxlength="10" placeholder="輸入 1 個聯想詞..." autocomplete="off">
            <button type="submit" class="rm-btn primary">送出</button>
          </form>
        ` : `<div class="rm-sub" style="text-align:center;font-weight:800;color:var(--ok);">${myWord ? `已鎖定「${esc(myWord)}」，等待其他人...` : '旁觀中...'}</div>`}
        <div class="rm-sub" style="margin-top:0.35rem;text-align:center;">已送出 ${Object.keys(words).length} / ${active.length} 人</div>
      `;
      return;
    }

    const groups = g.lastMatches || [];
    const sb = Object.entries(g.scores || {}).sort((a, b) => b[1] - a[1]);
    root.innerHTML = `
      <div class="rm-card-head" style="margin-bottom:0.3rem;">
        <span class="rm-tag live">${g.phase === 'over' ? '最終結算' : `「${esc(g.prompt)}」電波開牌`}</span>
        ${host ? `<button type="button" class="rm-chip-btn" onclick="resetCurrentGame()">回設定</button>` : ''}
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:0.35rem;margin-bottom:0.5rem;">
        ${groups.length ? groups.map(gr => `
          <span class="rm-tag ${gr.matched ? 'live' : ''}" style="padding:0.25rem 0.5rem;">
            ${gr.matched ? '⚡ ' : ''}<strong>${esc(gr.word)}</strong>（${gr.who.map(w => esc(w)).join('、')}）
          </span>`).join('') : '<span class="rm-sub">本題無人作答</span>'}
      </div>
      <div class="rm-score-list">${sb.slice(0, 5).map(([u, sc], i) => `<div class="rm-score-row"><span><strong>#${i + 1}</strong> ${esc(names[u] || '玩家')}</span><span class="mono">${sc} 分</span></div>`).join('')}</div>
      ${host && g.phase === 'reveal' ? `<button type="button" class="rm-btn primary full" style="margin-top:0.55rem;" onclick="nextJinxRound()">下一題</button>` : ''}
      ${host && g.phase === 'over' ? `<button type="button" class="rm-btn primary full" style="margin-top:0.55rem;" onclick="startExtraGame('jinx')">再來一局</button>` : ''}
    `;
  }

  // --- 4. 瞎掰王（偽冷知識猜真假） ---
  function renderFibbage(root, g) {
    const host = canControlGame(), eligible = getEligibleGamePlayers();
    if (!g.phase || g.phase === 'idle') {
      root.innerHTML = `
        <div class="rm-card-title" style="margin-bottom:0.35rem;">${ic('mask')} 瞎掰王（偽冷知識猜真假）</div>
        <p class="rm-sub" style="margin-bottom:0.65rem;">先有 25 秒掰一個像真的假答案，再把「正解＋大家的瞎掰」混在一起盲投！猜中正解 +2 分，每騙倒 1 人投你的假答案 +1 分！可參賽 <strong>${eligible.length}</strong> 人。</p>
        ${host ? `<button type="button" class="rm-btn primary full" ${eligible.length < 2 ? 'disabled' : ''} onclick="startExtraGame('fibbage')">${eligible.length < 2 ? '至少需要 2 位玩家' : '發起瞎掰王（7 秒招募）'}</button>` : `<div class="rm-sub" style="text-align:center;">等待開始瞎掰王...</div>`}
      `;
      return;
    }

    const q = g.curQ || {}, active = g.activeUids || [], names = g.names || {};
    const amPlaying = active.includes(S.uid);
    if (g.phase === 'writing') {
      const rem = Math.max(0, Math.ceil(((g.deadline || 0) - serverNow()) / 1000));
      const fakes = g.fakes || {}, myFake = fakes[S.uid];
      root.innerHTML = `
        <div class="rm-card-head" style="margin-bottom:0.3rem;">
          <span class="rm-tag live">第 ${g.round}/${g.totalRounds || 3} 題 · 掰假答案階段</span>
          <span class="rm-tag mono" id="ex-timer">${rem} 秒</span>
        </div>
        <div style="font-weight:900;font-size:0.88rem;margin-bottom:0.55rem;">${esc(q.q)}</div>
        ${amPlaying && !myFake ? `
          <form style="display:flex;gap:0.4rem;" onsubmit="event.preventDefault(); submitFibbageFake();">
            <input type="text" id="ex-fib-inp" class="rm-input" maxlength="20" placeholder="掰一個超像真的假答案..." autocomplete="off">
            <button type="submit" class="rm-btn primary">送出</button>
          </form>
        ` : `<div class="rm-sub" style="text-align:center;font-weight:800;color:var(--ok);">${myFake ? `已送出瞎掰：「${esc(myFake)}」，等待開投...` : '旁觀中...'}</div>`}
        <div class="rm-sub" style="margin-top:0.35rem;text-align:center;">已交卷 ${Object.keys(fakes).length} / ${active.length} 人</div>
      `;
      return;
    }

    if (g.phase === 'voting') {
      const rem = Math.max(0, Math.ceil(((g.deadline || 0) - serverNow()) / 1000));
      const opts = g.options || [], votes = g.votes || {}, myVote = votes[S.uid];
      root.innerHTML = `
        <div class="rm-card-head" style="margin-bottom:0.3rem;">
          <span class="rm-tag live">盲投階段：哪一個才是正解？</span>
          <span class="rm-tag mono" id="ex-timer">${rem} 秒</span>
        </div>
        <div style="font-weight:800;font-size:0.85rem;margin-bottom:0.5rem;">${esc(q.q)}</div>
        <div style="display:grid;gap:0.35rem;">
          ${opts.map((o, idx) => {
            const isMine = o.by === S.uid;
            return `<button type="button" class="rm-btn ${myVote === idx ? 'primary' : 'outline'} full" style="justify-content:flex-start;padding:0.45rem 0.65rem;" ${(!amPlaying || myVote !== undefined || isMine) ? 'disabled' : ''} onclick="voteFibbage(${idx})">${esc(o.text)}${isMine ? '（你掰的）' : ''}</button>`;
          }).join('')}
        </div>
        <div class="rm-sub" style="margin-top:0.35rem;text-align:center;">已投票 ${Object.keys(votes).length} / ${active.length} 人</div>
      `;
      return;
    }

    const opts = g.options || [], votes = g.votes || {};
    const sb = Object.entries(g.scores || {}).sort((a, b) => b[1] - a[1]);
    root.innerHTML = `
      <div class="rm-card-head" style="margin-bottom:0.3rem;">
        <span class="rm-tag live">${g.phase === 'over' ? '最終結算' : '揭曉正解與瞎掰王'}</span>
        ${host ? `<button type="button" class="rm-chip-btn" onclick="resetCurrentGame()">回設定</button>` : ''}
      </div>
      <div style="display:grid;gap:0.28rem;margin-bottom:0.5rem;font-size:0.78rem;">
        ${opts.map((o, idx) => {
          const voters = Object.entries(votes).filter(([, v]) => v === idx).map(([u]) => names[u] || '玩家');
          return `<div style="padding:0.32rem 0.5rem;border-radius:8px;background:${o.isReal ? 'var(--ok-bg)' : 'var(--subtle)'};">
            <strong>${o.isReal ? '✓ 正解：' : `🎭 ${esc(names[o.by] || '玩家')} 掰的：`}${esc(o.text)}</strong>
            ${voters.length ? `<span style="color:var(--muted);">（${voters.map(esc).join('、')} 選了這項）</span>` : ''}
          </div>`;
        }).join('')}
      </div>
      <div class="rm-score-list">${sb.slice(0, 5).map(([u, sc], i) => `<div class="rm-score-row"><span><strong>#${i + 1}</strong> ${esc(names[u] || '玩家')}</span><span class="mono">${sc} 分</span></div>`).join('')}</div>
      ${host && g.phase === 'reveal' ? `<button type="button" class="rm-btn primary full" style="margin-top:0.55rem;" onclick="nextFibbageRound()">下一題</button>` : ''}
      ${host && g.phase === 'over' ? `<button type="button" class="rm-btn primary full" style="margin-top:0.55rem;" onclick="startExtraGame('fibbage')">再來一局</button>` : ''}
    `;
  }

  // --- 5. 誰是臥底 ---
  function renderUndercover(root, g) {
    const host = canControlGame(), eligible = getEligibleGamePlayers();
    if (!g.phase || g.phase === 'idle') {
      root.innerHTML = `
        <div class="rm-card-title" style="margin-bottom:0.35rem;">${ic('eye')} 誰是臥底（芒果醬／日常詞庫）</div>
        <p class="rm-sub" style="margin-bottom:0.65rem;">多數人拿到平民詞、1 位拿到相似臥底詞！先在下方聊天室用一句話形容自己的詞，再投票抓出臥底。可參賽 <strong>${eligible.length}</strong> 人（建議 3 人以上）。</p>
        ${host ? `<button type="button" class="rm-btn primary full" ${eligible.length < 3 ? 'disabled' : ''} onclick="startExtraGame('undercover')">${eligible.length < 3 ? '至少需要 3 位玩家' : '發起誰是臥底（7 秒招募）'}</button>` : `<div class="rm-sub" style="text-align:center;">等待開始誰是臥底...</div>`}
      `;
      return;
    }

    const alive = g.aliveUids || [], names = g.names || {}, words = g.words || {};
    const myWord = words[S.uid], amAlive = alive.includes(S.uid);
    const peeking = Boolean(S._ucPeek && S._ucPeek === g.inviteId);

    if (g.phase === 'describe') {
      const rem = Math.max(0, Math.ceil(((g.deadline || 0) - serverNow()) / 1000));
      root.innerHTML = `
        <div class="rm-card-head" style="margin-bottom:0.35rem;">
          <span class="rm-tag live">第 ${g.round || 1} 輪・聊天室描述階段</span>
          <span class="rm-tag mono" id="ex-timer">${rem} 秒</span>
        </div>
        ${myWord ? `
          <div style="display:flex;align-items:center;justify-content:space-between;background:var(--accent-soft);border:1px solid #FDBA74;border-radius:10px;padding:0.45rem 0.65rem;margin-bottom:0.45rem;">
            <span style="font-size:0.8rem;font-weight:800;">我的秘密詞：<strong style="color:var(--accent-dark);font-size:0.95rem;">${peeking ? esc(myWord) : '●●●●（點右側偷看）'}</strong></span>
            <button type="button" class="rm-chip-btn" onclick="toggleUcPeek('${esc(g.inviteId)}')">${peeking ? '隱藏' : '偷看'}</button>
          </div>
        ` : `<div class="rm-sub" style="margin-bottom:0.4rem;">你目前是旁觀／已出局，請勿劇透！</div>`}
        <div class="rm-sub" style="margin-bottom:0.5rem;">${esc(g.lastMsg || '')}</div>
        ${host ? `<button type="button" class="rm-btn primary full" onclick="advanceUcToVote()">大家形容完了 → 立刻開始投票</button>` : ''}
      `;
      return;
    }

    if (g.phase === 'voting') {
      const rem = Math.max(0, Math.ceil(((g.deadline || 0) - serverNow()) / 1000));
      const votes = g.votes || {}, myVote = votes[S.uid];
      root.innerHTML = `
        <div class="rm-card-head" style="margin-bottom:0.35rem;">
          <span class="rm-tag live">投票抓臥底！誰最可疑？</span>
          <span class="rm-tag mono" id="ex-timer">${rem} 秒</span>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.38rem;">
          ${alive.map(u => `<button type="button" class="rm-btn ${myVote === u ? 'primary' : 'outline'}" ${(!amAlive || myVote || u === S.uid) ? 'disabled' : ''} onclick="voteUndercover('${esc(u)}')">${esc(names[u] || '玩家')}${u === S.uid ? ' (我)' : ''}</button>`).join('')}
        </div>
        <div class="rm-sub" style="margin-top:0.4rem;text-align:center;">已投票 ${Object.keys(votes).length} / ${alive.length} 人</div>
      `;
      return;
    }

    root.innerHTML = `
      <div class="rm-card-head" style="margin-bottom:0.35rem;">
        <span class="rm-tag live">${g.phase === 'over' ? '遊戲結束' : '本輪票選結果'}</span>
        ${host ? `<button type="button" class="rm-chip-btn" onclick="resetCurrentGame()">回設定</button>` : ''}
      </div>
      <div style="font-size:0.86rem;font-weight:800;margin-bottom:0.45rem;">${esc(g.lastMsg || '')}</div>
      ${g.phase === 'over' ? `<div class="rm-sub" style="margin-bottom:0.5rem;">平民詞：<strong>${esc(g.civWord)}</strong> ｜ 臥底詞：<strong>${esc(g.spyWord)}</strong>（臥底是 <strong>${esc(names[g.spyUid] || '玩家')}</strong>）</div>` : ''}
      ${host && g.phase === 'round_result' ? `<button type="button" class="rm-btn primary full" onclick="nextUcRound()">進入下一輪描述</button>` : ''}
      ${host && g.phase === 'over' ? `<button type="button" class="rm-btn primary full" onclick="startExtraGame('undercover')">再來一局</button>` : ''}
    `;
  }

  // ===== 玩家操作 =====
  async function setExtraCfg(k, v) {
    if (S.roomId && canControlGame()) await update(ref(db, `rooms/${S.roomId}/game`), { [k]: v });
  }
  async function startExtraGame(type) {
    const g = (S.roomData && S.roomData.game) || {};
    const extra = {};
    if (type === 'minority') extra.rule = g.rule || 'minority';
    if (type === 'timer') extra.targetSec = Number(g.targetSec) || 7;
    await beginGameRecruit(type, extra);
  }
  async function pickMinority(ab) {
    if (!S.roomId) return;
    await set(ref(db, `rooms/${S.roomId}/game/picks/${S.uid}`), ab).catch(() => {});
  }
  async function nextMinorityRound() {
    const g = S.roomData && S.roomData.game;
    if (!S.roomId || !canControlGame() || !g) return;
    const nextR = (g.round || 1) + 1;
    const q = MINORITY_BANK[(g.qOrder || [])[nextR - 1] || 0];
    await update(ref(db, `rooms/${S.roomId}/game`), { phase: 'picking', round: nextR, curQ: q, deadline: serverNow() + 10500, picks: null, lastSummary: '' });
  }
  async function tapStopTimer() {
    const g = S.roomData && S.roomData.game;
    if (!S.roomId || !g || g.phase !== 'running') return;
    if (g.stops && g.stops[S.uid] !== undefined) return;
    const elapsed = Math.max(0.01, Number(((serverNow() - (g.startAt || serverNow())) / 1000).toFixed(2)));
    await set(ref(db, `rooms/${S.roomId}/game/stops/${S.uid}`), elapsed).catch(() => {});
  }
  async function submitJinxWord() {
    const inp = document.getElementById('ex-jinx-inp');
    const w = (inp && inp.value || '').trim().slice(0, 10);
    if (!w || !S.roomId) return;
    await set(ref(db, `rooms/${S.roomId}/game/words/${S.uid}`), w).catch(() => {});
  }
  async function nextJinxRound() {
    const g = S.roomData && S.roomData.game;
    if (!S.roomId || !canControlGame() || !g) return;
    const nextR = (g.round || 1) + 1;
    await update(ref(db, `rooms/${S.roomId}/game`), { phase: 'typing', round: nextR, prompt: (g.prompts || [])[nextR - 1] || '芒果醬', deadline: serverNow() + 13500, words: null, lastMatches: null });
  }
  async function submitFibbageFake() {
    const g = S.roomData && S.roomData.game;
    const inp = document.getElementById('ex-fib-inp');
    const w = (inp && inp.value || '').trim().slice(0, 20);
    if (!w || !S.roomId || !g) return;
    if (g.curQ && normWord(w) === normWord(g.curQ.ans)) {
      return showToast('太準了！你寫到正解了，請另掰一個假答案！');
    }
    await set(ref(db, `rooms/${S.roomId}/game/fakes/${S.uid}`), w).catch(() => {});
  }
  async function voteFibbage(idx) {
    if (!S.roomId) return;
    await set(ref(db, `rooms/${S.roomId}/game/votes/${S.uid}`), idx).catch(() => {});
  }
  async function nextFibbageRound() {
    const g = S.roomData && S.roomData.game;
    if (!S.roomId || !canControlGame() || !g) return;
    const nextR = (g.round || 1) + 1;
    const item = FIBBAGE_BANK[(g.qOrder || [])[nextR - 1] || 0];
    await update(ref(db, `rooms/${S.roomId}/game`), { phase: 'writing', round: nextR, curQ: item, deadline: serverNow() + 26000, fakes: null, options: null, votes: null });
  }
  function toggleUcPeek(invId) {
    S._ucPeek = (S._ucPeek === invId) ? null : invId;
    if (S.roomData && S.roomData.game) {
      const root = document.getElementById('game-stage-root');
      if (root) renderUndercover(root, S.roomData.game);
    }
  }
  async function advanceUcToVote() {
    if (!S.roomId || !canControlGame()) return;
    await update(ref(db, `rooms/${S.roomId}/game`), { phase: 'voting', deadline: serverNow() + 18500, votes: null });
  }
  async function voteUndercover(targetUid) {
    if (!S.roomId) return;
    await set(ref(db, `rooms/${S.roomId}/game/votes/${S.uid}`), targetUid).catch(() => {});
  }
  async function nextUcRound() {
    const g = S.roomData && S.roomData.game;
    if (!S.roomId || !canControlGame() || !g) return;
    await update(ref(db, `rooms/${S.roomId}/game`), { phase: 'describe', round: (g.round || 1) + 1, deadline: serverNow() + 36000, votes: null, lastMsg: '請針對剛剛的線索，再用一句新形容描述你的詞！' });
  }

  // ===== 100ms 倒數與自動結算 =====
  function tickExtraGame(g, now) {
    if (!g || !g.type) return;
    const tEl = document.getElementById('ex-timer');
    if (tEl && g.deadline) tEl.textContent = `${Math.max(0, Math.ceil((g.deadline - now) / 1000))} 秒`;

    const active = g.activeUids || [];
    const host = canControlGame();

    if (g.type === 'minority' && g.phase === 'picking') {
      const picks = g.picks || {};
      const key = `min_${g.inviteId}_${g.round}`;
      if (host && (Object.keys(picks).length >= active.length || now >= (g.deadline || 0)) && S._exRes !== key) {
        S._exRes = key;
        const cntA = Object.values(picks).filter(v => v === 'A').length;
        const cntB = Object.values(picks).filter(v => v === 'B').length;
        const scores = Object.assign({}, g.scores || {});
        const rule = g.rule || 'minority';
        let winSide = '', msg = '';
        if (cntA === cntB) { msg = '平手！本題不計分。'; }
        else {
          winSide = rule === 'minority' ? (cntA < cntB ? 'A' : 'B') : (cntA > cntB ? 'A' : 'B');
          for (const [u, p] of Object.entries(picks)) if (p === winSide) scores[u] = (scores[u] || 0) + 1;
          msg = `${rule === 'minority' ? '少數決' : '默契王'}勝出：選項 ${winSide} 全部 +1 分！`;
        }
        const over = (g.round || 1) >= (g.totalRounds || 3);
        update(ref(db, `rooms/${S.roomId}/game`), { phase: over ? 'over' : 'reveal', scores, lastSummary: msg }).catch(() => {});
      }
      return;
    }

    if (g.type === 'timer' && g.phase === 'running') {
      const stops = g.stops || {};
      const clk = document.getElementById('ex-stop-clock');
      const btn = document.getElementById('ex-stop-btn');
      const elapsed = (now - (g.startAt || now)) / 1000;
      if (clk && stops[S.uid] === undefined) {
        clk.textContent = elapsed < 0 ? '預備...' : (elapsed < 2 ? elapsed.toFixed(2) + ' 秒' : '??.?? 秒');
      }
      if (btn && stops[S.uid] === undefined && active.includes(S.uid) && elapsed >= 0 && btn.disabled) {
        btn.disabled = false;
        btn.textContent = `感覺到 ${g.targetSec}.00 秒了！按下停止`;
      }
      const key = `tmr_${g.inviteId}`;
      if (host && (Object.keys(stops).length >= active.length || now >= (g.deadline || 0)) && S._exRes !== key) {
        S._exRes = key;
        update(ref(db, `rooms/${S.roomId}/game`), { phase: 'over' }).catch(() => {});
      }
      return;
    }

    if (g.type === 'jinx' && g.phase === 'typing') {
      const words = g.words || {};
      const key = `jnx_${g.inviteId}_${g.round}`;
      if (host && (Object.keys(words).length >= active.length || now >= (g.deadline || 0)) && S._exRes !== key) {
        S._exRes = key;
        const names = g.names || {}, scores = Object.assign({}, g.scores || {});
        const buckets = {};
        for (const [u, w] of Object.entries(words)) {
          const nw = normWord(w);
          if (!nw) continue;
          if (!buckets[nw]) buckets[nw] = { word: w, uids: [], who: [] };
          buckets[nw].uids.push(u);
          buckets[nw].who.push(names[u] || '玩家');
        }
        const groups = Object.values(buckets).map(b => {
          const matched = b.uids.length >= 2;
          if (matched) {
            const pts = b.uids.length === 2 ? 2 : 1;
            b.uids.forEach(u => { scores[u] = (scores[u] || 0) + pts; });
          }
          return { word: b.word, who: b.who, matched };
        }).sort((a, b) => (b.matched ? 1 : 0) - (a.matched ? 1 : 0));
        const over = (g.round || 1) >= (g.totalRounds || 3);
        update(ref(db, `rooms/${S.roomId}/game`), { phase: over ? 'over' : 'reveal', scores, lastMatches: groups }).catch(() => {});
      }
      return;
    }

    if (g.type === 'fibbage' && g.phase === 'writing') {
      const fakes = g.fakes || {};
      const key = `fibw_${g.inviteId}_${g.round}`;
      if (host && (Object.keys(fakes).length >= active.length || now >= (g.deadline || 0)) && S._exRes !== key) {
        S._exRes = key;
        const opts = [{ text: (g.curQ && g.curQ.ans) || '正解', isReal: true, by: '_real' }];
        for (const [u, t] of Object.entries(fakes)) opts.push({ text: t, isReal: false, by: u });
        update(ref(db, `rooms/${S.roomId}/game`), { phase: 'voting', options: shuffleArr(opts), deadline: now + 15500, votes: null }).catch(() => {});
      }
      return;
    }

    if (g.type === 'fibbage' && g.phase === 'voting') {
      const votes = g.votes || {}, opts = g.options || [];
      const key = `fibv_${g.inviteId}_${g.round}`;
      if (host && (Object.keys(votes).length >= active.length || now >= (g.deadline || 0)) && S._exRes !== key) {
        S._exRes = key;
        const scores = Object.assign({}, g.scores || {});
        for (const [u, idx] of Object.entries(votes)) {
          const picked = opts[idx];
          if (!picked) continue;
          if (picked.isReal) scores[u] = (scores[u] || 0) + 2;
          else if (picked.by && picked.by !== u) scores[picked.by] = (scores[picked.by] || 0) + 1;
        }
        const over = (g.round || 1) >= (g.totalRounds || 3);
        update(ref(db, `rooms/${S.roomId}/game`), { phase: over ? 'over' : 'reveal', scores }).catch(() => {});
      }
      return;
    }

    if (g.type === 'undercover' && g.phase === 'describe') {
      const key = `ucd_${g.inviteId}_${g.round}`;
      if (host && now >= (g.deadline || 0) && S._exRes !== key) {
        S._exRes = key;
        update(ref(db, `rooms/${S.roomId}/game`), { phase: 'voting', deadline: now + 18500, votes: null }).catch(() => {});
      }
      return;
    }

    if (g.type === 'undercover' && g.phase === 'voting') {
      const alive = g.aliveUids || [], votes = g.votes || {}, names = g.names || {};
      const key = `ucv_${g.inviteId}_${g.round}`;
      if (host && (Object.keys(votes).length >= alive.length || now >= (g.deadline || 0)) && S._exRes !== key) {
        S._exRes = key;
        const tally = {};
        for (const target of Object.values(votes)) tally[target] = (tally[target] || 0) + 1;
        const sorted = Object.entries(tally).sort((a, b) => b[1] - a[1]);
        if (!sorted.length || (sorted.length >= 2 && sorted[0][1] === sorted[1][1])) {
          update(ref(db, `rooms/${S.roomId}/game`), { phase: 'round_result', lastMsg: '票數平手！無人出局，進入下一輪描述！' }).catch(() => {});
          return;
        }
        const outUid = sorted[0][0];
        const nextAlive = alive.filter(u => u !== outUid);
        if (outUid === g.spyUid) {
          update(ref(db, `rooms/${S.roomId}/game`), { phase: 'over', aliveUids: nextAlive, lastMsg: `🎉 成功抓出臥底「${names[outUid] || '玩家'}」！平民獲勝！` }).catch(() => {});
        } else if (nextAlive.length <= 2) {
          update(ref(db, `rooms/${S.roomId}/game`), { phase: 'over', aliveUids: nextAlive, lastMsg: `😱 「${names[outUid] || '玩家'}」其實是平民！臥底成功存活至最後，臥底獲勝！` }).catch(() => {});
        } else {
          update(ref(db, `rooms/${S.roomId}/game`), { phase: 'round_result', aliveUids: nextAlive, lastMsg: `「${names[outUid] || '玩家'}」被票出（平民）！臥底還藏在裡面，繼續下一輪！` }).catch(() => {});
        }
      }
    }
  }

  Object.assign(window, {
    setExtraCfg, startExtraGame, pickMinority, nextMinorityRound,
    tapStopTimer, submitJinxWord, nextJinxRound,
    submitFibbageFake, voteFibbage, nextFibbageRound,
    toggleUcPeek, advanceUcToVote, voteUndercover, nextUcRound
  });

  return { launchExtraGame, renderExtraGameStage, tickExtraGame };
}
