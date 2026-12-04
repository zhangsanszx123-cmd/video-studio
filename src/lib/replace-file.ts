import { renameSync } from "node:fs";

export function replaceFile(source: string, target: string) {
  // Windows can briefly deny replacement while another process reads the destination.
  const wait = new Int32Array(new SharedArrayBuffer(4));
  for (let attempt = 0; ; attempt++) {
    try {
      renameSync(source, target);
      return;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (process.platform !== "win32" || attempt >= 5 || !["EPERM", "EACCES", "EBUSY"].includes(code ?? "")) throw error;
      Atomics.wait(wait, 0, 25 * 2 ** attempt);
    }
  }
}
