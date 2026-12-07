import { readFileSync } from 'node:fs';

// Runtime and standalone packages must use the same React/Remotion versions.
const [appPath = 'package.json', renderPath = 'docker/render/package.json'] = process.argv.slice(2);
const app = JSON.parse(readFileSync(appPath, 'utf8'));
const render = JSON.parse(readFileSync(renderPath, 'utf8'));
const required = ['@next/env', '@remotion/bundler', '@remotion/media', '@remotion/renderer', 'react', 'react-dom', 'remotion', 'server-only', 'tsx'];
if (JSON.stringify(Object.keys(render.dependencies).sort()) !== JSON.stringify(required.sort())) {
  throw new Error('Render runtime dependency list changed; review the Docker runtime boundary.');
}
for (const [name, version] of Object.entries(render.dependencies)) {
  const expected = app.dependencies[name === '@next/env' ? 'next' : name];
  if (version !== expected) throw new Error(`Render runtime version mismatch: ${name}. Update docker/render/package.json and its lockfile.`);
}
console.log('Render runtime dependency versions match the application.');
