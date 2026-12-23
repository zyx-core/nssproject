import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getAdminAuth, getAdminDb, HttpError, verifyBearerToken } from '../_lib/firebase-admin';

const ALLOWED_ROLES = new Set(['admin', 'po', 'volunteer', 'pending']);

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  try {
    const caller = await verifyBearerToken(req.headers.authorization);

    if (req.method === 'GET') {
      const targetUid = typeof req.query['uid'] === 'string' ? req.query['uid'] : caller.uid;

      if (targetUid !== caller.uid && caller.role !== 'admin' && caller.role !== 'po') {
        throw new HttpError(403, 'Not authorized to view another user role.');
      }

      const userSnap = await getAdminDb().collection('users').doc(targetUid).get();
      if (!userSnap.exists) {
        throw new HttpError(404, 'User record not found.');
      }

      const userData = userSnap.data()!;
      if (caller.role === 'po' && targetUid !== caller.uid && userData['unitId'] !== caller.unitId) {
        throw new HttpError(403, 'Cannot view users outside your NSS unit.');
      }

      res.status(200).json({
        userId: targetUid,
        role: userData['role'] || 'pending',
        unitId: userData['unitId'] ?? null,
        active: userData['active'] ?? true,
      });
      return;
    }

    if (req.method === 'POST') {
      if (caller.role !== 'admin' && caller.role !== 'po') {
        throw new HttpError(403, 'Only Admins or Program Officers can assign roles.');
      }

      const body = (req.body || {}) as {
        targetUid?: string;
        role?: string;
        unitId?: string | null;
        active?: boolean;
      };

      const targetUid = typeof body.targetUid === 'string' ? body.targetUid.trim() : '';
      const nextRole = typeof body.role === 'string' ? body.role.trim() : '';
      const nextUnitId = body.unitId === null ? null : typeof body.unitId === 'string' ? body.unitId.trim() : undefined;

      if (!targetUid || !ALLOWED_ROLES.has(nextRole)) {
        throw new HttpError(400, 'Invalid targetUid or role.');
      }

      if (caller.role === 'po') {
        // Program Officers can only assign/update volunteers within their own unit
        if (nextRole !== 'volunteer' && nextRole !== 'pending') {
          throw new HttpError(403, 'Program Officers can only assign volunteer or pending roles.');
        }
        if (!caller.unitId || (nextUnitId !== undefined && nextUnitId !== caller.unitId)) {
          throw new HttpError(403, 'Program Officers can only manage users in their assigned unit.');
        }
      }

      const resolvedUnitId = caller.role === 'po' ? caller.unitId : (nextUnitId ?? null);
      if (nextRole !== 'admin' && nextRole !== 'pending' && !resolvedUnitId) {
        throw new HttpError(400, 'unitId is required for Program Officer and Volunteer roles.');
      }

      await getAdminAuth().setCustomUserClaims(targetUid, {
        role: nextRole,
        unitId: resolvedUnitId,
      });

      const updatePayload: Record<string, unknown> = {
        role: nextRole,
        unitId: resolvedUnitId,
        updatedAt: new Date().toISOString(),
      };
      if (typeof body.active === 'boolean') {
        updatePayload['active'] = body.active;
      }

      await getAdminDb().collection('users').doc(targetUid).set(updatePayload, { merge: true });

      res.status(200).json({
        userId: targetUid,
        role: nextRole,
        unitId: resolvedUnitId,
      });
      return;
    }

    res.setHeader('Allow', 'GET, POST');
    res.status(405).json({ error: 'Method not allowed.' });
  } catch (err) {
    if (err instanceof HttpError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    res.status(500).json({ error: 'Internal server error.' });
  }
}
