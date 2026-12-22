// CIEL v2.0 — Core Configuration, 9 Development Domains, 36 Skills, 7 AI Functions, Ranks

export const APP_VERSION = '2.0.0';
export const APP_NAME = 'CIEL';
export const APP_DISPLAY_NAME = 'Манас: Сиэль';
export const STORAGE_KEY_V2 = 'ciel_system_v2';
export const LEGACY_STORAGE_KEY_V1 = 'ciel_system_v1';

// Public Supabase client endpoint (publishable key only — safe for frontend)
// NEVER place service_role keys or LLM API keys in frontend code!
export const SUPABASE_CONFIG = {
  url: 'https://rgpwdinapcpykvegwlvf.supabase.co',
  publishableKey: 'sb_publishable_RzRjDKwnqLP4z-KpPOcmMw_UfYeLA0I'
};

export const RANKS = [
  { rank: 'E', title: 'Инициатор', minXP: 0, color: '#94a3b8' },
  { rank: 'D', title: 'Искатель', minXP: 250, color: '#38bdf8' },
  { rank: 'C', title: 'Стратег', minXP: 700, color: '#22d3ee' },
  { rank: 'B', title: 'Аналитик', minXP: 1500, color: '#34d399' },
  { rank: 'A', title: 'Архитектор', minXP: 3000, color: '#f59e0b' },
  { rank: 'S', title: 'Манас', minXP: 6000, color: '#fbbf24' }
];

export const AI_FUNCTIONS = [
  {
    id: 'planner',
    name: 'PLANNER',
    label: 'Планировщик',
    icon: 'calendar-check-2',
    desc: 'Дневной план, приоритеты, генерация миссий и распределение времени.',
    prompt: 'Твоя активная роль: PLANNER. Составляй реалистичные дневные планы, расставляй приоритеты по реальным целям и доступному времени пользователя, избегай перегрузки.'
  },
  {
    id: 'analyst',
    name: 'ANALYST',
    label: 'Аналитик',
    icon: 'bar-chart-3',
    desc: 'Анализ слабых сторон, трендов прогресса и сравнение результатов.',
    prompt: 'Твоя активная роль: ANALYST. Опирайся только на реальные данные пользователя (оценки IELTS/SAT, историю миссий, XP). Честно указывай слабые места и не выдумывай историю.'
  },
  {
    id: 'tutor',
    name: 'TUTOR',
    label: 'Наставник',
    icon: 'graduation-cap',
    desc: 'IELTS, SAT Math, математика, программирование и разбор примеров.',
    prompt: 'Твоя активная роль: TUTOR. Объясняй математику, SAT Math, IELTS (Reading/Listening/Writing/Speaking) и программирование кратко, пошагово, с конкретным примером и проверкой понимания.'
  },
  {
    id: 'coach',
    name: 'COACH',
    label: 'Коуч',
    icon: 'flame',
    desc: 'Дисциплина, привычки, фокус и устойчивый ритм без выгорания.',
    prompt: 'Твоя активная роль: COACH. Помогай удерживать дисциплину, возвращаться в фокус и строить устойчивый режим. Без пустой лести — прямо, уважительно и конструктивно.'
  },
  {
    id: 'evaluator',
    name: 'EVALUATOR',
    label: 'Оценщик',
    icon: 'shield-check',
    desc: 'Проверка доказательств выполнения миссий и реального прогресса.',
    prompt: 'Твоя активная роль: EVALUATOR. Оценивай доказательства выполнения миссий строго по критериям успеха. Чётко отличай самоотчёт от подтверждённого результата.'
  },
  {
    id: 'memory',
    name: 'MEMORY',
    label: 'Память',
    icon: 'database',
    desc: 'Сохранение фактов, поиск контекста и сводка ключевых этапов.',
    prompt: 'Твоя активная роль: MEMORY. Выделяй только долгосрочно полезные факты о целях, уровне, предпочтениях и проектах. Не сохраняй случайный шум.'
  },
  {
    id: 'optimizer',
    name: 'OPTIMIZER',
    label: 'Оптимизатор',
    icon: 'sliders-horizontal',
    desc: 'Оптимизация расписания, нагрузки и неэффективных рутин.',
    prompt: 'Твоя активная роль: OPTIMIZER. Находи узкие места в расписании, балансируй учёбу и восстановление, предлагай конкретные улучшения с измеримым эффектом.'
  }
];

export const MEMORY_CATEGORIES = [
  { id: 'profile', label: 'Профиль' },
  { id: 'goal', label: 'Долгосрочная цель' },
  { id: 'academic', label: 'Учёба / Экзамены' },
  { id: 'ability', label: 'Навыки и уровень' },
  { id: 'assessment', label: 'Результаты тестов' },
  { id: 'mission', label: 'Миссии' },
  { id: 'conversation', label: 'Ключевой диалог' },
  { id: 'preference', label: 'Предпочтения' },
  { id: 'milestone', label: 'Достижение' },
  { id: 'project', label: 'Проект' }
];

// 9 Personal Development Domains (preserving all 8 original branches + adding Tech & Engineering)
export const DOMAINS = [
  { id: 'int', code: 'INT', name: 'Интеллект и знания', color: '#22d3ee', icon: 'brain' },
  { id: 'academic', code: 'ACAD', name: 'Академическое превосходство', color: '#38bdf8', icon: 'book-open' },
  { id: 'str', code: 'BIO', name: 'Физическое состояние', color: '#34d399', icon: 'activity' },
  { id: 'mind', code: 'MIND', name: 'Ментальные навыки', color: '#a78bfa', icon: 'sparkles' },
  { id: 'disc', code: 'DISC', name: 'Дисциплина', color: '#f59e0b', icon: 'shield' },
  { id: 'cha', code: 'SOC', name: 'Социальный интеллект', color: '#fb7185', icon: 'users' },
  { id: 'craft', code: 'CREA', name: 'Креативность и ремесло', color: '#f472b6', icon: 'pen-tool' },
  { id: 'tech', code: 'TECH', name: 'Технологии и инженерия', color: '#60a5fa', icon: 'cpu' },
  { id: 'eco', code: 'FIN', name: 'Финансовая грамотность', color: '#4ade80', icon: 'wallet' }
];

// 36 Skills across 9 domains (zero fabricated starting progress — defaults to level 1, 0%)
export const DEFAULT_SKILLS = [
  // 1. Intelligence & Knowledge (INT)
  { code: 'int_logic', domain: 'int', name: 'Логическое мышление', req: 'Решить 5 аналитических задач' },
  { code: 'int_systems', domain: 'int', name: 'Системный анализ', req: 'Разобрать 3 сложные темы по схеме' },
  { code: 'int_memory', domain: 'int', name: 'Память и запоминание', req: 'Серия из 5 повторений (Active Recall)' },
  { code: 'int_research', domain: 'int', name: 'Исследовательский поиск', req: 'Подготовить 2 сводки по источникам' },

  // 2. Academic Excellence (ACAD)
  { code: 'ielts_reading', domain: 'academic', name: 'IELTS Reading', req: 'Подтверждённый тест ≥ 7.5' },
  { code: 'ielts_listening', domain: 'academic', name: 'IELTS Listening', req: 'Подтверждённый тест ≥ 7.5' },
  { code: 'ielts_writing', domain: 'academic', name: 'IELTS Writing', req: 'Эссе с оценкой Evaluator' },
  { code: 'ielts_speaking', domain: 'academic', name: 'IELTS Speaking', req: '3 голосовые сессии с разбором' },
  { code: 'sat_math', domain: 'academic', name: 'SAT Math', req: 'Тренировка с точностью ≥ 85%' },

  // 3. Physical Wellbeing (BIO)
  { code: 'bio_sleep', domain: 'str', name: 'Режим сна', req: '5 дней подряд 7+ часов сна' },
  { code: 'bio_energy', domain: 'str', name: 'Уровень энергии', req: 'Отметить самочувствие 7 дней' },
  { code: 'bio_strength', domain: 'str', name: 'Сила и выносливость', req: '4 тренировки с отчётом' },
  { code: 'bio_recovery', domain: 'str', name: 'Восстановление', req: 'Перерывы и растяжка в плане дня' },

  // 4. Mental Skills (MIND)
  { code: 'mind_focus', domain: 'mind', name: 'Глубокий фокус', req: '5 сессий таймера по 25+ минут' },
  { code: 'mind_clarity', domain: 'mind', name: 'Ясность решений', req: 'Записать 3 разбора решений' },
  { code: 'mind_stress', domain: 'mind', name: 'Стрессоустойчивость', req: 'Дыхательные паузы в сложные дни' },
  { code: 'mind_meta', domain: 'mind', name: 'Метапознание', req: 'Честный анализ ошибок после теста' },

  // 5. Discipline (DISC)
  { code: 'disc_consistency', domain: 'disc', name: 'Регулярность', req: 'Серия (streak) 7 дней' },
  { code: 'disc_time', domain: 'disc', name: 'Тайм-менеджмент', req: 'План/факт отклонение ≤ 20%' },
  { code: 'disc_habits', domain: 'disc', name: 'Контроль привычек', req: '3 недели без критических срывов' },
  { code: 'disc_antipro', domain: 'disc', name: 'Анти-прокрастинация', req: 'Старт приоритетной миссии до 12:00' },

  // 6. Social Intelligence (SOC)
  { code: 'soc_comm', domain: 'cha', name: 'Ясная коммуникация', req: '2 структурированных выступления' },
  { code: 'soc_leader', domain: 'cha', name: 'Лидерство', req: 'Координация командной задачи' },
  { code: 'soc_empathy', domain: 'cha', name: 'Эмпатия и слушание', req: 'Рефлексия сложного диалога' },
  { code: 'soc_network', domain: 'cha', name: 'Полезные связи', req: '1 новый контакт по учёбе/проекту' },

  // 7. Creativity & Craft (CREA)
  { code: 'crea_writing', domain: 'craft', name: 'Структурное письмо', req: '3 завершённых текста/эссе' },
  { code: 'crea_design', domain: 'craft', name: 'Визуальный дизайн', req: 'Улучшить интерфейс или презентацию' },
  { code: 'crea_ideas', domain: 'craft', name: 'Генерация идей', req: '5 проверенных гипотез/идей' },

  // 8. Technology & Engineering (TECH)
  { code: 'tech_code', domain: 'tech', name: 'Программирование', req: 'Завершить 3 практические задачи' },
  { code: 'tech_ai', domain: 'tech', name: 'ИИ-инженерия', req: 'Настроить промпты и API-логику' },
  { code: 'tech_arch', domain: 'tech', name: 'Архитектура систем', req: 'Спроектировать модуль/БД' },
  { code: 'tech_debug', domain: 'tech', name: 'Отладка и тесты', req: 'Исправить 3 реальных бага' },

  // 9. Financial Literacy (FIN)
  { code: 'fin_budget', domain: 'eco', name: 'Учёт бюджета', req: 'Записать расходы за неделю' },
  { code: 'fin_plan', domain: 'eco', name: 'Финансовое планирование', req: 'Составить цель накопления' },
  { code: 'fin_value', domain: 'eco', name: 'Оценка ценности', req: 'Сравнить 2 решения по ROI/пользе' },
  { code: 'fin_grants', domain: 'eco', name: 'Гранты и стипендии', req: 'Подготовить список 5 стипендий' }
];
