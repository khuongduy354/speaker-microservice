import Firecrawl from "firecrawl";
import {
  EVENT_EXTRACT_SCHEMA,
  normalizeUrl,
  parseExtractedEvents,
} from "./helper/firecrawl.js";
import { EventRecord } from "./types.js";
import "dotenv/config";

function assertApiKey(): string {
  const key = process.env.FIRECRAWL_API_KEY;
  if (!key) {
    throw new Error("Missing FIRECRAWL_API_KEY environment variable.");
  }

  return key;
}

const firecrawl = new Firecrawl({
  apiKey: assertApiKey(),
});

export async function findEventsBySpeaker(
  speaker: string,
): Promise<EventRecord[]> {
  const searchQuery = `${speaker} speaking events conference summit upcoming official site`;

  const searchResponse = await firecrawl.search(searchQuery, {
    limit: 5,
    sources: ["web"],
  });

  const webResults = searchResponse.web ?? [];
  const urls = webResults
    .map((entry) => {
      if (!entry || typeof entry !== "object") {
        return "";
      }

      const maybeUrl = (entry as { url?: unknown }).url;
      return typeof maybeUrl === "string" ? normalizeUrl(maybeUrl) : "";
    })
    .filter((url) => url.length > 0);

  if (urls.length === 0) {
    return [];
  }

  const scrapedUrls: string[] = [];
  for (const url of urls) {
    try {
      await firecrawl.scrape(url, {
        formats: ["markdown"],
      });
      scrapedUrls.push(url);
    } catch {
      // Ignore individual scrape failures and continue.
    }
  }

  const extractionTargetUrls = scrapedUrls.length > 0 ? scrapedUrls : urls;
  const today = new Date().toISOString().slice(0, 10);

  const agentResponse = await firecrawl.agent({
    urls: extractionTargetUrls,
    prompt: `Extract upcoming public events where ${speaker} is a speaker. Only include events on or after ${today}. Return exact values from source pages.`,
    schema: EVENT_EXTRACT_SCHEMA,
    strictConstrainToURLs: true,
  });

  if (agentResponse.status === "failed") {
    throw new Error(agentResponse.error ?? "Firecrawl agent failed");
  }

  return parseExtractedEvents(agentResponse.data ?? agentResponse);
}
