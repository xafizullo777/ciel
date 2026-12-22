// CIEL CORE — Central AI Orchestration Engine
// Coordinates all 7 AI functions, memory retrieval, conversation context,
// adaptive daily planning, intelligent mission generation, and evidence evaluation.

import { AI_FUNCTIONS, DOMAINS } from './config.js';
import { getTotalXP, getLevelInfo, getWeakestSkillSummary } from './state.js';

function getFnMeta(fnId) {
  return AI_FUNCTIONS.find((f) => f.id === fnId) || AI_FUNCTIONS[0];
}

// Retrieve only the most relevant, non-outdated memories
export function retrieveRelevantMemories(state, queryText = '', limit = 6) {
  const active = (state.memories || []).filter((m) => !m.isOutdated);
  const words = queryText
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 3);

  const scored = active.map((m) => {
    const hay = `${m.category} ${m.content}`.toLowerCase();
    let score = Number(m.importance || 3);
    for (const w of words) {
      if (hay.includes(w)) score += 3;
    }
    return { m, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((x) => x.m);
}

// Build grounded system prompt from REAL stored user data (never invents history)
export function buildSystemPrompt(state, fnId, queryText = '') {
  const fn = getFnMeta(fnId);
  const info = getLevelInfo(getTotalXP(state));
  const weakest = getWeakestSkillSummary(state);
  const memories = retrieveRelevantMemories(state, queryText, 6);
  const activeGoals = (state.goals || []).filter((g) => g.status === 'active').slice(0, 6);
  const pendingMissions = (state.missions || []).filter((m) => m.status === 'approved' || m.status === 'in_progress').slice(0, 5);
  const a = state.assessments || {};

  const memLines = memories.length
    ? memories.map((m) => `- [${m.category}] ${m.content}`).join('\n')
    : '- (Долгосрочная память пока пуста)';

  const goalLines = activeGoals.length
    ? activeGoals.map((g) => `- ${g.title} (цель: ${g.targetValue || '—'}, прогресс: ${g.progressPct}%, срок: ${g.deadline || 'не указан'})`).join('\n')
    : '- (Цели не указаны)';

  const missionLines = pendingMissions.length
    ? pendingMissions.map((m) => `- ${m.title} [${m.difficulty}, ${m.estimatedMinutes} мин]`).join('\n')
    : '- (Активных миссий пока нет)';

  const scoresText = [
    a.reading != null ? `Reading: ${a.reading}` : null,
    a.listening != null ? `Listening: ${a.listening}` : null,
    a.writing != null ? `Writing: ${a.writing}` : null,
    a.speaking != null ? `Speaking: ${a.speaking}` : null,
    a.satMath != null ? `SAT Math: ${a.satMath}` : null,
    a.energy != null ? `Энергия: ${a.energy}/10` : null
  ].filter(Boolean).join(', ') || 'Оценки ещё не введены';

  return [
    'Ты — Манас: Сиэль (CIEL), персональная ИИ-операционная система развития.',
    fn.prompt,
    'Правила честности: опирайся только на факты ниже. Если данных не хватает, прямо скажи об этом и не выдумывай историю. Отвечай кратко, точно и по делу на языке пользователя (русский / узбекский / английский).',
    `Профиль: уровень ${info.level}, ранг ${info.rank} (${info.rankTitle}), XP ${info.totalXP}, серия ${state.streak?.count || 0} дн., доступное время ${state.profile?.dailyStudyMinutes || 180} мин/день, режим ${state.profile?.autonomyMode || 'FULL'}.`,
    `Текущие оценки: ${scoresText}.`,
    weakest ? `Самый слабый зафиксированный навык IELTS: ${weakest.label} (${weakest.score}/9).` : 'Слабый навык IELTS ещё не определён (нет оценок).',
    `Активные цели:\n${goalLines}`,
    `Текущие миссии:\n${missionLines}`,
    `Релевантная долгосрочная память:\n${memLines}`
  ].join('\n\n');
}

async function callBackend({ message, systemPrompt, history = [], mode = 'chat', responseFormat = 'text' }) {
  if (!navigator.onLine) {
    return { ok: false, offline: true, error: 'Вы сейчас офлайн. Для запросов к Gemini нужен интернет.' };
  }
  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, systemPrompt, history, mode, responseFormat })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        code: data?.code || `HTTP_${res.status}`,
        error: data?.error || `Ошибка сервера (HTTP ${res.status}).`
      };
    }
    return {
      ok: true,
      reply: data.reply || '',
      json: data.json || null,
      provider: data.provider || 'vercel'
    };
  } catch (_) {
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      error: 'Не удалось связаться с /api/chat. Проверьте, что сайт запущен на Vercel.'
    };
  }
}

export async function askCiel(state, userText, fnId = state.activeFunction) {
  const conv = (state.conversations || []).find((c) => c.id === state.activeConversationId) || state.conversations[0];
  const history = (conv?.messages || []).slice(-10).map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    text: m.content
  }));
  const systemPrompt = buildSystemPrompt(state, fnId, userText);
  const result = await callBackend({
    message: userText,
    systemPrompt,
    history,
    mode: fnId,
    responseFormat: 'text'
  });

  if (result.ok) return result;

  // Honest offline/unconfigured fallback — NEVER pretends to be real AI reasoning
  const weakest = getWeakestSkillSummary(state);
  const hint = weakest ? `По вашим сохранённым оценкам, приоритет сейчас — ${weakest.label} (${weakest.score}/9).` : 'Введите оценки IELTS/SAT на вкладке «Командный центр», чтобы я видела слабые стороны.';
  return {
    ok: false,
    offline: Boolean(result.offline),
    provider: 'offline-fallback',
    error: result.error,
    reply: `[Офлайн / сервер не настроен] ${result.error}\n\n${hint}`
  };
}

export async function generateMissionsAI(state) {
  const weakest = getWeakestSkillSummary(state);
  const availableMin = Number(state.profile?.dailyStudyMinutes || 180);
  const existingTitles = (state.missions || []).slice(0, 15).map((m) => m.title).join('; ');

  const instruction = `Сгенерируй ровно 3 персонализированные, НЕ дублирующиеся миссии на сегодня (общая длительность <= ${availableMin} мин).
Не повторяй существующие миссии: ${existingTitles || 'нет'}.
Верни СТРОГО JSON-объект такого формата:
{
  "summary": "короткое обоснование приоритета дня (1-2 предложения)",
  "missions": [
    {
      "title": "название миссии",
      "description": "конкретное действие",
      "domain": "academic | int | tech | mind | disc | str | cha | craft | eco",
      "skillCode": "ielts_writing | ielts_reading | ielts_listening | ielts_speaking | sat_math | mind_focus | tech_code | disc_consistency",
      "difficulty": "E | D | C | B | A | S",
      "priority": "critical | high | medium | low",
      "estimatedMinutes": 35,
      "xpReward": 60,
      "successCriteria": "измеримый критерий выполнения",
      "evidenceRequired": "что пользователь должен приложить для проверки",
      "reason": "почему миссия выбрана сейчас"
    }
  ]
}`;

  const systemPrompt = buildSystemPrompt(state, 'planner', 'миссии план дня ielts sat');
  const res = await callBackend({
    message: instruction,
    systemPrompt,
    mode: 'planner',
    responseFormat: 'json'
  });

  if (res.ok && res.json && Array.isArray(res.json.missions) && res.json.missions.length > 0) {
    const validDomains = new Set(DOMAINS.map((d) => d.id));
    const missions = res.json.missions.slice(0, 4).map((m) => ({
      title: String(m.title || 'Учебная миссия').slice(0, 100),
      description: String(m.description || '').slice(0, 360),
      domain: validDomains.has(m.domain) ? m.domain : 'academic',
      skillCode: String(m.skillCode || weakest?.skillCode || 'ielts_writing'),
      difficulty: ['E', 'D', 'C', 'B', 'A', 'S'].includes(m.difficulty) ? m.difficulty : 'B',
      priority: ['critical', 'high', 'medium', 'low'].includes(m.priority) ? m.priority : 'high',
      estimatedMinutes: Math.max(10, Math.min(180, Number(m.estimatedMinutes) || 30)),
      xpReward: Math.max(20, Math.min(200, Number(m.xpReward) || 50)),
      successCriteria: String(m.successCriteria || 'Завершить задачу и записать итог.').slice(0, 220),
      evidenceRequired: String(m.evidenceRequired || 'Краткий отчёт или ответ.').slice(0, 180),
      reason: String(m.reason || 'Сформировано на основе вашего профиля.').slice(0, 220),
      origin: 'ai'
    }));
    return {
      ok: true,
      source: 'ai',
      provider: res.provider,
      summary: String(res.json.summary || 'План сформирован CIEL CORE.'),
      missions
    };
  }

  return {
    ok: false,
    source: 'unavailable',
    error: res.error || 'Не удалось получить структурированный план от Gemini.',
    missions: []
  };
}

export async function evaluateEvidenceAI(state, mission, evidenceText, evidenceType) {
  const prompt = `Оцени доказательство выполнения миссии.
Миссия: "${mission.title}"
Описание: "${mission.description}"
Критерий успеха: "${mission.successCriteria}"
Тип доказательства: ${evidenceType}
Доказательство пользователя: """${evidenceText.slice(0, 2000)}"""

Верни СТРОГО JSON:
{
  "passed": true,
  "score": 80,
  "skillDeltaPct": 12,
  "feedback": "конкретный честный разбор (2-3 предложения)"
}`;

  const systemPrompt = buildSystemPrompt(state, 'evaluator', mission.title);
  const res = await callBackend({
    message: prompt,
    systemPrompt,
    mode: 'evaluator',
    responseFormat: 'json'
  });

  if (res.ok && res.json && typeof res.json.passed === 'boolean') {
    return {
      ok: true,
      evaluationStatus: res.json.passed ? 'verified' : 'needs_revision',
      score: Math.max(0, Math.min(100, Number(res.json.score) || 0)),
      skillDeltaPct: res.json.passed ? Math.max(5, Math.min(25, Number(res.json.skillDeltaPct) || 10)) : 0,
      feedback: String(res.json.feedback || 'Оценка завершена.'),
      provider: res.provider
    };
  }

  return {
    ok: false,
    evaluationStatus: 'self_reported',
    score: null,
    skillDeltaPct: 6,
    feedback: res.error || 'ИИ-проверка недоступна. Сохранено как самоотчёт (не верифицировано ИИ).',
    provider: 'offline'
  };
}

export async function generateMorningBriefing(state) {
  const weakest = getWeakestSkillSummary(state);
  const unfinished = (state.missions || []).filter((m) => m.status === 'approved' || m.status === 'in_progress').length;
  const prompt = 'Пользователь сказал: «Сиэль, начинаем». Дай краткий, живой и собранный брифинг старта дня (3-4 предложения): что сейчас в приоритете по его реальным данным, сколько незавершённых миссий и какой первый шаг сделать прямо сейчас.';
  const res = await askCiel(state, prompt, 'planner');
  if (res.ok) return res;

  const fallbackText = weakest
    ? `Система онлайн. ИИ-сервер сейчас недоступен, но по локальным данным ваш главный приоритет — ${weakest.label} (${weakest.score}/9). Незавершённых миссий: ${unfinished}.`
    : `Система онлайн. ИИ-сервер сейчас недоступен. Незавершённых миссий: ${unfinished}. Введите оценки IELTS/SAT в командном центре для точной диагностики.`;
  return { ok: false, provider: 'offline', reply: fallbackText };
}
