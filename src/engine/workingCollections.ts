import type { GameState, JournalTransaction } from "./types";

const mutableJournals = new WeakSet<JournalTransaction[]>();
const mutableRequestIds = new WeakSet<string[]>();
const requestLookups = new WeakMap<string[], Set<string>>();

export function createWorkingCollections(state: GameState): {
  journal: JournalTransaction[];
  appliedRequestIds: string[];
} {
  const journal = [...state.journal];
  const appliedRequestIds = [...state.appliedRequestIds];
  mutableJournals.add(journal);
  mutableRequestIds.add(appliedRequestIds);
  requestLookups.set(appliedRequestIds, new Set(appliedRequestIds));
  return { journal, appliedRequestIds };
}

export function releaseWorkingCollections(collections: {
  journal: JournalTransaction[];
  appliedRequestIds: string[];
}): void {
  mutableJournals.delete(collections.journal);
  mutableRequestIds.delete(collections.appliedRequestIds);
  requestLookups.delete(collections.appliedRequestIds);
}

export function appendJournalTransaction(
  journal: JournalTransaction[],
  transaction: JournalTransaction,
): JournalTransaction[] {
  if (mutableJournals.has(journal)) {
    journal.push(transaction);
    return journal;
  }
  return [...journal, transaction];
}

export function hasAppliedRequestId(ids: string[], requestId: string): boolean {
  let lookup = requestLookups.get(ids);
  if (!lookup) {
    lookup = new Set(ids);
    requestLookups.set(ids, lookup);
  }
  return lookup.has(requestId);
}

export function appendAppliedRequestIds(
  ids: string[],
  additions: string[],
): string[] {
  if (!mutableRequestIds.has(ids)) return [...ids, ...additions];
  const lookup = requestLookups.get(ids)!;
  for (const id of additions) {
    ids.push(id);
    lookup.add(id);
  }
  return ids;
}
