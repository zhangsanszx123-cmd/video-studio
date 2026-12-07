import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile, unlink, open, stat } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const home = path.resolve(process.env.YINGKE_LOCAL_HOME || path.join(process.env.LOCALAPPDATA || os.homedir(), 'Yingke'));
await mkdir(home, { recursive: true });
const statePath = path.join(home, 'runtime.json'), lockPath = path.join(home, 'launcher.lock');
const option = process.argv[2];
const noBrowser = process.argv.includes('--no-browser') || process.env.YINGKE_NO_BROWSER === '1';
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function log(message) {
  const file = path.join(home, 'launcher.log');
  if ((await stat(file).catch(() => ({ size: 0 }))).size > 2_000_000) await writeFile(file, '');
  await writeFile(file, `${new Date().toISOString()} ${message}\n`, { flag: 'a' });
}
function browser(state) {
  if (noBrowser) return;
  const page = option === '--help' ? 'help' : option === '--settings' ? 'settings' : 'home';
  const url = `${state.url}/api/local/bootstrap?token=${state.token}&page=${page}`;
  const child = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], { windowsHide: true, stdio: 'ignore', detached: true });
  child.on('error', () => log('Could not open browser. Use the local address shown in runtime.json.')); child.unref();
}
async function state() {
  try {
    const value = JSON.parse(await readFile(statePath, 'utf8'));
    if (!/^http:\/\/(?:127\.0\.0\.1|localhost):31\d\d$/.test(value.url) || !/^[a-f0-9]{64}$/.test(value.token)) return null;
    const response = await fetch(`${value.url}/api/local/control`, { headers: { Cookie: `yingke_local=${value.token}` }, signal: AbortSignal.timeout(1500) });
    const data = await response.json();
    return response.ok && data.app === 'yingke-local' && data.pid === value.pid ? value : null;
  } catch { return null; }
}
let lock;
try {
  const running = await state();
  if (option === '--stop') {
    if (running) {
      const response = await fetch(`${running.url}/api/local/control`, { method: 'POST', headers: { Origin: running.url, Cookie: `yingke_local=${running.token}` } });
      if (!response.ok) throw new Error('A render is active; stop was refused.');
      for (let n = 0; n < 60 && await state(); n++) await pause(500);
      if (await state()) throw new Error('Service did not stop.');
    }
    process.exit(0);
  }
  if (running) { browser(running); process.exit(0); }
  try { lock = await open(lockPath, 'wx', 0o600); }
  catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const pid = Number(await readFile(lockPath, 'utf8').catch(() => '0'));
    let alive = false; try { if (pid > 0) { process.kill(pid, 0); alive = true; } } catch {}
    if (alive) {
      for (let n = 0; n < 120; n++) { const existing = await state(); if (existing) { browser(existing); process.exit(0); } await pause(500); }
      throw new Error('Another launcher is still starting.');
    }
    await unlink(lockPath); lock = await open(lockPath, 'wx', 0o600);
  }
  await lock.writeFile(String(process.pid));
  let port;
  for (let candidate = 3100; candidate < 3200; candidate++) {
    // On Windows, binding 127.0.0.1 can overlap an existing wildcard listener.
    // Probe TCP first so we never reuse another service's port or pooled connections.
    const occupied = await new Promise(resolve => {
      const socket = net.connect({ host: '127.0.0.1', port: candidate });
      socket.setTimeout(500);
      socket.once('connect', () => { socket.destroy(); resolve(true); });
      socket.once('error', () => { socket.destroy(); resolve(false); });
      socket.once('timeout', () => { socket.destroy(); resolve(true); });
    });
    if (occupied) continue;
    const available = await new Promise(resolve => {
      const server = net.createServer(); server.once('error', () => resolve(false)); server.listen(candidate, '127.0.0.1', () => server.close(() => resolve(true)));
    });
    if (available) { port = candidate; break; }
  }
  if (!port) throw new Error('No available local port.');
  const token = randomBytes(32).toString('hex'), url = `http://127.0.0.1:${port}`;
  const env = { ...process.env, NODE_ENV: 'production', PORT: String(port), HOSTNAME: '127.0.0.1', APP_URL: url,
    YINGKE_LOCAL_MODE: '1', YINGKE_LOCAL_TOKEN: token, YINGKE_LOCAL_HOME: home,
    VIDEO_STUDIO_DATA_DIR: path.join(home, 'data'), NEXT_TELEMETRY_DISABLED: '1',
    FFMPEG_PATH: path.join(root, 'runtime/ffmpeg.exe'), FFPROBE_PATH: path.join(root, 'runtime/ffprobe.exe'),
    REMOTION_CONCURRENCY: String(Math.max(1, Math.min(4, Math.floor(os.availableParallelism() / 2)))), MAX_ACTIVE_RENDERS: '1' };
  const output = createWriteStream(path.join(home, 'service.log'), { flags: 'w', mode: 0o600 });
  const child = spawn(process.execPath, [path.join(root, 'app/server.cjs')], { cwd: path.join(root, 'app'), env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.pipe(output); child.stderr.pipe(output);
  const ended = new Promise(resolve => { child.once('exit', code => resolve(code)); child.once('error', () => resolve(1)); });
  const current = { url, token, pid: child.pid };
  await writeFile(statePath, JSON.stringify(current), { mode: 0o600 });
  let ready = false;
  for (let n = 0; n < 120; n++) {
    if (await state()) { ready = true; break; }
    if (child.exitCode !== null) break;
    await pause(500);
  }
  if (!ready) { child.kill(); throw new Error('Local service failed to become ready. See service.log.'); }
  await log(`Ready at ${url}`); browser(current);
  const result = await ended; output.end();
  if (result && result !== 0) await log('Local service exited unexpectedly.');
} catch (error) { await log(error instanceof Error ? error.message : 'Launcher failed.'); process.exitCode = 1; }
finally {
  if (lock) { await lock.close(); await unlink(lockPath).catch(() => {}); await unlink(statePath).catch(() => {}); }
}
