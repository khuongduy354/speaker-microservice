import Firecrawl from "firecrawl";
import { AppError, serializeError } from "../helper/errors.js";
import { createLogger } from "../helper/logger.js";
import { extractEventsWithOpenAi } from "./openai.js";
import { EventRecord } from "../types.js";
import "dotenv/config";

const logger = createLogger("firecrawlClient");
let firecrawlClient: Firecrawl | null = null;
const SCRAPE_CONCURRENCY = 3;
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
): Promise<EventRecord[]> {
  logger.info("Searching events for speaker", { speaker });
  const searchQuery = `${speaker} speaking events conference summit site`;
  const firecrawl = getFirecrawlClient();

  let searchResponse: Awaited<ReturnType<typeof firecrawl.search>>;
  try {
    searchResponse = await firecrawl.search(searchQuery, {
      limit: 5,
      sources: ["web"],
      scrapeOptions: {
        formats: ["markdown"],
      },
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

  const scrapedDocs: Array<{ url: string; markdown: string }> = [];
  const urlsNeedingScrape: string[] = [];
  for (const candidate of searchCandidates) {
    if (isBlockedSiteUrl(candidate.url)) {
      logger.debug("Skipping blocked site before scrape request", {
        speaker,
        url: candidate.url,
      });
      continue;
    }

    if (candidate.markdown.trim().length > 0) {
      scrapedDocs.push({ url: candidate.url, markdown: candidate.markdown });
      continue;
    }

    urlsNeedingScrape.push(candidate.url);
  }

  logger.debug(
    "Starting scraping missing pages during first search of Firecrawl",
    {
      speaker,
      scrapeAttemptCount: urlsNeedingScrape.length,
    },
  );
  // handle in cases of missing content
  for (let i = 0; i < urlsNeedingScrape.length; i += SCRAPE_CONCURRENCY) {
    const batch = urlsNeedingScrape.slice(i, i + SCRAPE_CONCURRENCY);
    const batchResults = await Promise.all(
      batch.map(async (url) => {
        try {
          const scrapeResult = await firecrawl.scrape(url, {
            formats: ["markdown"],
          });

          const markdown =
            typeof scrapeResult.markdown === "string"
              ? scrapeResult.markdown
              : "";

          if (markdown.trim().length === 0) {
            return null;
          }

          return { url, markdown };
        } catch (error) {
          if (isUnsupportedSiteError(error)) {
            logger.info("Skipping unsupported URL returned by Firecrawl", {
              speaker,
              url,
            });
            return null;
          }

          logger.warn("Failed to scrape candidate page, continuing", {
            speaker,
            url,
            error: serializeError(error),
          });
          return null;
        }
      }),
    );

    for (const result of batchResults) {
      if (!result) {
        continue;
      }

      scrapedDocs.push(result);
    }
  }

  logger.debug("Scraping completed", {
    speaker,
    attemptedUrls: urls.length,
    scrapeAttemptCount: urlsNeedingScrape.length,
    scrapedDocumentCount: scrapedDocs.length,
  });

  try {
    return await extractEventsWithOpenAi(speaker, scrapedDocs);
  } catch (error) {
    logger.error("OpenAI event extraction failed", {
      speaker,
      scrapedDocumentCount: scrapedDocs.length,
      error: serializeError(error),
    });
    throw error;
  }
}
