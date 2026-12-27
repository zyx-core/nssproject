import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import { HttpError, verifyBearerToken } from '../_lib/firebase-admin';

const IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png']);
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

function getSupabaseStorage() {
  const url = process.env['SUPABASE_URL'];
  const key = process.env['SUPABASE_SERVICE_ROLE_KEY'];
  const bucket = process.env['SUPABASE_STORAGE_BUCKET'] || 'nss-files';

  if (!url || !key) {
    throw new HttpError(
      503,
      'Supabase Storage is not configured (SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY missing).',
    );
  }

  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return { storage: client.storage.from(bucket), bucket, url };
}

function assertUnitPath(storagePath: string, unitId: string): void {
  const clean = storagePath.replace(/^\/+/, '');
  if (!clean.startsWith(`units/${unitId}/`) || clean.includes('..')) {
    throw new HttpError(403, 'Access denied: storage path outside your NSS unit.');
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  try {
    const caller = await verifyBearerToken(req.headers.authorization);
    if (caller.role === 'pending' || !caller.unitId) {
      throw new HttpError(403, 'Account must be activated in an NSS unit to access storage.');
    }

    const body = (req.body || {}) as {
      action?: 'upload' | 'download' | 'delete';
      storagePath?: string;
      contentType?: string;
      kind?: 'photo' | 'attendance' | 'template' | 'generated';
    };

    const action = body.action;
    const storagePath = typeof body.storagePath === 'string' ? body.storagePath.trim() : '';
    if (!action || !storagePath) {
      throw new HttpError(400, 'Missing action or storagePath.');
    }

    assertUnitPath(storagePath, caller.unitId);
    const { storage, bucket, url } = getSupabaseStorage();

    if (action === 'upload') {
      const kind = body.kind || 'photo';
      const contentType = (body.contentType || '').toLowerCase();

      if (kind === 'template') {
        if (caller.role !== 'admin') {
          throw new HttpError(403, 'Only Admins can upload report templates.');
        }
        if (contentType !== DOCX_MIME) {
          throw new HttpError(400, 'Templates must be valid .docx files.');
        }
      } else if (kind === 'generated') {
        if (contentType !== DOCX_MIME) {
          throw new HttpError(400, 'Generated reports must be .docx files.');
        }
      } else {
        if (!IMAGE_MIMES.has(contentType)) {
          throw new HttpError(400, 'Only JPG, JPEG, and PNG images are allowed.');
        }
      }

      const { data, error } = await storage.createSignedUploadUrl(storagePath, { upsert: true });
      if (error || !data) {
        throw new HttpError(502, error?.message || 'Failed to create signed upload URL.');
      }

      res.status(200).json({
        signedUrl: data.signedUrl,
        path: data.path,
        token: data.token,
        supabaseUrl: url,
        bucket,
      });
      return;
    }

    if (action === 'download') {
      const { data, error } = await storage.createSignedUrl(storagePath, 300);
      if (error || !data) {
        throw new HttpError(404, error?.message || 'Failed to create signed download URL.');
      }
      res.status(200).json({ signedUrl: data.signedUrl });
      return;
    }

    if (action === 'delete') {
      if (storagePath.includes('/templates/') && caller.role !== 'admin') {
        throw new HttpError(403, 'Only Admins can delete templates.');
      }
      const { error } = await storage.remove([storagePath]);
      if (error) {
        throw new HttpError(502, error.message);
      }
      res.status(200).json({ deleted: true });
      return;
    }

    throw new HttpError(400, 'Invalid storage action.');
  } catch (err) {
    if (err instanceof HttpError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    res.status(500).json({ error: 'Storage request failed.' });
  }
}
