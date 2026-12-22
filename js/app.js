// CIEL v2.0 — Main UI Controller
import { AI_FUNCTIONS, DOMAINS, MEMORY_CATEGORIES } from './config.js';
import {
  loadState,
  saveState,
  getTotalXP,
  getLevelInfo,
  recordXP,
  advanceSkill,
  getWeakestSkillSummary,
  computeWeeklyAnalytics,
  uid,
  todayISO
} from './state.js';
import { pushStateToCloud, pullStateFromCloud, checkServerHealth } from './db.js';
import { askCiel, generateMissionsAI, evaluateEvidenceAI, generateMorningBriefing } from './core.js';
import { CielVoiceEngine } from './voice.js';

let state = loadState();
let activeTab = 'home';
let activeEvidenceMissionId = null;
let timerSeconds = 25 * 60;
let timerRunning = false;
let timerInterval = null;
let voiceEngine = null;

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toast(msg, ms = 2800) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.add('hidden'), ms);
}

function setCloudBadge(text, ok = false) {
  const els = [document.getElementById('badge-cloud'), document.getElementById('modal-cloud-status')];
  for (const el of els) {
    if (!el) continue;
    el.textContent = text;
    if (el.id === 'badge-cloud') {
      el.className = ok
        ? 'text-[10px] font-semibold px-2 py-0.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
        : 'text-[10px] font-semibold px-2 py-0.5 rounded-full border border-slate-600 bg-slate-800/70 text-slate-300';
    }
  }
}

function updateNetworkBadge() {
  const el = document.getElementById('badge-network');
  if (!el) return;
  if (navigator.onLine) {
    el.textContent = 'ONLINE';
    el.className = 'text-[10px] font-semibold px-2 py-0.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-300';
  } else {
    el.textContent = 'OFFLINE';
    el.className = 'text-[10px] font-semibold px-2 py-0.5 rounded-full border border-rose-500/40 bg-rose-500/15 text-rose-300';
  }
}

function setReactorState(st, label) {
  const r = document.getElementById('btn-reactor');
  const lbl = document.getElementById('reactor-state-label');
  if (r) r.setAttribute('data-state', st);
  const map = {
    idle: 'CIEL CORE • Ожидание',
    initializing: 'CIEL CORE • Инициализация',
    listening: 'CIEL CORE • Слушаю...',
    processing: 'CIEL CORE • Анализ...',
    responding: 'CIEL CORE • Ответ',
    error: 'CIEL CORE • Ошибка'
  };
  if (lbl) lbl.textContent = label || map[st] || map.idle;
}

function showRankUp(rank, level) {
  document.getElementById('rankup-badge').textContent = rank;
  document.getElementById('rankup-text').textContent = `Новый ранг ${rank} • Уровень ${level}`;
  document.getElementById('modal-rankup').classList.remove('hidden');
}

function switchTab(tab) {
  activeTab = tab;
  document.querySelectorAll('.tab-panel').forEach((p) => {
    p.classList.toggle('hidden', p.id !== `tab-${tab}`);
  });
  document.querySelectorAll('.nav-btn').forEach((b) => {
    const active = b.dataset.tab === tab;
    b.classList.toggle('text-cyan-300', active);
    b.classList.toggle('text-slate-400', !active);
  });
  renderAll();
}

function getActiveConversation() {
  let conv = (state.conversations || []).find((c) => c.id === state.activeConversationId);
  if (!conv) {
    conv = { id: 'conv_main', title: 'Основной канал CIEL', aiFunction: state.activeFunction, messages: [], updatedAt: new Date().toISOString() };
    state.conversations = [conv];
    state.activeConversationId = conv.id;
  }
  return conv;
}

function renderHome() {
  const totalXP = getTotalXP(state);
  const info = getLevelInfo(totalXP);
  document.getElementById('hero-rank-label').textContent = `Ранг ${info.rank} • Уровень ${info.level}`;
  document.getElementById('hero-streak').textContent = `🔥 ${state.streak?.count || 0} дн.`;
  document.getElementById('hero-xp').textContent = `${totalXP} XP`;
  document.getElementById('xp-bar-title').textContent = `Уровень ${info.level} • ${info.rankTitle}`;
  document.getElementById('xp-bar-nums').textContent = `${info.xpInLevel} / ${info.xpForNext} XP`;
  document.getElementById('xp-bar-fill').style.width = `${info.progressPct}%`;
  document.getElementById('top-subtitle').textContent = `CIEL CORE • ${state.profile.autonomyMode} • ${state.migratedFromV1 ? 'v1 перенесено' : 'Готово'}`;

  const a = state.assessments || {};
  const setVal = (id, v) => {
    const el = document.getElementById(id);
    if (el && document.activeElement !== el) el.value = v ?? '';
  };
  setVal('inp-reading', a.reading);
  setVal('inp-listening', a.listening);
  setVal('inp-writing', a.writing);
  setVal('inp-speaking', a.speaking);
  setVal('inp-sat', a.satMath);
  setVal('inp-energy', a.energy ?? 7);

  const weakest = getWeakestSkillSummary(state);
  const wb = document.getElementById('weakest-badge');
  if (wb) wb.textContent = weakest ? `Фокус: ${weakest.label} (${weakest.score})` : 'Нет оценок';
}

function renderMissions() {
  const box = document.getElementById('missions-list');
  if (!box) return;
  const list = state.missions || [];
  if (list.length === 0) {
    box.innerHTML = `<div class="holo-card rounded-2xl p-5 text-center text-xs text-slate-400">Миссий пока нет. Нажмите <strong>«ИИ-план»</strong>, чтобы CIEL CORE сформировала персональные задачи на основе ваших целей.</div>`;
    return;
  }
  const statusBadge = {
    proposed: '<span class="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300">Предложено</span>',
    approved: '<span class="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300">В плане</span>',
    in_progress: '<span class="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300">В работе</span>',
    completed: '<span class="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">Выполнено</span>',
    postponed: '<span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-700 text-slate-300">Отложено</span>',
    rejected: '<span class="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300">Отклонено</span>'
  };

  box.innerHTML = list.map((m) => `
    <div class="holo-card rounded-2xl p-3 space-y-2 ${m.status === 'completed' ? 'opacity-75' : ''}">
      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0">
          <div class="text-xs font-bold text-white leading-snug">${esc(m.title)}</div>
          <div class="flex flex-wrap items-center gap-1.5 mt-1">
            ${statusBadge[m.status] || ''}
            <span class="text-[10px] text-amber-300 font-mono">+${m.xpReward} XP</span>
            <span class="text-[10px] text-slate-400">~${m.estimatedMinutes} мин • ${esc(m.difficulty)}</span>
            ${m.verification === 'verified' ? '<span class="text-[10px] text-emerald-300">✓ Evaluator</span>' : ''}
            ${m.verification === 'self_reported' ? '<span class="text-[10px] text-slate-400">Самоотчёт</span>' : ''}
          </div>
        </div>
      </div>
      ${m.description ? `<p class="text-[11px] text-slate-300 leading-snug">${esc(m.description)}</p>` : ''}
      ${m.reason ? `<div class="text-[10px] text-cyan-300/80">Причина: ${esc(m.reason)}</div>` : ''}
      <div class="flex flex-wrap gap-1.5 pt-0.5">
        ${m.status === 'proposed' ? `<button data-act="approve" data-id="${esc(m.id)}" class="m-act px-2.5 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-[11px] font-semibold">Принять</button>` : ''}
        ${(m.status === 'approved' || m.status === 'in_progress') ? `<button data-act="evidence" data-id="${esc(m.id)}" class="m-act px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[11px] font-semibold">Сдать доказательство</button>` : ''}
        ${m.status !== 'completed' && m.status !== 'postponed' ? `<button data-act="postpone" data-id="${esc(m.id)}" class="m-act px-2 py-1 rounded-lg border border-slate-700 text-slate-300 text-[11px]">Позже</button>` : ''}
        ${m.status !== 'completed' && m.status !== 'rejected' ? `<button data-act="reject" data-id="${esc(m.id)}" class="m-act px-2 py-1 rounded-lg border border-rose-500/30 text-rose-300 text-[11px]">Убрать</button>` : ''}
      </div>
    </div>
  `).join('');

  box.querySelectorAll('.m-act').forEach((btn) => {
    btn.addEventListener('click', () => handleMissionAction(btn.dataset.act, btn.dataset.id));
  });
}

function handleMissionAction(act, id) {
  const m = state.missions.find((x) => x.id === id);
  if (!m) return;
  if (act === 'approve') {
    m.status = 'approved';
    saveState(state);
    toast('Миссия добавлена в план.');
    renderMissions();
  } else if (act === 'postpone') {
    m.status = 'postponed';
    saveState(state);
    toast('Миссия отложена.');
    renderMissions();
  } else if (act === 'reject') {
    m.status = 'rejected';
    saveState(state);
    toast('Миссия отклонена.');
    renderMissions();
  } else if (act === 'evidence') {
    activeEvidenceMissionId = id;
    document.getElementById('ev-mission-title').textContent = m.title;
    document.getElementById('ev-mission-criteria').textContent = `Критерий успеха: ${m.successCriteria || 'Опишите результат.'}`;
    document.getElementById('ev-text').value = '';
    document.getElementById('modal-evidence').classList.remove('hidden');
  }
}

function renderSkills() {
  const box = document.getElementById('skills-container');
  if (!box) return;
  box.innerHTML = DOMAINS.map((d) => {
    const skills = Object.values(state.skills || {}).filter((s) => s.domain === d.id);
    const avg = skills.length ? Math.round(skills.reduce((a, s) => a + (s.level - 1) * 100 + Number(s.progressPct || 0), 0) / skills.length) : 0;
    return `
      <div class="holo-card rounded-2xl p-3 space-y-2">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-800" style="color:${d.color}">${d.code}</span>
            <span class="text-xs font-bold text-white">${esc(d.name)}</span>
          </div>
          <span class="text-[10px] text-slate-400">${skills.length} нав. • инд. ${avg}</span>
        </div>
        <div class="space-y-1.5">
          ${skills.map((s) => `
            <div class="bg-slate-900/60 rounded-xl px-2.5 py-1.5">
              <div class="flex items-center justify-between text-[11px]">
                <span class="text-slate-200 font-medium">${esc(s.name)}</span>
                <span class="font-mono text-[10px]" style="color:${d.color}">Lv.${s.level} • ${s.progressPct}%</span>
              </div>
              <div class="w-full h-1.5 rounded-full bg-slate-800 mt-1 overflow-hidden">
                <div class="h-full rounded-full transition-all duration-300" style="width:${Math.min(100, s.progressPct)}%; background:${d.color}"></div>
              </div>
              <div class="text-[9px] text-slate-500 mt-0.5 truncate">${esc(s.lastReason || s.req)}</div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }).join('');
}

function renderAnalytics() {
  const data = computeWeeklyAnalytics(state);
  const kpiBox = document.getElementById('analytics-kpis');
  if (kpiBox) {
    kpiBox.innerHTML = `
      <div class="bg-slate-900/70 rounded-xl p-2 border border-slate-800">
        <div class="text-base font-bold text-cyan-300">${data.completionRate}%</div>
        <div class="text-[10px] text-slate-400">Выполнение</div>
      </div>
      <div class="bg-slate-900/70 rounded-xl p-2 border border-slate-800">
        <div class="text-base font-bold text-emerald-300">${data.verifiedCount}</div>
        <div class="text-[10px] text-slate-400">Проверено ИИ</div>
      </div>
      <div class="bg-slate-900/70 rounded-xl p-2 border border-slate-800">
        <div class="text-base font-bold text-amber-300">${data.actualMinutes}/${data.plannedMinutes}</div>
        <div class="text-[10px] text-slate-400">Факт/план мин</div>
      </div>
    `;
  }

  const chartBox = document.getElementById('analytics-chart');
  if (chartBox) {
    const maxXp = Math.max(40, ...data.days.map((d) => d.xp));
    chartBox.innerHTML = `
      <div class="grid grid-cols-7 gap-1.5 items-end h-28 pt-3">
        ${data.days.map((d) => {
          const h = Math.max(4, Math.round((d.xp / maxXp) * 84));
          return `
            <div class="flex flex-col items-center gap-1">
              <span class="text-[9px] text-cyan-300 font-mono">${d.xp > 0 ? d.xp : ''}</span>
              <div class="w-full rounded-t-md bg-gradient-to-t from-cyan-600/70 to-cyan-300" style="height:${h}px"></div>
              <span class="text-[9px] text-slate-400">${esc(d.label)}</span>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  const goalsBox = document.getElementById('goals-list');
  if (goalsBox) {
    goalsBox.innerHTML = (state.goals || []).map((g) => `
      <div class="bg-slate-900/70 border border-slate-800 rounded-xl p-2.5 space-y-1">
        <div class="flex items-center justify-between text-xs">
          <span class="font-semibold text-white">${esc(g.title)}</span>
          <span class="text-[10px] text-cyan-300">${g.progressPct}%</span>
        </div>
        <div class="text-[10px] text-slate-400">Цель: ${esc(g.targetValue || '—')} • Срок: ${esc(g.deadline || 'не задан')}</div>
        <div class="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
          <div class="h-full bg-cyan-400" style="width:${g.progressPct}%"></div>
        </div>
      </div>
    `).join('');
  }

  const ledgerBox = document.getElementById('xp-ledger-list');
  if (ledgerBox) {
    const txs = [...(state.xpTransactions || [])].reverse().slice(0, 10);
    ledgerBox.innerHTML = txs.length
      ? txs.map((t) => `
          <div class="flex items-center justify-between bg-slate-900/60 rounded-lg px-2.5 py-1.5">
            <span class="text-slate-300 truncate pr-2">${esc(t.reason)}</span>
            <span class="text-amber-300 font-mono shrink-0">+${t.amount} XP</span>
          </div>
        `).join('')
      : '<div class="text-slate-500 text-[11px]">Операций XP пока нет.</div>';
  }
}

function renderAI() {
  const strip = document.getElementById('ai-fn-strip');
  if (strip) {
    strip.innerHTML = AI_FUNCTIONS.map((f) => {
      const active = state.activeFunction === f.id;
      return `<button data-fn="${f.id}" class="fn-btn shrink-0 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border transition ${
        active
          ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
          : 'bg-slate-900/70 border-slate-700 text-slate-400'
      }">${f.name}</button>`;
    }).join('');
    strip.querySelectorAll('.fn-btn').forEach((b) => {
      b.addEventListener('click', () => {
        state.activeFunction = b.dataset.fn;
        saveState(state);
        renderAI();
      });
    });
  }

  const fnMeta = AI_FUNCTIONS.find((f) => f.id === state.activeFunction) || AI_FUNCTIONS[0];
  const fnLabel = document.getElementById('active-fn-label');
  if (fnLabel) fnLabel.textContent = `${fnMeta.name} • ${fnMeta.label}`;

  const langSel = document.getElementById('sel-voice-lang');
  if (langSel) langSel.value = state.profile.voiceLang || 'ru-RU';

  const log = document.getElementById('chat-log');
  if (log) {
    const conv = getActiveConversation();
    if (!conv.messages.length) {
      log.innerHTML = `<div class="text-xs text-slate-400 text-center py-6">Канал <strong>CIEL CORE</strong> готов.<br/>Задайте вопрос текстом или нажмите кнопку микрофона.</div>`;
    } else {
      log.innerHTML = conv.messages.map((m) => {
        const isUser = m.role === 'user';
        return `
          <div class="flex ${isUser ? 'justify-end' : 'justify-start'}">
            <div class="max-w-[88%] rounded-2xl px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap ${
              isUser
                ? 'bg-cyan-500/20 border border-cyan-400/35 text-cyan-100'
                : 'bg-slate-900/90 border border-slate-700/80 text-slate-200'
            }">${esc(m.content)}${!isUser && m.provider ? `<div class="text-[9px] text-slate-500 mt-1">${esc(m.provider)}</div>` : ''}</div>
          </div>
        `;
      }).join('');
      log.scrollTop = log.scrollHeight;
    }
  }
}

function renderMemories() {
  const sel = document.getElementById('mem-category');
  if (sel && sel.options.length === 0) {
    sel.innerHTML = MEMORY_CATEGORIES.map((c) => `<option value="${c.id}">${esc(c.label)}</option>`).join('');
  }
  const box = document.getElementById('memories-list');
  if (!box) return;
  const list = state.memories || [];
  box.innerHTML = list.map((m) => `
    <div class="flex items-start justify-between gap-2 bg-slate-900/70 border border-slate-800 rounded-lg px-2.5 py-1.5 text-[11px] ${m.isOutdated ? 'opacity-50 line-through' : ''}">
      <div class="min-w-0">
        <span class="text-[9px] uppercase text-cyan-300 font-bold">[${esc(m.category)}]</span>
        <span class="text-slate-200 ml-1">${esc(m.content)}</span>
      </div>
      <div class="flex gap-1 shrink-0">
        <button data-mact="toggle" data-id="${esc(m.id)}" class="mem-btn text-amber-300 px-1" title="Устарело">↺</button>
        <button data-mact="del" data-id="${esc(m.id)}" class="mem-btn text-rose-400 px-1" title="Удалить">×</button>
      </div>
    </div>
  `).join('') || '<div class="text-[11px] text-slate-500">Записей пока нет.</div>';

  box.querySelectorAll('.mem-btn').forEach((b) => {
    b.addEventListener('click', () => {
      const id = b.dataset.id;
      if (b.dataset.mact === 'del') {
        state.memories = state.memories.filter((x) => x.id !== id);
      } else {
        const item = state.memories.find((x) => x.id === id);
        if (item) item.isOutdated = !item.isOutdated;
      }
      saveState(state);
      renderMemories();
    });
  });
}

function renderAll() {
  renderHome();
  renderMissions();
  renderSkills();
  renderAnalytics();
  renderAI();
  updateNetworkBadge();
  if (window.lucide?.createIcons) window.lucide.createIcons();
}

async function sendChatMessage(rawText) {
  const text = (rawText || '').trim();
  if (!text) return;
  const conv = getActiveConversation();
  conv.messages.push({ id: uid('msg'), role: 'user', content: text, createdAt: new Date().toISOString() });
  conv.updatedAt = new Date().toISOString();
  saveState(state);
  renderAI();

  setReactorState('processing');
  const res = await askCiel(state, text, state.activeFunction);
  conv.messages.push({
    id: uid('msg'),
    role: 'assistant',
    content: res.reply,
    provider: res.provider,
    aiFunction: state.activeFunction,
    createdAt: new Date().toISOString()
  });
  saveState(state);
  renderAI();

  if (state.profile.ttsEnabled && voiceEngine) {
    voiceEngine.speak(res.reply);
  } else {
    setReactorState(res.ok ? 'idle' : 'error');
    if (!res.ok) setTimeout(() => setReactorState('idle'), 1800);
  }
}

function toggleTimer() {
  const btn = document.getElementById('btn-timer-toggle');
  if (timerRunning) {
    clearInterval(timerInterval);
    timerRunning = false;
    btn.textContent = 'Старт';
    return;
  }
  timerRunning = true;
  btn.textContent = 'Пауза';
  timerInterval = setInterval(() => {
    timerSeconds -= 1;
    if (timerSeconds <= 0) {
      clearInterval(timerInterval);
      timerRunning = false;
      timerSeconds = 25 * 60;
      btn.textContent = 'Старт';
      state.focusStats.sessionsCompleted += 1;
      state.focusStats.totalMinutes += 25;
      const key = `focus_${todayISO()}_${state.focusStats.sessionsCompleted}`;
      const res = recordXP(state, { idempotencyKey: key, amount: 40, source: 'focus_timer', reason: 'Фокус-сессия 25 минут' });
      advanceSkill(state, 'mind_focus', 15, 'Фокус-сессия 25 мин', 'self_report');
      toast('Фокус завершён! +40 XP');
      if (res.rankedUp) showRankUp(res.info.rank, res.info.level);
      renderAll();
    }
    const m = String(Math.floor(timerSeconds / 60)).padStart(2, '0');
    const s = String(timerSeconds % 60).padStart(2, '0');
    document.getElementById('timer-display').textContent = `${m}:${s}`;
  }, 1000);
}

function bindEvents() {
  document.querySelectorAll('.nav-btn').forEach((b) => {
    b.addEventListener('click', () => switchTab(b.dataset.tab));
  });

  document.getElementById('btn-quick-ai').addEventListener('click', () => switchTab('ai'));

  document.getElementById('btn-start-day').addEventListener('click', async () => {
    setReactorState('initializing');
    const res = await generateMorningBriefing(state);
    document.getElementById('briefing-text').textContent = res.reply;
    setReactorState(res.ok ? 'idle' : 'error');
    if (state.profile.ttsEnabled && voiceEngine) voiceEngine.speak(res.reply);
    if (!res.ok) setTimeout(() => setReactorState('idle'), 2000);
  });

  document.getElementById('btn-reactor').addEventListener('click', () => {
    switchTab('ai');
    if (voiceEngine) {
      voiceEngine.state === 'listening' ? voiceEngine.stopListening() : voiceEngine.startListening();
    }
  });

  document.getElementById('btn-timer-toggle').addEventListener('click', toggleTimer);
  document.getElementById('btn-timer-reset').addEventListener('click', () => {
    clearInterval(timerInterval);
    timerRunning = false;
    timerSeconds = 25 * 60;
    document.getElementById('timer-display').textContent = '25:00';
    document.getElementById('btn-timer-toggle').textContent = 'Старт';
  });

  document.getElementById('btn-save-scores').addEventListener('click', () => {
    const read = (id) => {
      const v = document.getElementById(id).value.trim();
      return v === '' ? null : Number(v);
    };
    state.assessments = {
      reading: read('inp-reading'),
      listening: read('inp-listening'),
      writing: read('inp-writing'),
      speaking: read('inp-speaking'),
      satMath: read('inp-sat'),
      energy: read('inp-energy') ?? 7
    };
    state.assessmentHistory.push({ ...state.assessments, recordedAt: new Date().toISOString() });
    saveState(state);
    toast('Оценки сохранены. Приоритет обновлён.');
    renderHome();
  });

  document.getElementById('btn-gen-missions').addEventListener('click', async () => {
    toast('CIEL CORE формирует план миссий...');
    setReactorState('processing');
    const res = await generateMissionsAI(state);
    setReactorState('idle');
    if (!res.ok) {
      toast(res.error || 'Не удалось сгенерировать миссии', 3600);
      return;
    }
    for (const m of res.missions) {
      state.missions.unshift({
        id: uid('mis'),
        ...m,
        status: 'proposed',
        verification: 'pending',
        createdAt: new Date().toISOString(),
        completedAt: null
      });
    }
    saveState(state);
    toast(`Добавлено миссий: ${res.missions.length} (${res.provider})`);
    renderMissions();
  });

  document.getElementById('btn-add-mission').addEventListener('click', () => {
    const inp = document.getElementById('inp-manual-mission');
    const title = inp.value.trim();
    if (!title) return;
    state.missions.unshift({
      id: uid('mis'),
      title,
      description: 'Пользовательская миссия',
      domain: 'academic',
      skillCode: getWeakestSkillSummary(state)?.skillCode || 'mind_focus',
      difficulty: 'B',
      priority: 'high',
      estimatedMinutes: 30,
      xpReward: 45,
      successCriteria: 'Подтвердите выполненный результат.',
      evidenceRequired: 'Текстовый отчёт',
      reason: 'Создано пользователем',
      status: 'approved',
      verification: 'pending',
      origin: 'user',
      createdAt: new Date().toISOString(),
      completedAt: null
    });
    inp.value = '';
    saveState(state);
    renderMissions();
    toast('Миссия добавлена.');
  });

  // Evidence modal
  document.getElementById('btn-close-evidence').addEventListener('click', () => {
    document.getElementById('modal-evidence').classList.add('hidden');
  });
  document.getElementById('btn-submit-evidence').addEventListener('click', async () => {
    const m = state.missions.find((x) => x.id === activeEvidenceMissionId);
    const text = document.getElementById('ev-text').value.trim();
    const type = document.getElementById('ev-type').value;
    if (!m || text.length < 10) {
      toast('Введите подробное доказательство (от 10 символов).');
      return;
    }
    toast('Evaluator проверяет доказательство...');
    const ev = await evaluateEvidenceAI(state, m, text, type);
    state.missionSubmissions.push({
      id: uid('sub'),
      missionId: m.id,
      type,
      evidenceText: text,
      evaluationStatus: ev.evaluationStatus,
      aiFeedback: ev.feedback,
      score: ev.score,
      submittedAt: new Date().toISOString()
    });

    if (ev.evaluationStatus === 'needs_revision') {
      toast(`Нужна доработка: ${ev.feedback}`, 4500);
      saveState(state);
      return;
    }

    m.status = 'completed';
    m.verification = ev.evaluationStatus;
    m.completedAt = new Date().toISOString();
    const xpRes = recordXP(state, {
      idempotencyKey: `mission_${m.id}`,
      amount: m.xpReward,
      source: ev.evaluationStatus === 'verified' ? 'mission_verified' : 'mission_self_report',
      reason: `Миссия: ${m.title}`,
      missionId: m.id
    });
    advanceSkill(state, m.skillCode || 'mind_focus', ev.skillDeltaPct, m.title, ev.evaluationStatus === 'verified' ? 'ai_evaluated' : 'self_report');
    document.getElementById('modal-evidence').classList.add('hidden');
    toast(`${ev.evaluationStatus === 'verified' ? 'Подтверждено ИИ!' : 'Сохранено как самоотчёт.'} +${xpRes.added ? m.xpReward : 0} XP`, 3800);
    if (xpRes.rankedUp) showRankUp(xpRes.info.rank, xpRes.info.level);
    renderAll();
  });

  // Add Goal
  document.getElementById('btn-add-goal').addEventListener('click', () => {
    const title = prompt('Название цели:');
    if (!title || !title.trim()) return;
    const targetValue = prompt('Целевой результат (например, 8.0 или 800):', '') || '';
    state.goals.push({
      id: uid('goal'),
      title: title.trim(),
      domain: 'academic',
      priority: 'main',
      targetValue,
      currentValue: 'В процессе',
      progressPct: 0,
      deadline: '',
      status: 'active'
    });
    saveState(state);
    renderAnalytics();
  });

  // Chat
  document.getElementById('btn-send-chat').addEventListener('click', () => {
    const inp = document.getElementById('inp-chat');
    const v = inp.value;
    inp.value = '';
    sendChatMessage(v);
  });
  document.getElementById('inp-chat').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const v = e.target.value;
      e.target.value = '';
      sendChatMessage(v);
    }
  });
  document.getElementById('btn-mic').addEventListener('click', () => {
    if (!voiceEngine) return;
    voiceEngine.state === 'listening' ? voiceEngine.stopListening() : voiceEngine.startListening();
  });
  document.getElementById('sel-voice-lang').addEventListener('change', (e) => {
    state.profile.voiceLang = e.target.value;
    if (voiceEngine) voiceEngine.setLang(e.target.value);
    saveState(state);
  });

  // Settings modal
  document.getElementById('btn-open-settings').addEventListener('click', () => {
    document.getElementById('set-autonomy').value = state.profile.autonomyMode;
    document.getElementById('set-study-min').value = state.profile.dailyStudyMinutes;
    document.getElementById('set-tts').checked = Boolean(state.profile.ttsEnabled);
    renderMemories();
    document.getElementById('modal-settings').classList.remove('hidden');
  });
  document.getElementById('btn-close-settings').addEventListener('click', () => {
    document.getElementById('modal-settings').classList.add('hidden');
  });
  document.getElementById('btn-save-settings').addEventListener('click', () => {
    state.profile.autonomyMode = document.getElementById('set-autonomy').value;
    state.profile.dailyStudyMinutes = Math.max(15, Number(document.getElementById('set-study-min').value) || 180);
    state.profile.ttsEnabled = document.getElementById('set-tts').checked;
    saveState(state);
    document.getElementById('modal-settings').classList.add('hidden');
    toast('Настройки сохранены.');
    renderHome();
  });
  document.getElementById('btn-add-mem').addEventListener('click', () => {
    const inp = document.getElementById('mem-input');
    const cat = document.getElementById('mem-category').value;
    const text = inp.value.trim();
    if (!text) return;
    state.memories.unshift({
      id: uid('mem'),
      category: cat,
      content: text,
      importance: 4,
      isOutdated: false,
      source: 'user',
      createdAt: new Date().toISOString()
    });
    inp.value = '';
    saveState(state);
    renderMemories();
  });

  // Cloud sync
  document.getElementById('btn-cloud-push').addEventListener('click', async () => {
    setCloudBadge('SYNCING...');
    const res = await pushStateToCloud(state);
    if (res.ok) {
      state.cloudMeta.lastSyncedAt = res.syncedAt;
      saveState(state);
      setCloudBadge('SYNCED', true);
      toast('Данные сохранены в Supabase.');
    } else {
      setCloudBadge('LOCAL', false);
      toast(res.error || 'Ошибка Supabase');
    }
  });
  document.getElementById('btn-cloud-pull').addEventListener('click', async () => {
    setCloudBadge('LOADING...');
    const res = await pullStateFromCloud();
    if (res.ok && res.data) {
      state = { ...state, ...res.data };
      saveState(state);
      setCloudBadge('SYNCED', true);
      toast('Данные загружены из Supabase.');
      renderAll();
    } else if (res.ok && res.empty) {
      setCloudBadge('EMPTY', false);
      toast('В Supabase пока нет сохранённых данных.');
    } else {
      setCloudBadge('LOCAL', false);
      toast(res.error || 'Ошибка загрузки');
    }
  });

  document.getElementById('btn-export-json').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `ciel-backup-${todayISO()}.json`;
    a.click();
    toast('JSON-резервная копия скачана.');
  });

  document.getElementById('btn-close-rankup').addEventListener('click', () => {
    document.getElementById('modal-rankup').classList.add('hidden');
  });

  window.addEventListener('online', updateNetworkBadge);
  window.addEventListener('offline', updateNetworkBadge);
}

async function init() {
  voiceEngine = new CielVoiceEngine({
    canvasEl: document.getElementById('voice-canvas'),
    onStateChange: (st) => setReactorState(st),
    onTranscript: (text) => sendChatMessage(text),
    onError: (msg) => toast(msg, 4000)
  });
  voiceEngine.setLang(state.profile.voiceLang || 'ru-RU');

  bindEvents();
  renderAll();

  // Register Service Worker for offline shell
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  // Check Vercel /api/chat gateway health (safe GET, no secrets exposed)
  const health = await checkServerHealth();
  const gw = document.getElementById('gateway-status');
  if (gw) {
    if (health.offline) gw.textContent = 'API: офлайн';
    else if (health.providers.gemini) gw.textContent = 'API: Gemini ✓';
    else if (health.providers.openrouter) gw.textContent = 'API: OpenRouter ✓';
    else gw.textContent = 'API: ключ не задан';
  }

  if (state.cloudMeta?.lastSyncedAt) setCloudBadge('SYNCED', true);
}

init();
