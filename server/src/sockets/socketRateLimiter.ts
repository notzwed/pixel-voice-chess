export interface SocketRateLimiter {
  allow(socketId: string): boolean;
  clear(socketId: string): void;
}

export function createSocketRateLimiter(
  windowMs: number,
  maxEvents: number,
  now: () => number = Date.now
): SocketRateLimiter {
  const buckets = new Map<string, { startedAt: number; count: number }>();
  return {
    allow(socketId) {
      const currentTime = now();
      const bucket = buckets.get(socketId);
      if (!bucket || currentTime - bucket.startedAt >= windowMs) {
        buckets.set(socketId, { startedAt: currentTime, count: 1 });
        return true;
      }
      bucket.count += 1;
      return bucket.count <= maxEvents;
    },
    clear(socketId) {
      buckets.delete(socketId);
    }
  };
}
