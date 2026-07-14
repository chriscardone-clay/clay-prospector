import { AppError } from "./api-error";
import { sha256 } from "./security";

const globalLocks = globalThis as typeof globalThis & {
  __clayProspectorSearchLocks?: Set<string>;
};

const searchLocks =
  globalLocks.__clayProspectorSearchLocks ??
  (globalLocks.__clayProspectorSearchLocks = new Set<string>());

export async function withSearchPageLock<T>(
  apiKey: string,
  searchId: string,
  operation: () => Promise<T>,
): Promise<T> {
  const lockId = sha256(`${apiKey}\u0000${searchId}`);
  if (searchLocks.has(lockId)) {
    throw new AppError(
      409,
      "A page request for this search is already in progress. Wait for it to finish before loading another page.",
      "SEARCH_PAGE_IN_PROGRESS",
    );
  }

  searchLocks.add(lockId);
  try {
    return await operation();
  } finally {
    searchLocks.delete(lockId);
  }
}
