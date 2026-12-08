export interface StoragePort {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  keys(): string[];
}

export class LocalStoragePort implements StoragePort {
  constructor(private readonly storage: Storage) {}

  getItem(key: string): string | null {
    return this.storage.getItem(key);
  }

  setItem(key: string, value: string): void {
    this.storage.setItem(key, value);
  }

  removeItem(key: string): void {
    this.storage.removeItem(key);
  }

  keys(): string[] {
    return Array.from({ length: this.storage.length }, (_, index) =>
      this.storage.key(index),
    ).filter((key): key is string => key !== null);
  }
}

export interface WriterCoordinator {
  withExclusiveLock<T>(name: string, action: () => Promise<T>): Promise<T>;
}

export class WebLocksCoordinator implements WriterCoordinator {
  constructor(
    private readonly lockManager: LockManager | undefined = globalThis.navigator
      ?.locks,
  ) {}

  async withExclusiveLock<T>(
    name: string,
    action: () => Promise<T>,
  ): Promise<T> {
    if (!this.lockManager)
      throw new Error(
        "Exclusive browser writing is unavailable in this browser.",
      );
    let acquired = false;
    const result = await this.lockManager.request(
      name,
      { mode: "exclusive", ifAvailable: true },
      async (lock) => {
        if (!lock)
          throw new Error(
            "This save profile is already being written by another tab.",
          );
        acquired = true;
        return action();
      },
    );
    if (!acquired) throw new Error("Could not acquire the save writer lock.");
    return result;
  }
}

export const SAVE_KEY_PREFIX = "neon-syndicate:slot:";
export const BACKUP_KEY_PREFIX = "neon-syndicate:backup:";
// A save is already around 1 MiB. Keeping one recovery copy leaves room for
// more than one profile in browsers with a small local-storage quota.
export const BACKUP_LIMIT = 1;

export function primaryKey(profileId: string): string {
  return `${SAVE_KEY_PREFIX}${profileId}`;
}

export function backupKey(profileId: string, index: number): string {
  return `${BACKUP_KEY_PREFIX}${profileId}:${index}`;
}

export function listStoredProfileIds(storage: StoragePort): string[] {
  return storage
    .keys()
    .filter((key) => key.startsWith(SAVE_KEY_PREFIX))
    .map((key) => key.slice(SAVE_KEY_PREFIX.length))
    .filter((id) => /^[a-zA-Z0-9_-]{1,80}$/.test(id))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}
