# Манас: Сиэль (CIEL v2.0) — Personal AI Operating System

**CIEL** — модульная персональная ИИ-система развития (PWA + Vercel Serverless Backend), построенная на базе **CIEL CORE** с поддержкой **7 специализированных функций ИИ**, **9 сфер развития (36 навыков)**, **структурированной долгосрочной памяти**, **доказательной оценки миссий (Evaluator)**, **журнала XP** и **мультиязычного голоса (RU / UZ / EN)**.

## Важное исправление по деплою (Vercel vs GitHub Pages)
- **GitHub Pages** обслуживает только статические файлы и **НЕ может выполнять `/api/chat.js`**.
- Для скрытия API-ключей и работы живого Gemini ИИ используйте **Vercel** (подключается напрямую к вашему GitHub-репозиторию).

## Структура проекта
```text
├── index.html               # Оболочка UI, голографический реактор, 5 вкладок, модальные окна
├── manifest.json            # PWA-манифест с иконками и ярлыками Android
├── sw.js                    # Service Worker (офлайн-кэширование оболочки)
├── vercel.json              # Заголовки безопасности и кэширования Vercel
├── api/chat.js              # Защищённый серверный шлюз (Gemini 4 Hydrogen -> 3.8 Flash -> OpenRouter)
├── supabase/migration_v2.sql# Безопасная миграция 12 таблиц с RLS (сохраняет legacy ciel_state)
├── assets/                  # Оптимизированные изображения и PWA-иконки
└── js/
    ├── config.js            # 9 сфер, 36 навыков, 7 функций ИИ, ранги
    ├── state.js             # Единое состояние, миграция с v1, журнал XP, аналитика
    ├── db.js                # Синхронизация Supabase и health-check /api/chat
    ├── core.js              # CIEL CORE (оркестрация ИИ, память, генерация/оценка миссий)
    ├── voice.js             # Голосовой движок (SpeechRecognition + SpeechSynthesis + Canvas)
    └── app.js               # Контроллер интерфейса
```

## Настройка Vercel (обязательно для ИИ)
1. Загрузите архив в ваш GitHub-репозиторий `ciel` и выполните `bash deploy.sh`.
2. В **Vercel → Project → Settings → Environment Variables** добавьте:
   - `GEMINI_API_KEY` — бесплатный ключ из Google AI Studio (`aistudio.google.com`)
   - *(опционально)* `OPENROUTER_API_KEY` — резервный ключ OpenRouter (`openrouter.ai`)
3. После добавления ключей выполните **Redeploy**.

## Настройка Supabase
- Legacy-синхронизация `public.ciel_state` работает сразу из коробки.
- Для перехода на многопользовательскую нормализованную архитектуру (12 таблиц с owner-only RLS) выполните `supabase/migration_v2.sql` в Supabase SQL Editor (старую таблицу `ciel_state` миграция не удаляет).

## Установка на Android
Откройте ссылку Vercel в Chrome → меню `⋮` → **Добавить на главный экран**.

## Безопасность и ограничения
- Приватные ключи (`GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `service_role`) **никогда** не хранятся в `index.html`, `js/*` или `localStorage`.
- Офлайн-режим кэширует интерфейс и локальные данные, но запросы к Gemini и Supabase требуют интернета.
- Фоновое прослушивание «wake-word» при выключенном экране ограничено Android Chrome.
