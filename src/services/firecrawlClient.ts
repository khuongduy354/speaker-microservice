import Firecrawl from "firecrawl";
import { AppError, serializeError } from "../helper/errors.js";
import { createLogger } from "../helper/logger.js";
import { EventRecord } from "../types.js";
import { ExtractEventsFn } from "./extractionContract.js";
import "dotenv/config";

const logger = createLogger("firecrawlClient");
let firecrawlClient: Firecrawl | null = null;
const BLOCKED_SITE_HOSTS = new Set<string>([
  "facebook.com",
  "www.facebook.com",
  "instagram.com",
  "www.instagram.com",
  "linkedin.com",
  "www.linkedin.com",
  "x.com",
  "www.x.com",
  "twitter.com",
  "www.twitter.com",
  "youtube.com",
  "www.youtube.com",
  "tiktok.com",
  "www.tiktok.com",
]);

export function normalizeUrl(url: string): string {
  try {
    const parsed = new URL(url.trim());
    return parsed.toString();
  } catch {
    return "";
  }
}

function isBlockedSiteUrl(url: string): boolean {
  try {
    const { hostname } = new URL(url);
    const normalizedHostname = hostname.toLowerCase();

    if (BLOCKED_SITE_HOSTS.has(normalizedHostname)) {
      return true;
    }

    return [...BLOCKED_SITE_HOSTS].some((blockedHost) => {
      return normalizedHostname.endsWith(`.${blockedHost}`);
    });
  } catch {
    return false;
  }
}

function assertApiKey(): string {
  const key = process.env.FIRECRAWL_API_KEY;
  if (!key) {
    throw new AppError("Server misconfiguration", {
      statusCode: 500,
      code: "CONFIG_MISSING_FIRECRAWL_KEY",
      expose: false,
    });
  }

  return key;
}

function getFirecrawlClient(): Firecrawl {
  if (firecrawlClient) {
    return firecrawlClient;
  }

  firecrawlClient = new Firecrawl({
    apiKey: assertApiKey(),
  });

  return firecrawlClient;
}

function isUnsupportedSiteError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  const message = error.message.toLowerCase();
  return message.includes("we do not support this site");
}

function getMarkdownFromSearchEntry(entry: unknown): string {
  if (!entry || typeof entry !== "object") {
    return "";
  }

  const maybeMarkdown = (entry as { markdown?: unknown }).markdown;
  return typeof maybeMarkdown === "string" ? maybeMarkdown : "";
}

export async function findEventsBySpeaker(
  speaker: string,
  extractEvents: ExtractEventsFn,
): Promise<EventRecord[]> {
  logger.info("Searching events for speaker", { speaker });
  const searchQuery = `${speaker} speaking events conference summit site`;
  const firecrawl = getFirecrawlClient();

  let searchResponse: Awaited<ReturnType<typeof firecrawl.search>>;
  try {
    searchResponse = await firecrawl.search(searchQuery, {
      limit: 5,
      sources: ["web"],
    });
  } catch (error) {
    logger.error("Firecrawl search failed", {
      speaker,
      query: searchQuery,
      error: serializeError(error),
    });
    throw new AppError("Failed to query event sources", {
      statusCode: 502,
      code: "UPSTREAM_FIRECRAWL_SEARCH_FAILED",
      expose: true,
      cause: error,
    });
  }

  const webResults = searchResponse.web ?? [];
  const candidateByUrl = new Map<string, { url: string; markdown: string }>();
  let blockedUrlCount = 0;
  for (const entry of webResults) {
    if (!entry || typeof entry !== "object") {
      continue;
    }

    const maybeUrl = (entry as { url?: unknown }).url;
    const url = typeof maybeUrl === "string" ? normalizeUrl(maybeUrl) : "";
    if (url.length === 0) {
      continue;
    }

    if (isBlockedSiteUrl(url)) {
      blockedUrlCount += 1;
      continue;
    }

    const markdown = getMarkdownFromSearchEntry(entry);
    const existing = candidateByUrl.get(url);
    if (!existing) {
      candidateByUrl.set(url, { url, markdown });
      continue;
    }

    if (existing.markdown.trim().length === 0 && markdown.trim().length > 0) {
      candidateByUrl.set(url, { url, markdown });
    }
  }

  const searchCandidates = [...candidateByUrl.values()];
  const urls = searchCandidates.map((candidate) => candidate.url);

  logger.debug("Firecrawl search completed", {
    speaker,
    resultCount: webResults.length,
    normalizedUrlCount: urls.length,
    blockedUrlCount,
  });

  if (urls.length === 0) {
    logger.info("No candidate pages found for speaker", { speaker });
    return [];
  }

  logger.debug("Starting per-candidate scrape and extraction pipeline", {
    speaker,
    candidateCount: searchCandidates.length,
  });

  const extractedEvents: EventRecord[] = [];
  let processedDocCount = 0;

  const extractionTasks = searchCandidates.map(async (candidate) => {
    const url = candidate.url;
    let markdown = candidate.markdown;

    if (markdown.trim().length === 0) {
      try {
        const scrapeResult = await firecrawl.scrape(url, {
          formats: ["markdown"],
          onlyMainContent: true,
          timeout: 2000,
        });

        markdown =
          typeof scrapeResult.markdown === "string"
            ? scrapeResult.markdown
            : "";
      } catch (error) {
        if (isUnsupportedSiteError(error)) {
          logger.info("Skipping unsupported URL returned by Firecrawl", {
            speaker,
            url,
          });
          return [] as EventRecord[];
        }

        logger.warn("Failed to scrape candidate page, continuing", {
          speaker,
          url,
          error: serializeError(error),
        });
        return [] as EventRecord[];
      }
    }

    if (markdown.trim().length === 0) {
      logger.debug("Skipping candidate with empty markdown", {
        speaker,
        url,
      });
      return [] as EventRecord[];
    }

    processedDocCount += 1;

    try {
      const events = await extractEvents(speaker, [{ url, markdown }]);
      extractedEvents.push(...events);
      logger.debug("Candidate extracted", {
        speaker,
        url,
        extractedCount: events.length,
        processedDocCount,
      });
      return events;
    } catch (error) {
      logger.error("OpenAI event extraction failed", {
        speaker,
        url,
        processedDocCount,
        error: serializeError(error),
      });
      return [] as EventRecord[];
    }
  });

  if (extractionTasks.length > 0) {
    await Promise.allSettled(extractionTasks);
  }

  logger.debug("Per-candidate extraction completed", {
    speaker,
    attemptedUrls: urls.length,
    processedDocCount,
    extractedEventCount: extractedEvents.length,
  });

  return extractedEvents;
}
