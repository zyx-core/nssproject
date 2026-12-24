import { getAdminDb, HttpError } from './firebase-admin';

export interface SafeReportContext {
  date?: string;
  duration?: string;
  program?: string;
  volunteersParticipated?: number;
  place?: string;
  hints?: string;
  highlightsOfProgram?: string;
}

const DEFAULT_DAILY_LIMIT = 20;

export function sanitizeReportContext(raw: unknown): SafeReportContext {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  const safeStr = (v: unknown, max = 3000): string | undefined =>
    typeof v === 'string' ? v.trim().slice(0, max) : undefined;

  return {
    date: safeStr(obj['date'], 20),
    duration: safeStr(obj['duration'], 80),
    program: safeStr(obj['program'], 200),
    volunteersParticipated:
      typeof obj['volunteersParticipated'] === 'number'
        ? obj['volunteersParticipated']
        : undefined,
    place: safeStr(obj['place'], 200),
    hints: safeStr(obj['hints'], 2500),
    highlightsOfProgram: safeStr(obj['highlightsOfProgram'], 4000),
  };
}

export async function consumeAiQuota(uid: string): Promise<{ remaining: number; limit: number }> {
  const limit = Number(process.env['AI_DAILY_LIMIT'] || DEFAULT_DAILY_LIMIT);
  const today = new Date().toISOString().slice(0, 10);
  const docId = `${uid}_${today}`;
  const db = getAdminDb();
  const ref = db.collection('aiUsage').doc(docId);

  const count = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const current = snap.exists ? Number(snap.data()?.['count'] || 0) : 0;
    if (current >= limit) {
      throw new HttpError(
        429,
        `Daily AI usage limit (${limit} requests/day) reached. Please try again tomorrow.`,
      );
    }
    const next = current + 1;
    tx.set(ref, { uid, date: today, count: next, updatedAt: new Date().toISOString() }, { merge: true });
    return next;
  });

  return { remaining: Math.max(0, limit - count), limit };
}

export async function callFreeTierLlm(systemPrompt: string, userPrompt: string): Promise<string> {
  const provider = (process.env['AI_PROVIDER'] || 'gemini').toLowerCase();

  if (provider === 'groq') {
    const apiKey = process.env['GROQ_API_KEY'];
    if (!apiKey) throw new HttpError(503, 'AI service is not configured (GROQ_API_KEY missing).');
    const model = process.env['AI_MODEL'] || 'llama-3.1-8b-instant';

    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      signal: AbortSignal.timeout(8000),
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        max_tokens: 700,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    if (res.status === 429) {
      throw new HttpError(429, 'Free-tier AI quota temporarily exhausted. Please try again later.');
    }
    if (!res.ok) {
      throw new HttpError(502, `AI provider error (${res.status}).`);
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return data.choices?.[0]?.message?.content?.trim() || '';
  }

  // Default: Google Gemini API (Free Tier)
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey) throw new HttpError(503, 'AI service is not configured (GEMINI_API_KEY missing).');
  const model = process.env['AI_MODEL'] || 'gemini-3.8-flash';

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      signal: AbortSignal.timeout(8000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: { temperature: 0.4, maxOutputTokens: 700 },
      }),
    },
  );

  if (res.status === 429) {
    throw new HttpError(429, 'Free-tier AI quota temporarily exhausted. Please try again later.');
  }
  if (!res.ok) {
    throw new HttpError(502, `AI provider error (${res.status}).`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
}
