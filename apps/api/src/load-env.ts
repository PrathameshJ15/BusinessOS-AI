import fs from 'node:fs';
import path from 'node:path';

// Load apps/api/.env before importing AppModule / Prisma (which otherwise auto-loads cwd/.env containing web PORT=3000)
const candidates = [
  path.resolve(__dirname, '../.env'),
  path.resolve(process.cwd(), 'apps/api/.env'),
  path.resolve(process.cwd(), '.env'),
];

for (const envPath of candidates) {
  if (!fs.existsSync(envPath)) continue;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const idx = line.indexOf('=');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    if (process.env[key] === undefined) {
      process.env[key] = line.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
    }
  }
  break;
}
