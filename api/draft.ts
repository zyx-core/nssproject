import type { VercelRequest, VercelResponse } from '@vercel/node';
import { HttpError, verifyBearerToken } from './_lib/firebase-admin';
import { callFreeTierLlm, consumeAiQuota, sanitizeReportContext } from './_lib/ai-client';

const SYSTEM_PROMPT = `You draft NSS (National Service Scheme) college activity report descriptions.
Rules:
1. Base the draft strictly on the provided activity title, date, place, duration, participant count, notes, and outcomes.
2. Write 2-3 clear, formal paragraphs suitable for a college NSS report.
3. NEVER fabricate names, statistics, guests, or outcomes not present in the input.
4. If key details are missing, note briefly at the end what the volunteer should fill in.`;

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  try {
    const caller = await verifyBearerToken(req.headers.authorization);
    if (caller.role === 'pending' || (!caller.unitId && caller.role !== 'admin')) {
      throw new HttpError(403, 'Account must be assigned to an NSS unit before using AI drafting.');
    }

    const body = (req.body || {}) as { report?: unknown };
    const safeReport = sanitizeReportContext(body.report);
    if (!safeReport.title && !safeReport.notes && !safeReport.outcomes) {
      throw new HttpError(400, 'Provide at least an activity title, notes, or outcomes to generate a draft.');
    }

    const quota = await consumeAiQuota(caller.uid);

    const userPrompt = [
      'Draft an editable NSS activity summary from these details:',
      JSON.stringify(safeReport, null, 2),
    ].join('\n');

    const draft = await callFreeTierLlm(SYSTEM_PROMPT, userPrompt);
    res.status(200).json({ draft, quota });
  } catch (err) {
    if (err instanceof HttpError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    res.status(500).json({ error: 'Failed to generate AI report draft.' });
  }
}
