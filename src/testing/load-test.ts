import http from "node:http";
import { chunkRequests, summarizeLatencies } from "../helper/loadTest.js";

const baseUrl =
  process.env.TARGET_URL ??
  "http://localhost:3000/events?speaker=TonyRobbin,Adam";
const totalRequests = Number(process.env.REQUESTS ?? 100);
const concurrency = Number(process.env.CONCURRENCY ?? 20);

function runSingleRequest(url: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const start = Date.now();

    const req = http.get(url, (res) => {
      res.resume();
      res.on("end", () => {
        resolve(Date.now() - start);
      });
    });

    req.on("error", reject);
  });
}

async function worker(
  url: string,
  requestCount: number,
  latencies: number[],
): Promise<void> {
  for (let i = 0; i < requestCount; i += 1) {
    const latency = await runSingleRequest(url);
    latencies.push(latency);
  }
}

async function main(): Promise<void> {
  const startedAt = Date.now();
  const latencies: number[] = [];

  const chunks = chunkRequests(totalRequests, concurrency);
  await Promise.all(chunks.map((count) => worker(baseUrl, count, latencies)));

  const totalTimeMs = Date.now() - startedAt;
  const summary = summarizeLatencies(latencies, totalRequests, totalTimeMs);

  console.log(
    JSON.stringify(
      {
        url: baseUrl,
        requests: totalRequests,
        concurrency,
        totalTimeMs,
        requestsPerSecond: summary.requestsPerSecond,
        latencyMs: summary.latencyMs,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error("Load test failed", error);
  process.exit(1);
});
