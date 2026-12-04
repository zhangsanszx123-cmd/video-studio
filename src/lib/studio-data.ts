import { AsyncLocalStorage } from "node:async_hooks";
import path from "node:path";

const globals = globalThis as typeof globalThis & { studioWorkspace?: AsyncLocalStorage<string> };
const workspace = globals.studioWorkspace ??= new AsyncLocalStorage<string>();

export function studioRoot() {
  return path.resolve(/*turbopackIgnore: true*/ process.env.VIDEO_STUDIO_DATA_DIR || ".local");
}

export function workspaceFor(account: { id: string; legacyWorkspace: boolean }) {
  return account.legacyWorkspace ? studioRoot() : path.join(studioRoot(), "workspaces", account.id);
}

export function inWorkspace<T>(account: { id: string; legacyWorkspace: boolean }, run: () => T): T {
  return workspace.run(workspaceFor(account), run);
}

export function workspaceRoot() {
  return workspace.getStore() ?? studioRoot();
}
