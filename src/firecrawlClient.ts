import Firecrawl from "firecrawl";
import { AppError, serializeError } from "./helper/errors.js";
import { normalizeUrl } from "./helper/firecrawl.js";
import { createLogger } from "./helper/logger.js";
import { extractEventsWithOpenAi } from "./helper/openai.js";
import { EventRecord } from "./types.js";
import "dotenv/config";

const logger = createLogger("firecrawlClient");
let firecrawlClient: Firecrawl | null = null;

const UNSUPPORTED_HOSTS = new Set([
  "facebook.com",
  "www.facebook.com",
  "instagram.com",
  "www.instagram.com",
  "x.com",
  "www.x.com",
  "twitter.com",
  "www.twitter.com",
  "linkedin.com",
  "www.linkedin.com",
  "tiktok.com",
  "www.tiktok.com",
]);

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

function isKnownUnsupportedUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return UNSUPPORTED_HOSTS.has(host);
  } catch {
    return false;
  }
}

function isUnsupportedSiteError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  const message = error.message.toLowerCase();
  return message.includes("we do not support this site");
}

export async function findEventsBySpeaker(
  speaker: string,
): Promise<EventRecord[]> {
  logger.info("Searching events for speaker", { speaker });
  const searchQuery = `${speaker} speaking events conference summit upcoming official site`;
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
  const urls = webResults
    .map((entry) => {
      if (!entry || typeof entry !== "object") {
        return "";
      }

      const maybeUrl = (entry as { url?: unknown }).url;
      return typeof maybeUrl === "string" ? normalizeUrl(maybeUrl) : "";
    })
    .filter((url) => url.length > 0);

  logger.debug("Firecrawl search completed", {
    speaker,
    resultCount: webResults.length,
    normalizedUrlCount: urls.length,
  });

  if (urls.length === 0) {
    logger.info("No candidate pages found for speaker", { speaker });
    return [];
  }

  const scrapedDocs: Array<{ url: string; markdown: string }> = [];
  for (const url of urls) {
    if (isKnownUnsupportedUrl(url)) {
      logger.info("Skipping known unsupported URL", { speaker, url });
      continue;
    }

    try {
      const scrapeResult = await firecrawl.scrape(url, {
        formats: ["markdown"],
      });

      const markdown =
        typeof scrapeResult.markdown === "string" ? scrapeResult.markdown : "";

      if (markdown.trim().length > 0) {
        scrapedDocs.push({ url, markdown });
      }
    } catch (error) {
      if (isUnsupportedSiteError(error)) {
        logger.info("Skipping unsupported URL returned by Firecrawl", {
          speaker,
          url,
        });
        continue;
      }

      logger.warn("Failed to scrape candidate page, continuing", {
        speaker,
        url,
        error: serializeError(error),
      });
    }
  }

  logger.debug("Scraping completed", {
    speaker,
    attemptedUrls: urls.length,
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
