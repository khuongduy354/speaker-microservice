export function chunkRequests(total: number, workers: number): number[] {
  if (workers <= 0) {
    return [];
  }

  const chunks = new Array(workers).fill(0);

  for (let i = 0; i < total; i += 1) {
    chunks[i % workers] += 1;
  }

  return chunks;
}

export function summarizeLatencies(
  latencies: number[],
  totalRequests: number,
  totalTimeMs: number,
): {
  requestsPerSecond: number;
  latencyMs: { min: number; avg: number; p95: number; max: number };
} {
  const sorted = [...latencies].sort((a, b) => a - b);
  const min = sorted[0] ?? 0;
  const max = sorted[sorted.length - 1] ?? 0;
  const avg =
    sorted.length > 0
      ? sorted.reduce((sum, n) => sum + n, 0) / sorted.length
      : 0;
  const p95 =
    sorted.length > 0
      ? (sorted[Math.floor(sorted.length * 0.95) - 1] ?? max)
      : 0;

  return {
    requestsPerSecond:
      totalTimeMs > 0 ? totalRequests / (totalTimeMs / 1000) : 0,
    latencyMs: {
      min,
      avg: Number(avg.toFixed(2)),
      p95,
      max,
    },
  };
}
