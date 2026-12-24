import type { VercelRequest, VercelResponse } from '@vercel/node';
import { HttpError, verifyBearerToken } from './_lib/firebase-admin';
import { callFreeTierLlm, consumeAiQuota, sanitizeReportContext } from './_lib/ai-client';

const SYSTEM_PROMPT = `You rephrase and expand NSS (National Service Scheme) activity hints into formal "Highlights of program" paragraphs.
Rules:
1. Base the text strictly on the provided date, duration, program, volunteersParticipated, place, and hints.
2. Write 2-3 clear, formal paragraphs suitable for a college NSS report.
3. NEVER invent names, numbers, guests, locations, or events not present in the input.
4. If key details are missing, do not guess them.`;

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  try {
    const caller = await verifyBearerToken(req.headers.authorization);
    if (caller.role === 'pending' || !caller.unitId) {
      throw new HttpError(403, 'Account must be activated in an NSS unit before using AI drafting.');
    }

    const body = (req.body || {}) as { report?: unknown };
    const safeReport = sanitizeReportContext(body.report);
    if (!safeReport.program && !safeReport.hints) {
      throw new HttpError(400, 'Provide at least a program name or activity hints to expand.');
    }

    const quota = await consumeAiQuota(caller.uid);

    const userPrompt = [
      'Rephrase and expand these activity details into formal "Highlights of program" paragraphs:',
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
