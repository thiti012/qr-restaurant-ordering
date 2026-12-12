import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import { after } from "next/server";

export const PUBLIC_MENU_REVALIDATE_SECONDS = 300;
export const DEFAULT_SLUG_TAG = "default-restaurant-slug";

function sanitizeTagSegment(segment: string): string {
  return encodeURIComponent(segment.trim());
}

export function menuTag(slug: string): string {
  return `menu:${sanitizeTagSegment(slug)}`;
}

export function restaurantTag(slug: string): string {
  return `restaurant:${sanitizeTagSegment(slug)}`;
}

function isMissingIncrementalCacheError(error: unknown): boolean {
  return (
    error instanceof Error &&
    error.message.includes("incrementalCache missing")
  );
}

function isMissingNextCacheStoreError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return (
    error.message.includes("static generation store missing") ||
    error.message.includes("incrementalCache missing")
  );
}

function isAfterUnavailableError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return (
    error.message.includes("outside a request scope") ||
    error.message.includes("waitUntil") ||
    error.message.includes("onClose")
  );
}

export function cachedQuery<TArgs extends unknown[], TResult>(
  fn: (...args: TArgs) => Promise<TResult>,
  keyParts: string[],
  options: { tags: string[]; revalidate?: number },
): (...args: TArgs) => Promise<TResult> {
  if (process.env.VITEST === "true") {
    return (...args: TArgs) => fn(...args);
  }

  const cachedFn = unstable_cache(fn, keyParts, {
    tags: options.tags,
    revalidate: options.revalidate ?? PUBLIC_MENU_REVALIDATE_SECONDS,
  });

  return async (...args: TArgs): Promise<TResult> => {
    try {
      return await cachedFn(...args);
    } catch (error) {
      if (isMissingIncrementalCacheError(error)) {
        return fn(...args);
      }
      throw error;
    }
  };
}

function runSafeRevalidate(fn: () => void): void {
  try {
    fn();
  } catch (error) {
    if (isMissingNextCacheStoreError(error)) {
      return;
    }
    throw error;
  }
}

export function invalidatePublicMenuCache(
  slug: string,
  options?: { includeDefaultSlug?: boolean },
): void {
  runSafeRevalidate(() => revalidateTag(menuTag(slug), { expire: 0 }));
  runSafeRevalidate(() => revalidateTag(restaurantTag(slug), { expire: 0 }));
  if (options?.includeDefaultSlug) {
    runSafeRevalidate(() => revalidateTag(DEFAULT_SLUG_TAG, { expire: 0 }));
  }
  runSafeRevalidate(() => revalidatePath("/r/[slug]", "layout"));
}

export function runAfterResponse(
  task: () => Promise<unknown>,
): Promise<void> | void {
  const safeTask = async (): Promise<void> => {
    try {
      await task();
    } catch (error) {
      console.error("Post-response background task error:", error);
    }
  };

  try {
    after(safeTask);
    return;
  } catch (error) {
    if (!isAfterUnavailableError(error)) {
      throw error;
    }
  }

  return safeTask();
}
