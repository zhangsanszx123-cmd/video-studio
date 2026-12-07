import { withLock } from "./lock";
import { workspaceRoot } from "./studio-data";

/** One application instance: serialize reference changes, generation registration and deletion. */
export function withWorkspaceMutation<T>(run: () => Promise<T>) {
  return withLock(`workspace-mutation:${workspaceRoot()}`, run);
}
