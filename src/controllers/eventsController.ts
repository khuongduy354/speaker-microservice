import { Request, Response } from "express";
import { findEventsBySpeaker } from "../services/firecrawlClient.js";
import { extractEventsWithOpenAi } from "../services/openai.js";
import { dedupeEvents, eventMatchesRequestedSpeaker } from "../helper/event.js";
import { serializeError, toAppError } from "../helper/errors.js";
import { createLogger } from "../helper/logger.js";
import { parseSpeakers } from "../helper/parseSpeakers.js";

const logger = createLogger("eventsController");

export async function getEventsHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const speakers = parseSpeakers(req.query.speaker);
  logger.debug("Incoming /events request", {
    rawSpeakerQuery: req.query.speaker,
    parsedSpeakers: speakers,
  });

  if (speakers.length === 0) {
    logger.warn("Rejected /events request due to missing speaker query", {
      query: req.query,
    });
    res.status(400).json({
      error:
        "Query parameter 'speaker' is required. Example: /events?speaker=TonyRobbins,Adam",
      code: "INVALID_QUERY",
    });
    return;
  }

  try {
    const allResults = await Promise.all(
      speakers.map((speaker) =>
        findEventsBySpeaker(speaker, extractEventsWithOpenAi),
      ),
    );
    const flattened = allResults.flat();
    const filtered = flattened.filter((event) =>
      eventMatchesRequestedSpeaker(event, speakers),
    );
    const deduped = dedupeEvents(filtered);

    logger.info("Successfully resolved /events request", {
      requestedSpeakers: speakers,
      rawEventsCount: flattened.length,
      returnedEventsCount: deduped.length,
    });

    res.status(200).json(deduped);
  } catch (error) {
    const appError = toAppError(error, "Failed to fetch events");
    logger.error("Failed to resolve /events request", {
      requestedSpeakers: speakers,
      error: serializeError(error),
    });

    const safeMessage =
      appError.expose || appError.statusCode < 500
        ? appError.message
        : "Internal server error";

    res.status(appError.statusCode).json({
      error: safeMessage,
      code: appError.code,
    });
  }
}
