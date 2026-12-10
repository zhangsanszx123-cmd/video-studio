import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

if (process.platform !== 'win32') throw new Error('Windows local mode requires Windows.');

const root = fileURLToPath(new URL('../', import.meta.url));
const next = fileURLToPath(new URL('../node_modules/next/dist/bin/next', import.meta.url));
const localHome = fileURLToPath(new URL('../.local/dev-local-mode', import.meta.url));
const tokenFile = path.join(localHome, 'dev-token');

function loadOrCreateDevToken() {
  try {
    const existing = readFileSync(tokenFile, 'utf8').trim();
    if (/^[a-f0-9]{64}$/.test(existing)) return existing;
  } catch { /* First dev-local run or missing file. */ }
  const created = randomBytes(32).toString('hex');
  mkdirSync(localHome, { recursive: true });
  writeFileSync(tokenFile, `${created}\n`, { encoding: 'utf8', mode: 0o600 });
  return created;
}

const port = '3000';
const origin = `http://localhost:${port}`;
const token = loadOrCreateDevToken();
const bootstrap = `${origin}/api/local/bootstrap?page=projects&token=${token}`;
const server = spawn(process.execPath, [next, 'dev', '--webpack', '--hostname', '127.0.0.1', '--port', port], {
  cwd: root,
  stdio: 'inherit',
  env: {
    ...process.env,
    APP_URL: origin,
    YINGKE_LOCAL_MODE: '1',
    YINGKE_LOCAL_HOME: localHome,
    YINGKE_LOCAL_TOKEN: token,
  },
});

const exit = new Promise(resolve => {
  server.once('error', () => resolve(1));
  server.once('exit', code => resolve(code ?? 1));
});

function probeBootstrap() {
  return new Promise(resolve => {
    const req = http.get({
      host: '127.0.0.1',
      port: Number(port),
      path: `/api/local/bootstrap?page=projects&token=${token}`,
      headers: { Host: `localhost:${port}` },
      timeout: 5000,
    }, res => {
      res.resume();
      resolve(res.statusCode === 302 && res.headers.location === '/projects' && Boolean(res.headers['set-cookie']));
    });
    req.on('timeout', () => { req.destroy(); resolve(false); });
    req.on('error', () => resolve(false));
  });
}

const ready = (async () => {
  for (let attempt = 0; attempt < 60; attempt++) {
    if (await probeBootstrap()) return true;
    await delay(500, undefined, { ref: false });
  }
  return false;
})();

if (await Promise.race([ready, exit.then(() => false)])) {
  const browser = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', bootstrap], { windowsHide: true, stdio: 'ignore', detached: true });
  browser.on('error', () => console.error('Could not open the Windows local development page.'));
  browser.unref();
} else if (server.exitCode === null) {
  console.error('The Windows local development server could not initialize.');
  server.kill();
}

process.exitCode = await exit;
