import fs from 'node:fs';
import { cert, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const email = process.argv[2];
const unitId = process.argv[3] || null;

if (!email) {
  console.error('Usage: node scripts/set-admin.mjs <user-email> [unitId]');
  process.exit(1);
}

if (!fs.existsSync('.env.local')) {
  console.error('Missing .env.local. Run scripts/setup-env.mjs first.');
  process.exit(1);
}

const envLines = fs.readFileSync('.env.local', 'utf8').split(/\r?\n/);
const envMap = {};
for (const line of envLines) {
  const idx = line.indexOf('=');
  if (idx > 0) {
    let val = line.slice(idx + 1).trim();
    if (val.startsWith('"') && val.endsWith('"')) {
      val = val.slice(1, -1);
    }
    envMap[line.slice(0, idx).trim()] = val;
  }
}

initializeApp({
  credential: cert({
    projectId: envMap['FIREBASE_PROJECT_ID'],
    clientEmail: envMap['FIREBASE_CLIENT_EMAIL'],
    privateKey: envMap['FIREBASE_PRIVATE_KEY'].replace(/\\n/g, '\n'),
  }),
});

const auth = getAuth();
const db = getFirestore();

const user = await auth.getUserByEmail(email);
await auth.setCustomUserClaims(user.uid, { role: 'admin', unitId });
await db.collection('users').doc(user.uid).set(
  {
    userId: user.uid,
    email: user.email || email,
    name: user.displayName || email.split('@')[0],
    role: 'admin',
    unitId,
    active: true,
    updatedAt: new Date().toISOString(),
  },
  { merge: true },
);

console.log(`Granted admin role to ${email} (uid: ${user.uid}, unitId: ${unitId})`);
