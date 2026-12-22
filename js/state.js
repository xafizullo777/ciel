// CIEL v2.0 — Unified State, Safe Migration from v1, Traceable XP Ledger & Historical Analytics

import {
  STORAGE_KEY_V2,
  LEGACY_STORAGE_KEY_V1,
  RANKS,
  DEFAULT_SKILLS
} from './config.js';

export function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function getLevelInfo(totalXP) {
  const xp = Math.max(0, Number(totalXP) || 0);
  // Progressive leveling curve: level N requires ~120 * N XP increment
  let level = 1;
  let remaining = xp;
  let needed = 120;
  while (remaining >= needed) {
    remaining -= needed;
    level += 1;
    needed = Math.round(120 + (level - 1) * 45);
  }
  let rankObj = RANKS[0];
  for (const r of RANKS) {
    if (xp >= r.minXP) rankObj = r;
  }
  return {
    totalXP: xp,
    level,
    xpInLevel: remaining,
    xpForNext: needed,
    progressPct: Math.min(100, Math.round((remaining / needed) * 100)),
    rank: rankObj.rank,
    rankTitle: rankObj.title,
    rankColor: rankObj.color
  };
}

export function createInitialSkills() {
  const map = {};
  for (const s of DEFAULT_SKILLS) {
    map[s.code] = {
      code: s.code,
      domain: s.domain,
      name: s.name,
      req: s.req,
      level: 1,
      progressPct: 0,
      unlocked: true,
      lastReason: 'Начальное состояние (нет подтверждённых оценок)',
      updatedAt: null
    };
  }
  return map;
}

export function createDefaultState() {
  return {
    schemaVersion: 2,
    migratedFromV1: false,
    profile: {
      name: 'Игрок',
      autonomyMode: 'FULL',
      voiceLang: 'ru-RU',
      ttsEnabled: true,
      dailyStudyMinutes: 180,
      preferredMethods: 'Активное припоминание, разбор ошибок, практика по таймеру',
      activeProjects: ['CIEL Personal AI OS', 'IELTS 8.0+', 'SAT Math 800'],
      prioritiesText: 'IELTS 8.0+, SAT Math 800, дисциплина, восстановление и честный анализ ошибок.'
    },
    goals: [
      {
        id: 'goal_ielts',
        title: 'IELTS 8.0+ (Listening/Reading 8.5–9.0)',
        domain: 'academic',
        priority: 'main',
        targetValue: '8.0+',
        currentValue: 'Не задано',
        progressPct: 0,
        deadline: '2027-02-28',
        status: 'active'
      },
      {
        id: 'goal_sat',
        title: 'SAT Math 800',
        domain: 'academic',
        priority: 'main',
        targetValue: '800',
        currentValue: 'Не задано',
        progressPct: 0,
        deadline: '2027-02-28',
        status: 'active'
      },
      {
        id: 'goal_ciel',
        title: 'Построить и развивать CIEL',
        domain: 'tech',
        priority: 'secondary',
        targetValue: 'CIEL OS + Android',
        currentValue: 'v2.0 Web/PWA',
        progressPct: 35,
        deadline: '',
        status: 'active'
      }
    ],
    assessments: {
      reading: null,
      listening: null,
      writing: null,
      speaking: null,
      satMath: null,
      energy: 7
    },
    assessmentHistory: [],
    skills: createInitialSkills(),
    xpTransactions: [],
    rewardedKeys: {},
    streak: {
      count: 0,
      lastActiveDate: null
    },
    missions: [],
    missionSubmissions: [],
    dailyPlans: [],
    memories: [
      {
        id: 'mem_seed_goals',
        category: 'goal',
        content: 'Главные академические цели: IELTS 8.0+ и SAT Math 800.',
        importance: 5,
        isOutdated: false,
        source: 'system_seed',
        createdAt: new Date().toISOString()
      }
    ],
    conversations: [
      {
        id: 'conv_main',
        title: 'Основной канал CIEL',
        aiFunction: 'planner',
        messages: [],
        updatedAt: new Date().toISOString()
      }
    ],
    activeConversationId: 'conv_main',
    activeFunction: 'planner',
    focusStats: {
      sessionsCompleted: 0,
      totalMinutes: 0
    },
    progressEvents: [],
    cloudMeta: {
      lastSyncedAt: null,
      userEmail: null
    }
  };
}

function migrateFromV1(v1) {
  const next = createDefaultState();
  next.migratedFromV1 = true;

  // Preserve XP as a single traceable migration transaction
  const oldXp = Number(v1?.xp ?? v1?.totalXP ?? 0);
  if (oldXp > 0) {
    next.xpTransactions.push({
      id: uid('tx'),
      idempotencyKey: 'migration_v1_xp',
      amount: oldXp,
      source: 'migration_v1',
      reason: 'Перенос накопленного XP из CIEL v1.x',
      missionId: null,
      createdAt: new Date().toISOString()
    });
    next.rewardedKeys['migration_v1_xp'] = true;
  }

  // Preserve streak
  if (Number(v1?.streak) > 0) {
    next.streak.count = Number(v1.streak);
    next.streak.lastActiveDate = todayISO();
  }

  // Preserve memory text
  if (typeof v1?.memory === 'string' && v1.memory.trim()) {
    next.profile.prioritiesText = v1.memory.trim();
    next.memories.push({
      id: uid('mem'),
      category: 'profile',
      content: v1.memory.trim(),
      importance: 5,
      isOutdated: false,
      source: 'migrated',
      createdAt: new Date().toISOString()
    });
  }

  // Preserve autonomy mode
  if (v1?.autonomyMode === 'FULL' || v1?.autonomyMode === 'BALANCED' || v1?.autonomyMode === 'MANUAL') {
    next.profile.autonomyMode = v1.autonomyMode;
  }

  // Preserve assessment sliders if present
  if (v1?.scores && typeof v1.scores === 'object') {
    for (const k of ['reading', 'listening', 'writing', 'speaking', 'satMath', 'energy']) {
      if (v1.scores[k] !== undefined && v1.scores[k] !== null && v1.scores[k] !== '') {
        next.assessments[k] = Number(v1.scores[k]);
      }
    }
  }

  // Preserve missions (safe mapping)
  if (Array.isArray(v1?.missions)) {
    next.missions = v1.missions.slice(0, 40).map((m) => ({
      id: m.id || uid('mis'),
      title: String(m.title || 'Миссия').slice(0, 120),
      description: String(m.desc || m.description || '').slice(0, 400),
      domain: 'academic',
      skillCode: m.skillCode || 'ielts_writing',
      difficulty: m.diff || 'B',
      priority: m.priority || 'medium',
      estimatedMinutes: Number(m.minutes || 30),
      xpReward: Math.max(0, Number(m.xp || 40)),
      successCriteria: 'Опишите выполненный результат или вставьте ответ.',
      evidenceRequired: 'Текстовый отчёт / результат упражнения',
      reason: 'Перенесено из CIEL v1.x',
      status: m.done ? 'completed' : 'approved',
      verification: m.done ? 'self_reported' : 'pending',
      origin: 'migrated',
      createdAt: new Date().toISOString(),
      completedAt: m.done ? new Date().toISOString() : null
    }));
  }

  // Preserve chat history into active conversation
  if (Array.isArray(v1?.chat) && v1.chat.length > 0) {
    next.conversations[0].messages = v1.chat.slice(-40).map((c) => ({
      id: uid('msg'),
      role: c.role === 'ai' || c.role === 'assistant' ? 'assistant' : 'user',
      content: String(c.text || c.content || ''),
      provider: 'migrated',
      aiFunction: next.activeFunction,
      createdAt: new Date().toISOString()
    }));
  }

  // NOTE: Intentionally do NOT migrate client-side private API keys (security fix)!
  return next;
}

export function loadState() {
  try {
    const rawV2 = localStorage.getItem(STORAGE_KEY_V2);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      const base = createDefaultState();
      return {
        ...base,
        ...parsed,
        profile: { ...base.profile, ...(parsed.profile || {}) },
        assessments: { ...base.assessments, ...(parsed.assessments || {}) },
        skills: { ...base.skills, ...(parsed.skills || {}) },
        streak: { ...base.streak, ...(parsed.streak || {}) },
        focusStats: { ...base.focusStats, ...(parsed.focusStats || {}) },
        cloudMeta: { ...base.cloudMeta, ...(parsed.cloudMeta || {}) }
      };
    }

    const rawV1 = localStorage.getItem(LEGACY_STORAGE_KEY_V1);
    if (rawV1) {
      const migrated = migrateFromV1(JSON.parse(rawV1));
      saveState(migrated);
      return migrated;
    }
  } catch (_) {}

  const fresh = createDefaultState();
  saveState(fresh);
  return fresh;
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY_V2, JSON.stringify(state));
  } catch (_) {}
}

export function getTotalXP(state) {
  return (state.xpTransactions || []).reduce((acc, tx) => acc + (Number(tx.amount) || 0), 0);
}

// Idempotent XP award: prevents duplicate rewards for the same achievement/mission
export function recordXP(state, { idempotencyKey, amount, source, reason, missionId = null }) {
  if (!idempotencyKey || state.rewardedKeys[idempotencyKey]) {
    return { added: false, leveledUp: false, rankedUp: false, info: getLevelInfo(getTotalXP(state)) };
  }
  const prevInfo = getLevelInfo(getTotalXP(state));
  const safeAmount = Math.max(0, Math.round(Number(amount) || 0));

  state.xpTransactions.push({
    id: uid('tx'),
    idempotencyKey,
    amount: safeAmount,
    source: source || 'system',
    reason: reason || 'Прогресс',
    missionId,
    createdAt: new Date().toISOString()
  });
  state.rewardedKeys[idempotencyKey] = true;

  // Update real streak based on actual dates
  const today = todayISO();
  if (state.streak.lastActiveDate !== today) {
    if (state.streak.lastActiveDate) {
      const diffDays = Math.round((new Date(today) - new Date(state.streak.lastActiveDate)) / 86400000);
      state.streak.count = diffDays === 1 ? state.streak.count + 1 : 1;
    } else {
      state.streak.count = 1;
    }
    state.streak.lastActiveDate = today;
  }

  state.progressEvents.push({
    id: uid('ev'),
    type: 'xp_award',
    domain: null,
    value: safeAmount,
    reason,
    createdAt: new Date().toISOString()
  });

  saveState(state);
  const nextInfo = getLevelInfo(getTotalXP(state));
  return {
    added: true,
    amount: safeAmount,
    leveledUp: nextInfo.level > prevInfo.level,
    rankedUp: nextInfo.rank !== prevInfo.rank,
    prevInfo,
    info: nextInfo
  };
}

// Measurable skill progression — never arbitrarily bumps every skill
export function advanceSkill(state, skillCode, deltaPct, reason, source = 'self_report') {
  const sk = state.skills[skillCode];
  if (!sk) return null;
  const safeDelta = Math.max(0, Math.min(35, Number(deltaPct) || 0));
  if (safeDelta === 0) return sk;

  sk.progressPct = Number(sk.progressPct || 0) + safeDelta;
  let leveled = false;
  while (sk.progressPct >= 100) {
    sk.progressPct -= 100;
    sk.level += 1;
    leveled = true;
  }
  sk.progressPct = Math.round(sk.progressPct * 10) / 10;
  sk.lastReason = `${reason} (${source === 'ai_evaluated' ? 'проверено ИИ' : 'самоотчёт'})`;
  sk.updatedAt = new Date().toISOString();

  state.progressEvents.push({
    id: uid('ev'),
    type: 'skill_progress',
    domain: sk.domain,
    skillCode,
    value: safeDelta,
    reason: sk.lastReason,
    createdAt: sk.updatedAt
  });

  saveState(state);
  return { skill: sk, leveled };
}

export function getWeakestSkillSummary(state) {
  const a = state.assessments || {};
  const ieltsCandidates = [
    { key: 'reading', label: 'IELTS Reading', score: a.reading, max: 9, skillCode: 'ielts_reading' },
    { key: 'listening', label: 'IELTS Listening', score: a.listening, max: 9, skillCode: 'ielts_listening' },
    { key: 'writing', label: 'IELTS Writing', score: a.writing, max: 9, skillCode: 'ielts_writing' },
    { key: 'speaking', label: 'IELTS Speaking', score: a.speaking, max: 9, skillCode: 'ielts_speaking' }
  ].filter((c) => c.score !== null && c.score !== undefined && !Number.isNaN(Number(c.score)));

  if (ieltsCandidates.length === 0) {
    return null;
  }
  ieltsCandidates.sort((x, y) => Number(x.score) - Number(y.score));
  return ieltsCandidates[0];
}

export function computeWeeklyAnalytics(state) {
  const days = [];
  const now = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const label = d.toLocaleDateString('ru-RU', { weekday: 'short' });
    days.push({ iso, label, xp: 0, missions: 0 });
  }
  const byIso = Object.fromEntries(days.map((d) => [d.iso, d]));

  for (const tx of state.xpTransactions || []) {
    if (tx.source === 'migration_v1') continue;
    const iso = (tx.createdAt || '').slice(0, 10);
    if (byIso[iso]) byIso[iso].xp += Number(tx.amount) || 0;
  }
  for (const m of state.missions || []) {
    if (m.status === 'completed' && m.completedAt) {
      const iso = m.completedAt.slice(0, 10);
      if (byIso[iso]) byIso[iso].missions += 1;
    }
  }

  const totalMissions = (state.missions || []).filter((m) => m.status !== 'rejected').length;
  const completedMissions = (state.missions || []).filter((m) => m.status === 'completed').length;
  const verifiedCount = (state.missionSubmissions || []).filter((s) => s.evaluationStatus === 'verified').length;

  return {
    days,
    totalMissions,
    completedMissions,
    completionRate: totalMissions > 0 ? Math.round((completedMissions / totalMissions) * 100) : 0,
    verifiedCount,
    plannedMinutes: (state.missions || []).filter((m) => m.status === 'approved' || m.status === 'completed').reduce((s, m) => s + (Number(m.estimatedMinutes) || 0), 0),
    actualMinutes: Number(state.focusStats?.totalMinutes || 0)
  };
}
