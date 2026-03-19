import {
  EVENT_EXTRACT_SCHEMA,
  parseExtractedEvents,
} from "../schema/eventExtraction.js";
import { AppError, serializeError } from "../helper/errors.js";
import { createLogger } from "../helper/logger.js";
import { EventRecord } from "../types.js";

type ScrapedDocument = {
  url: string;
  markdown: string;
};

const logger = createLogger("openaiHelper");

function assertOpenAiApiKey(): string {
  const key = process.env.OPENAI_API_KEY;
  if (!key) {
    throw new AppError("Server misconfiguration", {
      statusCode: 500,
      code: "CONFIG_MISSING_OPENAI_KEY",
      expose: false,
    });
  }

  return key;
}

function buildOpenAiInput(
  speaker: string,
  scrapedDocs: ScrapedDocument[],
): string {
  const docs = scrapedDocs.map((doc) => ({
    url: doc.url,
    markdown: doc.markdown.slice(0, 10000),
  }));

  return JSON.stringify({ speaker, docs });
}

export async function extractEventsWithOpenAi(
  speaker: string,
  scrapedDocs: ScrapedDocument[],
): Promise<EventRecord[]> {
  if (scrapedDocs.length === 0) {
    logger.info(
      "Skipped OpenAI extraction because no scraped docs were available",
      {
        speaker,
      },
    );
    return [];
  }

  const apiKey = assertOpenAiApiKey();
  const model = process.env.OPENAI_MODEL ?? "gpt-4.1-mini";

  logger.debug("Calling OpenAI for event extraction", {
    speaker,
    model,
    documentCount: scrapedDocs.length,
  });

  let response: Response;
  try {
    response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "events_response",
            strict: true,
            schema: EVENT_EXTRACT_SCHEMA,
          },
        },
        messages: [
          {
            role: "system",
            content:
              "Extract public events where the requested speaker appears. Use exact values from provided pages.",
          },
          {
            role: "user",
            content: buildOpenAiInput(speaker, scrapedDocs),
          },
        ],
      }),
    });
  } catch (error) {
    logger.error("OpenAI request failed before receiving a response", {
      speaker,
      model,
      error: serializeError(error),
    });
    throw new AppError("Failed to extract events", {
      statusCode: 502,
      code: "UPSTREAM_OPENAI_REQUEST_FAILED",
      expose: true,
      cause: error,
    });
  }

  const responseText = await response.text();
  if (!response.ok) {
    logger.error("OpenAI returned an error response", {
      speaker,
      model,
      status: response.status,
      responseBody: responseText,
    });
    throw new AppError("Failed to extract events", {
      statusCode: 502,
      code: "UPSTREAM_OPENAI_RESPONSE_FAILED",
      expose: true,
    });
  }

  let payload: {
    choices?: Array<{ message?: { content?: string | null } }>;
  };
  try {
    payload = JSON.parse(responseText) as {
      choices?: Array<{ message?: { content?: string | null } }>;
    };
  } catch (error) {
    logger.error("OpenAI response was not valid JSON", {
      speaker,
      model,
      error: serializeError(error),
    });
    throw new AppError("Failed to extract events", {
      statusCode: 502,
      code: "UPSTREAM_OPENAI_INVALID_JSON",
      expose: true,
      cause: error,
    });
  }

  const content = payload.choices?.[0]?.message?.content;
  if (!content) {
    logger.warn("OpenAI returned empty extraction content", {
      speaker,
      model,
    });
    return [];
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch (error) {
    logger.warn("OpenAI extraction content was not valid JSON", {
      speaker,
      model,
      error: serializeError(error),
    });
    return [];
  }

  const events = parseExtractedEvents(parsed);
  logger.info("OpenAI extraction completed", {
    speaker,
    model,
    extractedEventCount: events.length,
  });
  return events;
}
