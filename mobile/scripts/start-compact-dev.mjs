import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const mobileDir = path.resolve(currentDir, '..');
const port = String(process.env.EXPO_COMPACT_PORT || '8082').trim();
const extraArgs = process.argv.slice(2);
const args = ['expo', 'start', '-c', '--port', port, ...extraArgs];

console.log(
  `[Mobile Opt-In Compact Dev] EXPO_PUBLIC_COMPACT_DIRECT_ANSWER=true, ` +
    `EXPO_PUBLIC_PUBLIC_CATALOG_CARD=false, port=${port} (khong sua .env hay co mac dinh)`
);

const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const child = spawn(npxCmd, args, {
  cwd: mobileDir,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: {
    ...process.env,
    EXPO_PUBLIC_COMPACT_DIRECT_ANSWER: 'true',
    EXPO_PUBLIC_PUBLIC_CATALOG_CARD: 'false',
  },
});

child.on('exit', (code) => {
  process.exit(code ?? 0);
});
