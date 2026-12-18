// Vercel Serverless Function: Secure server-side AI Provider Proxy
// Includes automatic Free-Tier failover rotation across live Gemini models on 429/503/timeout.
const GEMINI_FREE_ROTATION = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.6-flash',
  'gemini-3-flash-preview',
];

async function callGeminiOnce(
  model: string,
  text: string,
  apiKey: string,
  timeoutMs = 14000,
  jsonMode = false,
) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const payload: Record<string, any> = {
      contents: [{ parts: [{ text }] }],
    };
    if (jsonMode) {
      payload.generationConfig = {
        responseMimeType: 'application/json',
        temperature: 0.45,
      };
    }
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: ctrl.signal,
      }
    );
    const data = await r.json().catch(() => ({}));
    return { status: r.status, ok: r.ok, data };
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const { provider = 'openai', prompt, systemPrompt = '', model, autoRotate = true, jsonMode = false } = req.body || {};
  if (!prompt) return res.status(400).json({ error: 'Missing prompt' });

  try {
    if (provider === 'openai' && process.env.OPENAI_API_KEY) {
      const r = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
        body: JSON.stringify({
          model: model || 'gpt-4o-mini',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: prompt },
          ],
        }),
      });
      const data = await r.json();
      return res.status(r.status).json({ text: data.choices?.[0]?.message?.content || '', raw: data });
    }
    if (provider === 'anthropic' && process.env.ANTHROPIC_API_KEY) {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': process.env.ANTHROPIC_API_KEY,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: model || 'claude-3-5-sonnet-latest',
          max_tokens: 1024,
          system: systemPrompt,
          messages: [{ role: 'user', content: prompt }],
        }),
      });
      const data = await r.json();
      return res.status(r.status).json({ text: data.content?.[0]?.text || '', raw: data });
    }
    if (provider === 'gemini' && process.env.GEMINI_API_KEY) {
      const legacyMap: Record<string, string> = {
        'gemini-2.0-flash': 'gemini-3.5-flash-lite',
        'gemini-2.5-flash': 'gemini-3.5-flash-lite',
        'gemini-2.5-pro': 'gemini-3.8-flash',
      };
      const primary = legacyMap[model] || model || 'gemini-3.5-flash-lite';
      const payloadText = `${systemPrompt}\n\n${prompt}`.trim();
      const chain = autoRotate
        ? [primary, ...GEMINI_FREE_ROTATION.filter((m) => m !== primary)]
        : [primary];

      let lastStatus = 500;
      let lastData: any = {};
      const attempts: Array<{ model: string; status: number | string }> = [];
      const maxPasses = autoRotate ? 2 : 1;

      for (let pass = 0; pass < maxPasses; pass++) {
        if (pass > 0) {
          await new Promise((d) => setTimeout(d, 900));
        }
        let sawRetryable = false;
        for (const candidate of chain) {
          try {
            const out = await callGeminiOnce(candidate, payloadText, process.env.GEMINI_API_KEY, 14000, Boolean(jsonMode));
            attempts.push({ model: candidate, status: out.status });
            if (out.ok) {
              const text = out.data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
              return res.status(200).json({
                text,
                model: candidate,
                rotatedFrom: candidate !== primary ? primary : null,
                attempts,
                raw: out.data,
              });
            }
            lastStatus = out.status;
            lastData = out.data;
            if ([429, 503, 504].includes(out.status)) sawRetryable = true;
            // Only rotate on quota/capacity/not-found transient errors
            if (![429, 503, 500, 404].includes(out.status)) {
              return res.status(lastStatus).json({ text: '', model: primary, attempts, raw: lastData });
            }
          } catch (err: any) {
            sawRetryable = true;
            attempts.push({ model: candidate, status: err?.name === 'AbortError' ? 'timeout' : 'network_error' });
            lastStatus = 504;
            lastData = { error: { message: `Timed out waiting on ${candidate}` } };
          }
        }
        if (!sawRetryable) break;
      }
      return res.status(lastStatus).json({ text: '', model: primary, attempts, raw: lastData });
    }
    return res.status(503).json({
      error: `Server environment key for "${provider}" is not configured in Vercel.`,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'AI proxy error' });
  }
}
