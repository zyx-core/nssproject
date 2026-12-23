import type { VercelRequest, VercelResponse } from '@vercel/node';
import { HttpError, verifyBearerToken } from './_lib/firebase-admin';
import { callFreeTierLlm, consumeAiQuota, sanitizeReportContext } from './_lib/ai-client';

const SYSTEM_PROMPT = `You are an assistant for an NSS (National Service Scheme) activity report app.
Rules:
1. Use ONLY the provided open report fields (title, activityDate, place, hours, participants, notes, summary, outcomes).
2. NEVER invent student names, numbers, events, dates, or outcomes.
3. Clearly identify missing or incomplete information in the open report.
4. Keep suggestions concise, formal, and suitable for a college NSS report.`;

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  try {
    const caller = await verifyBearerToken(req.headers.authorization);
    if (caller.role === 'pending' || (!caller.unitId && caller.role !== 'admin')) {
      throw new HttpError(403, 'Account must be assigned to an NSS unit before using AI assistance.');
    }

    const body = (req.body || {}) as { message?: string; report?: unknown };
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 1500) : '';
    if (!message) {
      throw new HttpError(400, 'A non-empty message is required.');
    }

    const safeReport = sanitizeReportContext(body.report);
    const quota = await consumeAiQuota(caller.uid);

    const userPrompt = [
      'Open Report Context (sanitized, no student/photo PII):',
      JSON.stringify(safeReport, null, 2),
      '',
      `Volunteer Question: ${message}`,
    ].join('\n');

    const reply = await callFreeTierLlm(SYSTEM_PROMPT, userPrompt);
    res.status(200).json({ reply, quota });
  } catch (err) {
    if (err instanceof HttpError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    res.status(500).json({ error: 'Failed to process AI chat request.' });
  }
}
