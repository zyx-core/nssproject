import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { Auth, getAuth } from 'firebase-admin/auth';
import { Firestore, getFirestore } from 'firebase-admin/firestore';

export interface AuthContext {
  uid: string;
  email?: string;
  role: 'admin' | 'volunteer' | 'pending';
  unitId: string | null;
}

function initAdmin(): void {
  if (getApps().length > 0) return;

  const projectId = process.env['FIREBASE_PROJECT_ID'];
  const clientEmail = process.env['FIREBASE_CLIENT_EMAIL'];
  const privateKey = process.env['FIREBASE_PRIVATE_KEY']?.replace(/\\n/g, '\n');

  if (!projectId || !clientEmail || !privateKey) {
    throw new Error('Missing Firebase Admin environment variables.');
  }

  initializeApp({
    credential: cert({
      projectId,
      clientEmail,
      privateKey,
    }),
  });
}

export function getAdminAuth(): Auth {
  initAdmin();
  return getAuth();
}

export function getAdminDb(): Firestore {
  initAdmin();
  return getFirestore();
}

export async function verifyBearerToken(authHeader?: string): Promise<AuthContext> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new HttpError(401, 'Missing or invalid Authorization header.');
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    throw new HttpError(401, 'Empty bearer token.');
  }

  const decoded = await getAdminAuth().verifyIdToken(token);
  const rawRole = decoded['role'] as string | undefined;
  const role: AuthContext['role'] =
    rawRole === 'admin' || rawRole === 'volunteer' ? rawRole : 'pending';
  const unitId = (decoded['unitId'] as string | undefined) ?? null;

  return {
    uid: decoded.uid,
    email: decoded.email,
    role,
    unitId,
  };
}

export class HttpError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}
