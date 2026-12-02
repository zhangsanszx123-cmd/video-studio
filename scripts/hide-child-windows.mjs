// Scoped to rendering workers; do not modify Next.js or the user's browsers.
import childProcess from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import { appendFileSync } from "node:fs";
import path from "node:path";

const installed = Symbol.for("yingke.hidden-render-children");
if (process.platform === "win32" && !childProcess[installed]) {
  const originalSpawn = childProcess.spawn;
  childProcess.spawn = function hiddenSpawn(file, args, options) {
    const argv = Array.isArray(args) ? args : [];
    const launchOptions = { ...(Array.isArray(args) ? options : args), windowsHide: true };
    const child = originalSpawn.call(childProcess, file, argv, launchOptions);
    if (process.env.YINGKE_RENDER_PROCESS_AUDIT) {
      // Record flags only, never request contents, full arguments or credentials.
      try { appendFileSync(process.env.YINGKE_RENDER_PROCESS_AUDIT, JSON.stringify({ executable: path.basename(String(file)), pid: child.pid, windowsHide: true, headless: argv.some(arg=>String(arg).startsWith("--headless")), time:Date.now() }) + "\n"); } catch {}
    }
    return child;
  };
  childProcess[installed] = true;
  syncBuiltinESMExports();
}
