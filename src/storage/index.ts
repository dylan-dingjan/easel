/**
 * The storage adapter the app uses. Swap `createLocalStorage()` for your own
 * implementation of `StorageAdapter` to keep designs somewhere else; nothing
 * else in the app needs to change. See docs/storage.md.
 */
import { createLocalStorage } from "./local";
import type { StorageAdapter } from "./types";

export type { StorageAdapter } from "./types";

export const storage: StorageAdapter = createLocalStorage();
