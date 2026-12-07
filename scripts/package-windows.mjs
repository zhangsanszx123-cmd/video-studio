import { cp, mkdir, readFile, readdir, writeFile, stat, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { createGzip } from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
if (process.platform !== 'win32' || process.arch !== 'x64') throw new Error('Build on Windows x64.');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
const reuse = process.argv.find(arg => arg.startsWith('--payload='))?.slice('--payload='.length);
const payload = reuse ? path.resolve(reuse) : path.join(root, 'dist', `windows-${Date.now()}`, 'payload');
if (!payload.startsWith(path.join(root, 'dist') + path.sep)) throw new Error('Payload must stay inside dist.');
const folder = path.dirname(payload), app = path.join(payload, 'app');
await mkdir(app, { recursive: true }); await mkdir(path.join(payload, 'runtime'), { recursive: true }); await mkdir(path.join(payload, 'licenses'), { recursive: true });
function run(exe, args, cwd = root) {
  const result = spawnSync(exe, args, { cwd, stdio: 'inherit', windowsHide: true });
  if (result.error || result.status !== 0) throw result.error || new Error(`Build command failed: ${exe}`);
}
console.log('Preparing clean Windows runtime:', folder);
await cp(path.join(root, 'package.json'), path.join(app, 'package.json'));
await cp(path.join(root, 'package-lock.json'), path.join(app, 'package-lock.json'));
const npm = path.join(path.dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js');
if (!process.argv.includes('--skip-build')) run(process.execPath, [npm, 'run', 'build']);
if (!reuse) run(process.execPath, [npm, 'ci', '--omit=dev', '--no-audit', '--no-fund'], app);
console.log('Updating production application and render assets.');
for (const cache of [path.join(app, '.next'), path.join(app, 'node_modules/.cache'), path.join(app, 'node_modules/.remotion')]) {
  if (!path.resolve(cache).startsWith(path.resolve(payload) + path.sep)) throw new Error('Unsafe build cleanup path.');
  await rm(cache, { recursive: true, force: true });
}
for (const dir of ['public', 'src', 'scripts']) await cp(path.join(root, dir), path.join(app, dir), { recursive: true, filter: source => !source.endsWith('.test.ts') });
await cp(path.join(root, 'tsconfig.json'), path.join(app, 'tsconfig.json'));
await cp(path.join(root, '.next'), path.join(app, '.next'), { recursive: true, filter: source => {
  const relative = path.relative(path.join(root, '.next'), source).split(path.sep)[0];
  return !['cache', 'dev', 'standalone', 'diagnostics', 'trace', 'trace-build', 'types'].includes(relative);
} });
await cp(path.join(root, 'node_modules/.remotion'), path.join(app, 'node_modules/.remotion'), { recursive: true, filter: file => !file.endsWith('.log') });
await cp(path.join(root, 'packaging/windows/server.cjs'), path.join(app, 'server.cjs'));
await writeFile(path.join(app, 'next.config.js'), 'module.exports = { reactCompiler: true, turbopack: { root: __dirname } };\n');
await cp(path.join(root, 'packaging/windows/start.mjs'), path.join(payload, 'start.mjs'));
await cp(process.execPath, path.join(payload, 'runtime/node.exe'));
for (const tool of ['ffmpeg', 'ffprobe']) {
  const probe = spawnSync('where.exe', [`${tool}.exe`], { encoding: 'utf8', windowsHide: true });
  const binary = probe.stdout?.trim().split(/\r?\n/)[0];
  if (!binary) throw new Error(`Missing ${tool}`);
  await cp(binary, path.join(payload, `runtime/${tool}.exe`));
  const parent = path.dirname(path.dirname(binary));
  for (const name of ['LICENSE', 'LICENSE.txt', 'COPYING.GPLv3', 'README.txt']) if (await stat(path.join(parent, name)).catch(() => false)) await cp(path.join(parent, name), path.join(payload, 'licenses', `FFmpeg-${name}`));
}
await writeFile(path.join(payload, 'licenses/THIRD-PARTY.txt'), 'Node.js: https://nodejs.org/ (MIT and bundled notices)\nFFmpeg: https://ffmpeg.org/ ; Windows binary distribution: https://www.gyan.dev/ffmpeg/builds/ (see bundled license and build configuration)\nChromium Headless Shell: https://chromium.googlesource.com/chromium/src/\nRemotion: https://www.remotion.dev/license ; commercial use may require a separate license.\nDependency notices are included in app/node_modules and public/fonts.\n');
const nodeLicenseTarget = path.join(payload, 'licenses/Node-LICENSE.txt');
if (!(await stat(nodeLicenseTarget).catch(() => false))) {
  const localNodeLicense = path.join(path.dirname(process.execPath), 'LICENSE');
  if (await stat(localNodeLicense).catch(() => false)) await cp(localNodeLicense, nodeLicenseTarget);
  else {
    const nodeLicense = await fetch(`https://raw.githubusercontent.com/nodejs/node/v${process.versions.node}/LICENSE`, { signal: AbortSignal.timeout(30_000) });
    if (!nodeLicense.ok) throw new Error('Cannot retrieve bundled Node license.');
    await writeFile(nodeLicenseTarget, await nodeLicense.text());
  }
}
const csc = path.join(process.env.WINDIR, 'Microsoft.NET/Framework64/v4.0.30319/csc.exe');
run(csc, ['/nologo', '/target:winexe', '/reference:System.Windows.Forms.dll', `/out:${path.join(payload, 'Yingke.exe')}`, path.join(root, 'packaging/windows/Launcher.cs')]);
console.log('Launcher and runtime ready; checking package boundaries.');
// Never ship local credentials or any data from the developer's workspace.
async function inspect(dir) {
  let bytes = 0;
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.env') || ['accounts.json', 'settings.json', 'runtime.json', 'launcher.lock'].includes(entry.name)) throw new Error(`Private file in package: ${entry.name}`);
    if (entry.isSymbolicLink()) throw new Error('Package must not contain machine-specific symlinks.');
    if (entry.isDirectory()) bytes += await inspect(path.join(dir, entry.name));
    else bytes += (await stat(path.join(dir, entry.name))).size;
  }
  return bytes;
}
const payloadBytes = await inspect(payload);
const sourceEnv = parseEnv(await readFile(path.join(root, '.env.local'), 'utf8').catch(() => ''));
const secrets = Object.entries(sourceEnv).filter(([key, value]) => /(?:API_KEY|SECRET)$/.test(key) && value.length >= 12).map(([, value]) => value);
async function checkSecrets(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) await checkSecrets(file);
    else if (/\.(?:js|json|map|html|mjs|cjs|txt|ts|tsx)$/.test(entry.name)) {
      const content = await readFile(file, 'utf8');
      if (secrets.some(secret => content.includes(secret))) throw new Error(`A developer credential was found in ${path.relative(payload, file)}. Build stopped.`);
    }
  }
}
for (const dir of ['.next', 'src', 'scripts']) await checkSecrets(path.join(app, dir));
if (process.argv.includes('--prepare-only')) { console.log('Prepared payload:', payload); process.exit(0); }
const nsis = process.env.NSIS_EXE || path.join(root, '.local/tools/nsis/nsis-3.11/makensis.exe');
const releaseDir = path.join(root, '.local/releases'); await mkdir(releaseDir, { recursive: true });
const name = `Yingke-Setup-${pkg.version}-win-x64.exe`, output = path.join(releaseDir, name);
const tar = path.join(folder, 'payload.tar'), archive = path.join(folder, 'payload.tar.gz');
console.log('Archiving the verified runtime.');
run(path.join(process.env.WINDIR, 'System32/tar.exe'), ['-cf', tar, '-C', payload, '.']);
await pipeline(createReadStream(tar), createGzip({ level: 1 }), createWriteStream(archive));
await rm(tar);
console.log('Compiling Windows installer.');
run(nsis, ['/INPUTCHARSET', 'UTF8', '/V3', `/DPAYLOAD_ARCHIVE=${archive}`, `/DPAYLOAD_KB=${Math.ceil(payloadBytes / 1024)}`, `/DOUTPUT=${output}`, path.join(root, 'packaging/windows/installer.nsi')]);
const hash = createHash('sha256'); for await (const chunk of createReadStream(output)) hash.update(chunk);
const release = { file: name, version: pkg.version, bytes: (await stat(output)).size, sha256: hash.digest('hex') };
await writeFile(path.join(releaseDir, 'windows.json'), JSON.stringify(release, null, 2));
await writeFile(path.join(root, 'dist/windows-latest.json'), JSON.stringify({ payload, output }, null, 2));
console.log('Windows installer ready:', output, release.bytes, release.sha256);
