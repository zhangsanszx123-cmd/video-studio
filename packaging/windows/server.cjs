// Production web server. Do not load .env files from the build machine.
/* eslint-disable @typescript-eslint/no-require-imports -- this bootstrap runs in plain Node without a transpiler. */
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');
const keys = ['TOAPIS_API_KEY', 'VOLCENGINE_TTS_API_KEY', 'TIKHUB_API_KEY', 'TOAPIS_BASE_URL', 'VOLCENGINE_TTS_VOICE_ID', 'DOUYIN_CLIENT_KEY', 'DOUYIN_CLIENT_SECRET', 'DOUYIN_REDIRECT_URI'];
for (const key of keys) delete process.env[key];
const file = path.join(process.env.YINGKE_LOCAL_HOME, 'settings.json');
if (fs.existsSync(file)) {
  const settings = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const key of keys.slice(0, 5)) if (typeof settings[key] === 'string') process.env[key] = settings[key];
}
const port = Number(process.env.PORT);
const app = require('next')({ dev: false, dir: __dirname, hostname: '127.0.0.1', port });
app.prepare().then(() => {
  const server = http.createServer(app.getRequestHandler());
  server.listen(port, '127.0.0.1');
  process.on('SIGTERM', () => server.close(() => process.exit(0)));
}).catch(() => { console.error('Local web service failed to start.'); process.exit(1); });
