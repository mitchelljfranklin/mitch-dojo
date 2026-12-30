const store = new Map<string, { timestamps: number[] }>();

const WINDOW_MS = 60_000;
const MAX_TRACKED_KEYS = 100_000;
const MAX_PER_NAMESPACE = 5_000;
const SWEEP_INTERVAL_MS = 60_000;

let lastSweepAt = 0;

function getKey(namespace: string, identifier: string): string {
  return `${namespace}:${identifier}`;
}

function sweepExpired(now: number): void {
  if (now - lastSweepAt < SWEEP_INTERVAL_MS) {
    return;
  }
  lastSweepAt = now;
  const cutoff = now - WINDOW_MS;
  for (const [key, entry] of store) {
    const latest = entry.timestamps[entry.timestamps.length - 1];
    if (latest === undefined || latest <= cutoff) {
      store.delete(key);
    }
  }
}

function namespaceCount(namespace: string): number {
  const prefix = `${namespace}:`;
  let count = 0;
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) count++;
  }
  return count;
}

export function rateLimit(
  namespace: string,
  identifier: string,
  limit: number,
): boolean {
  if (limit <= 0) return false;

  const key = getKey(namespace, identifier);
  const now = Date.now();

  sweepExpired(now);

  let entry = store.get(key);
  if (!entry) {
    if (store.size >= MAX_TRACKED_KEYS) return false;
    if (namespaceCount(namespace) >= MAX_PER_NAMESPACE) return false;
    entry = { timestamps: [] };
    store.set(key, entry);
  }

  const cutoff = now - WINDOW_MS;
  entry.timestamps = entry.timestamps.filter((timestamp) => timestamp > cutoff);

  if (entry.timestamps.length >= limit) {
    return false;
  }

  entry.timestamps.push(now);
  return true;
}

export function resetRateLimitStore(): void {
  store.clear();
  lastSweepAt = 0;
}

export function getRateLimitStoreSize(): number {
  return store.size;
}
