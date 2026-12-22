/** Where ForkYou 1.x kept its API key: plain `globalState`, not secret storage. */
export const LEGACY_KEY = "forkyou.apiKey";

/** The subset of `vscode.Memento` this module uses. */
export interface StateStore {
  get(key: string): unknown;
  update(key: string, value: unknown): PromiseLike<void>;
}

/**
 * Deletes a 1.x key left in `globalState` without ever sending it (the server no longer has them).
 * True if one was found, so the caller can ask for a new key.
 */
export async function removeLegacyKey(state: StateStore): Promise<boolean> {
  if (state.get(LEGACY_KEY) === undefined) return false;
  await state.update(LEGACY_KEY, undefined);
  return true;
}
