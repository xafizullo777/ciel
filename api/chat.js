// CIEL v2.0 — Secure Vercel Serverless AI Gateway
// Server-side API keys ONLY: GEMINI_API_KEY (primary) and OPENROUTER_API_KEY (fallback)
// Verified current official Google models (Dec 2026):
//   - gemini-4-hydrogen (stable, free tier, 1M context)
//   - gemini-3.8-flash  (stable, fallback)
// NOTE: gemini-2.5-flash is deprecated; thinkingBudget is NOT supported on Gemini 4 models.

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQ = 24;
const UPSTREAM_TIMEOUT_MS = 18_000;
const MAX_MESSAGE_LEN = 6_000;
const MAX_SYSTEM_LEN = 8_000;
const MAX_HISTORY_ITEMS = 14;

const rateBuckets = new Map();

function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) return fwd.split(',')[0].trim();
  return req.socket?.remoteAddress || 'unknown';
}

function checkRateLimit(ip) {
  const now = Date.now();
  const bucket = rateBuckets.get(ip) || [];
  const fresh = bucket.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (fresh.length >= RATE_LIMIT_MAX_REQ) {
    rateBuckets.set(ip, fresh);
    return false;
  }
  fresh.push(now);
  rateBuckets.set(ip, fresh);
  // Periodic pruning to prevent unbounded memory growth
  if (rateBuckets.size > 500) {
    for (const [k, v] of rateBuckets.entries()) {
      if (v.every((ts) => now - ts >= RATE_LIMIT_WINDOW_MS)) rateBuckets.delete(k);
    }
  }
  return true;
}

function sanitizeText(v, maxLen) {
  if (typeof v !== 'string') return '';
  return v.trim().slice(0, maxLen);
}

function sanitizeHistory(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(-MAX_HISTORY_ITEMS)
    .map((m) => ({
      role: m?.role === 'assistant' || m?.role === 'model' ? 'model' : 'user',
      text: sanitizeText(m?.text ?? m?.content ?? '', 2_500)
    }))
    .filter((m) => m.text.length > 0);
}

async function fetchWithTimeout(url, options, timeoutMs = UPSTREAM_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function tryParseJson(text) {
  if (typeof text !== 'string') return null;
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch (_) {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced) {
      try {
        return JSON.parse(fenced[1].trim());
      } catch (_) {}
    }
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1));
      } catch (_) {}
    }
    return null;
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method === 'GET') {
    // Safe health/config check without revealing any secrets
    return res.status(200).json({
      ok: true,
      service: 'CIEL CORE Gateway v2.0',
      providers: {
        gemini: Boolean(process.env.GEMINI_API_KEY),
        openrouter: Boolean(process.env.OPENROUTER_API_KEY)
      },
      models: ['gemini-4-hydrogen', 'gemini-3.8-flash', 'openrouter/free']
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const ip = getClientIp(req);
  if (!checkRateLimit(ip)) {
    return res.status(429).json({
      error: 'Слишком много запросов. Подождите минуту и повторите.'
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const message = sanitizeText(body.message, MAX_MESSAGE_LEN);
    const systemPrompt = sanitizeText(body.systemPrompt, MAX_SYSTEM_LEN) ||
      'Ты — Манас: Сиэль (CIEL), персональная ИИ-система развития. Отвечай точно, честно и по делу на языке пользователя.';
    const history = sanitizeHistory(body.history);
    const fnMode = sanitizeText(body.mode, 32) || 'chat';
    const wantJson = body.responseFormat === 'json';

    if (!message) {
      return res.status(400).json({ error: 'Message is required.' });
    }

    const geminiKey = process.env.GEMINI_API_KEY;
    const openrouterKey = process.env.OPENROUTER_API_KEY;

    if (!geminiKey && !openrouterKey) {
      return res.status(503).json({
        code: 'NO_API_KEY',
        error: 'На сервере Vercel не заданы ключи GEMINI_API_KEY или OPENROUTER_API_KEY.'
      });
    }

    const errors = [];

    // 1. Google Gemini chain: gemini-4-hydrogen -> gemini-3.8-flash
    if (geminiKey) {
      const models = ['gemini-4-hydrogen', 'gemini-3.8-flash'];
      const contents = [
        ...history.map((h) => ({ role: h.role, parts: [{ text: h.text }] })),
        { role: 'user', parts: [{ text: message }] }
      ];
      const generationConfig = {
        temperature: wantJson ? 0.35 : 0.7,
        maxOutputTokens: wantJson ? 2048 : 1400,
        ...(wantJson ? { responseMimeType: 'application/json' } : {})
      };

      for (const model of models) {
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`;
          const r = await fetchWithTimeout(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              system_instruction: { parts: [{ text: systemPrompt }] },
              contents,
              generationConfig
            })
          });

          if (!r.ok) {
            errors.push(`${model}:HTTP_${r.status}`);
            continue;
          }

          const data = await r.json();
          const text = data?.candidates?.[0]?.content?.parts
            ?.map((p) => p?.text || '')
            .join('')
            .trim();

          if (!text) {
            errors.push(`${model}:EMPTY`);
            continue;
          }

          const parsed = wantJson ? tryParseJson(text) : null;
          return res.status(200).json({
            ok: true,
            reply: text,
            json: parsed,
            provider: model,
            mode: fnMode
          });
        } catch (err) {
          errors.push(`${model}:${err?.name === 'AbortError' ? 'TIMEOUT' : 'NET'}`);
        }
      }
    }

    // 2. Fallback: OpenRouter (openrouter/free)
    if (openrouterKey) {
      try {
        const messages = [
          { role: 'system', content: systemPrompt },
          ...history.map((h) => ({
            role: h.role === 'model' ? 'assistant' : 'user',
            content: h.text
          })),
          { role: 'user', content: message }
        ];

        const r = await fetchWithTimeout('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${openrouterKey}`,
            'Content-Type': 'application/json',
            'X-Title': 'CIEL Personal AI OS'
          },
          body: JSON.stringify({
            model: 'openrouter/free',
            messages,
            temperature: wantJson ? 0.35 : 0.7,
            max_tokens: wantJson ? 2048 : 1400
          })
        });

        if (r.ok) {
          const data = await r.json();
          const text = data?.choices?.[0]?.message?.content?.trim();
          if (text) {
            const parsed = wantJson ? tryParseJson(text) : null;
            return res.status(200).json({
              ok: true,
              reply: text,
              json: parsed,
              provider: 'openrouter/free',
              mode: fnMode
            });
          }
          errors.push('openrouter:EMPTY');
        } else {
          errors.push(`openrouter:HTTP_${r.status}`);
        }
      } catch (err) {
        errors.push(`openrouter:${err?.name === 'AbortError' ? 'TIMEOUT' : 'NET'}`);
      }
    }

    return res.status(502).json({
      code: 'UPSTREAM_FAILED',
      error: 'Провайдеры ИИ временно недоступны или достигнут лимит запросов.',
      diagnostics: errors
    });
  } catch (err) {
    return res.status(400).json({ error: 'Invalid request payload.' });
  }
}
