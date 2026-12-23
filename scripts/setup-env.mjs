import fs from 'node:fs';

const jsonPath = process.argv[2];
if (!jsonPath) {
  console.error('Usage: node scripts/setup-env.mjs <path-to-service-account.json>');
  process.exit(1);
}

const sa = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
const escapedKey = sa.private_key.replace(/\n/g, '\\n');

const envContent = [
  `FIREBASE_PROJECT_ID=${sa.project_id}`,
  `FIREBASE_CLIENT_EMAIL=${sa.client_email}`,
  `FIREBASE_PRIVATE_KEY="${escapedKey}"`,
  'AI_PROVIDER=gemini',
  'AI_MODEL=gemini-2.0-flash',
  'AI_DAILY_LIMIT=20',
  'GEMINI_API_KEY=',
].join('\n') + '\n';

fs.writeFileSync('.env.local', envContent, 'utf8');
console.log(`Configured .env.local for Firebase project: ${sa.project_id}`);
