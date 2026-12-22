export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { message, systemPrompt } = req.body || {};
    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'Message is required' });
    }

    const geminiKey = process.env.GEMINI_API_KEY;
    const openrouterKey = process.env.OPENROUTER_API_KEY;
    const sys = systemPrompt || 'Ты — Манас: Сиэль. Отвечай кратко и по делу на русском языке.';

    // 1. Google Gemini free tier chain: gemini-4-hydrogen -> gemini-3.8-flash
    if (geminiKey) {
      const models = ['gemini-4-hydrogen', 'gemini-3.8-flash'];
      for (const model of models) {
        try {
          const r = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                system_instruction: { parts: [{ text: sys }] },
                contents: [{ parts: [{ text: message }] }]
              })
            }
          );
          if (r.ok) {
            const data = await r.json();
            const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
            if (text) return res.status(200).json({ reply: text, provider: model });
          }
        } catch (_) {
          // try next model
        }
      }
    }

    // 2. Fallback to OpenRouter (openrouter/free)
    if (openrouterKey) {
      const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${openrouterKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'openrouter/free',
          messages: [
            { role: 'system', content: sys },
            { role: 'user', content: message }
          ]
        })
      });
      if (r.ok) {
        const data = await r.json();
        const text = data?.choices?.[0]?.message?.content;
        if (text) return res.status(200).json({ reply: text, provider: 'openrouter' });
      }
    }

    return res.status(503).json({
      error: 'No API key configured or all providers failed (add GEMINI_API_KEY or OPENROUTER_API_KEY on Vercel).'
    });
  } catch (err) {
    return res.status(500).json({ error: 'Server error' });
  }
}
