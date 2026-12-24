import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getAdminAuth, getAdminDb, HttpError, verifyBearerToken } from '../_lib/firebase-admin';

const ALLOWED_ROLES = new Set(['admin', 'volunteer', 'pending']);

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  try {
    const caller = await verifyBearerToken(req.headers.authorization);

    if (req.method === 'GET') {
      if (req.query['list'] === '1') {
        if (caller.role !== 'admin' || !caller.unitId) {
          throw new HttpError(403, 'Only unit Admins can list users.');
        }
        const db = getAdminDb();
        const [unitSnap, pendingSnap] = await Promise.all([
          db.collection('users').where('unitId', '==', caller.unitId).get(),
          db.collection('users').where('role', '==', 'pending').get(),
        ]);

        const byId = new Map<string, Record<string, unknown>>();
        for (const docSnap of unitSnap.docs) {
          byId.set(docSnap.id, { ...docSnap.data(), userId: docSnap.id });
        }
        for (const docSnap of pendingSnap.docs) {
          const data = docSnap.data();
          if (!data['unitId'] && !byId.has(docSnap.id)) {
            byId.set(docSnap.id, { ...data, userId: docSnap.id });
          }
        }

        res.status(200).json({ users: Array.from(byId.values()) });
        return;
      }

      const targetUid = typeof req.query['uid'] === 'string' ? req.query['uid'] : caller.uid;

      if (targetUid !== caller.uid && caller.role !== 'admin') {
        throw new HttpError(403, 'Not authorized to view another user role.');
      }

      const userSnap = await getAdminDb().collection('users').doc(targetUid).get();
      if (!userSnap.exists) {
        throw new HttpError(404, 'User record not found.');
      }

      const userData = userSnap.data()!;
      if (caller.role === 'admin' && targetUid !== caller.uid && userData['unitId'] !== caller.unitId) {
        throw new HttpError(403, 'Cannot view users outside your NSS unit.');
      }

      res.status(200).json({
        userId: targetUid,
        role: userData['role'] || 'pending',
        unitId: userData['unitId'] ?? null,
        active: userData['active'] ?? false,
      });
      return;
    }

    if (req.method === 'POST') {
      if (caller.role !== 'admin' || !caller.unitId) {
        throw new HttpError(403, 'Only unit Admins can manage user roles.');
      }

      const body = (req.body || {}) as {
        targetUid?: string;
        role?: string;
        active?: boolean;
        name?: string;
        email?: string;
      };

      const targetUid = typeof body.targetUid === 'string' ? body.targetUid.trim() : '';
      const nextRole = typeof body.role === 'string' ? body.role.trim() : '';

      if (!targetUid || !ALLOWED_ROLES.has(nextRole)) {
        throw new HttpError(400, 'Invalid targetUid or role.');
      }

      const db = getAdminDb();
      const targetRef = db.collection('users').doc(targetUid);
      const targetSnap = await targetRef.get();

      if (targetSnap.exists) {
        const existingUnit = targetSnap.data()?.['unitId'] as string | null | undefined;
        if (existingUnit && existingUnit !== caller.unitId) {
          throw new HttpError(403, 'Cannot modify users belonging to another NSS unit.');
        }
      }

      const isActive = typeof body.active === 'boolean' ? body.active : nextRole !== 'pending';
      const effectiveClaimRole = isActive ? nextRole : 'pending';

      await getAdminAuth().setCustomUserClaims(targetUid, {
        role: effectiveClaimRole,
        unitId: caller.unitId,
      });

      const updatePayload: Record<string, unknown> = {
        role: nextRole,
        unitId: caller.unitId,
        active: isActive,
        updatedAt: new Date().toISOString(),
      };
      if (typeof body.name === 'string' && body.name.trim()) {
        updatePayload['name'] = body.name.trim();
      }
      if (typeof body.email === 'string' && body.email.trim()) {
        updatePayload['email'] = body.email.trim();
      }

      await targetRef.set(updatePayload, { merge: true });

      res.status(200).json({
        userId: targetUid,
        role: nextRole,
        unitId: caller.unitId,
        active: isActive,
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
