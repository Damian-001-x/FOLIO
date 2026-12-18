// Vercel Serverless Function: OpenAI-primary Character Photo-to-Dossier & Photo-to-Image Proxy
// Supports server-side OPENAI_API_KEY (primary), ANTHROPIC_API_KEY, and GEMINI_API_KEY.
export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const { action = 'dossier', provider = 'openai', model, prompt = '', imageDataUrl } = req.body || {};

  try {
    if (action === 'image') {
      if (provider === 'gemini') {
        if (!process.env.GEMINI_API_KEY) {
          return res.status(503).json({ error: 'GEMINI_API_KEY is not configured in Vercel environment variables.' });
        }
        // Remap retired Imagen / Gemini 2.0 image IDs to active Nano Banana models
        const legacyImgMap: Record<string, string> = {
          'imagen-3.0-generate-002': 'gemini-nano-banana-3',
          'gemini-2.0-flash-exp-image-generation': 'gemini-nano-banana-3',
        };
        const targetModel = legacyImgMap[model] || model || 'gemini-nano-banana-3';
        const parts: any[] = [{ text: prompt }];
        const match = imageDataUrl ? String(imageDataUrl).match(/^data:(image\/[a-zA-Z0-9+]+);base64,(.+)$/) : null;
        if (match) parts.push({ inline_data: { mime_type: match[1], data: match[2] } });
        const r = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${targetModel}:generateContent?key=${encodeURIComponent(
            process.env.GEMINI_API_KEY
          )}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts }],
              generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
            }),
          }
        );
        const data = await r.json();
        if (!r.ok) return res.status(r.status).json({ error: data?.error?.message || `Gemini Image HTTP ${r.status}` });
        const resParts: any[] = data?.candidates?.[0]?.content?.parts || [];
        const imgPart = resParts.find((pt) => pt?.inlineData?.data || pt?.inline_data?.data);
        const b64 = imgPart?.inlineData?.data || imgPart?.inline_data?.data;
        const mime = imgPart?.inlineData?.mimeType || imgPart?.inline_data?.mime_type || 'image/png';
        if (!b64) return res.status(502).json({ error: 'Gemini did not return an image.' });
        return res.status(200).json({ url: `data:${mime};base64,${b64}`, model: targetModel });
      }

      if (!process.env.OPENAI_API_KEY) {
        return res.status(503).json({ error: 'OPENAI_API_KEY is not configured in Vercel environment variables.' });
      }
      const targetModel = model || 'gpt-image-1';
      const canEdit = targetModel !== 'dall-e-3';
      if (canEdit && imageDataUrl && String(imageDataUrl).startsWith('data:image/')) {
        const match = String(imageDataUrl).match(/^data:(image\/[a-zA-Z0-9+]+);base64,(.+)$/);
        if (match) {
          const bytes = Buffer.from(match[2], 'base64');
          const form = new FormData();
          form.append('model', targetModel);
          form.append('prompt', prompt);
          form.append('size', '1024x1024');
          form.append('image', new Blob([bytes], { type: match[1] }), 'reference.png');

          const r = await fetch('https://api.openai.com/v1/images/edits', {
            method: 'POST',
            headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
            body: form,
          });
          const data = await r.json();
          if (!r.ok) return res.status(r.status).json({ error: data?.error?.message || `OpenAI HTTP ${r.status}` });
          const item = data?.data?.[0];
          const url = item?.b64_json ? `data:image/png;base64,${item.b64_json}` : item?.url;
          return res.status(200).json({ url, model: targetModel });
        }
      }
      const r = await fetch('https://api.openai.com/v1/images/generations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({ model: targetModel, prompt, size: '1024x1024' }),
      });
      const data = await r.json();
      if (!r.ok) return res.status(r.status).json({ error: data?.error?.message || `OpenAI HTTP ${r.status}` });
      const item = data?.data?.[0];
      const url = item?.b64_json ? `data:image/png;base64,${item.b64_json}` : item?.url;
      return res.status(200).json({ url, model: targetModel });
    }

    // Dossier design via multimodal Vision (OpenAI primary, Anthropic & Gemini toggles)
    if (provider === 'openai' && process.env.OPENAI_API_KEY) {
      const targetModel = model || 'gpt-4o';
      const userContent: any[] = [{ type: 'text', text: prompt }];
      if (imageDataUrl) userContent.push({ type: 'image_url', image_url: { url: imageDataUrl } });
      const r = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
        body: JSON.stringify({
          model: targetModel,
          temperature: 0.72,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: 'You are a master literary character designer and visual art director.' },
            { role: 'user', content: userContent },
          ],
        }),
      });
      const data = await r.json();
      if (!r.ok) return res.status(r.status).json({ error: data?.error?.message || `OpenAI HTTP ${r.status}` });
      return res.status(200).json({ text: data.choices?.[0]?.message?.content || '', model: targetModel });
    }

    if (provider === 'anthropic' && process.env.ANTHROPIC_API_KEY) {
      const targetModel = model || 'claude-3-5-sonnet-latest';
      const content: any[] = [];
      const match = imageDataUrl ? String(imageDataUrl).match(/^data:(image\/[a-zA-Z0-9+]+);base64,(.+)$/) : null;
      if (match) content.push({ type: 'image', source: { type: 'base64', media_type: match[1], data: match[2] } });
      content.push({ type: 'text', text: prompt });
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': process.env.ANTHROPIC_API_KEY,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({ model: targetModel, max_tokens: 1400, messages: [{ role: 'user', content }] }),
      });
      const data = await r.json();
      if (!r.ok) return res.status(r.status).json({ error: data?.error?.message || `Anthropic HTTP ${r.status}` });
      return res.status(200).json({ text: data.content?.[0]?.text || '', model: targetModel });
    }

    if (provider === 'gemini' && process.env.GEMINI_API_KEY) {
      const legacyMap: Record<string, string> = {
        'gemini-2.0-flash': 'gemini-3.5-flash-lite',
        'gemini-2.5-flash': 'gemini-3.5-flash-lite',
        'gemini-2.5-pro': 'gemini-3.8-flash',
      };
      const rotation = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.6-flash', 'gemini-3-flash-preview'];
      const primary = legacyMap[model] || model || 'gemini-3.5-flash-lite';
      const chain = [primary, ...rotation.filter((m) => m !== primary)];
      const parts: any[] = [{ text: prompt }];
      const match = imageDataUrl ? String(imageDataUrl).match(/^data:(image\/[a-zA-Z0-9+]+);base64,(.+)$/) : null;
      if (match) parts.push({ inline_data: { mime_type: match[1], data: match[2] } });

      const requestBody = JSON.stringify({
        systemInstruction: {
          parts: [
            {
              text: 'You are a master literary character designer and visual art director. Return ONLY a single valid JSON object matching the requested schema. Escape all double quotes inside string values (or use single quotes inside spoken lines). No markdown fences, no trailing commas, no commentary.',
            },
          ],
        },
        contents: [{ parts }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.55,
          maxOutputTokens: 2048,
        },
      });

      let lastStatus = 500;
      let lastError = 'Gemini dossier request failed.';
      const attempts: Array<{ model: string; status: number | string }> = [];
      for (const pass of [0, 1]) {
        for (const candidate of chain) {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 18000);
          try {
            const r = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/${candidate}:generateContent?key=${encodeURIComponent(
                process.env.GEMINI_API_KEY
              )}`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: requestBody,
                signal: ctrl.signal,
              }
            );
            attempts.push({ model: candidate, status: r.status });
            const data = await r.json().catch(() => ({}));
            if (r.ok) {
              const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
              if (text) {
                return res.status(200).json({
                  text,
                  model: candidate,
                  rotatedFrom: candidate !== primary ? primary : null,
                  attempts,
                });
              }
            }
            lastStatus = r.status;
            lastError = data?.error?.message || `Gemini HTTP ${r.status}`;
            if (![429, 503, 500, 404].includes(r.status)) return res.status(lastStatus).json({ error: lastError, attempts });
          } catch (err: any) {
            attempts.push({ model: candidate, status: err?.name === 'AbortError' ? 'timeout' : 'network_error' });
            lastStatus = 504;
            lastError = err?.name === 'AbortError' ? `Timed out waiting on ${candidate}` : err?.message || 'Network error';
          } finally {
            clearTimeout(timer);
          }
        }
        if (pass === 0 && [503, 429, 504].includes(lastStatus)) {
          await new Promise((resDelay) => setTimeout(resDelay, 900));
          continue;
        }
        break;
      }
      return res.status(lastStatus).json({ error: lastError, attempts });
    }

    return res.status(503).json({ error: `Server key for "${provider}" is not configured in Vercel.` });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Character studio proxy error' });
  }
}
