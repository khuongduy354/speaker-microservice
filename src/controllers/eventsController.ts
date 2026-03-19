import { Request, Response } from "express";
import { findEventsBySpeaker } from "../firecrawlClient.js";
import { dedupeEvents, eventMatchesRequestedSpeaker } from "../helper/event.js";
import { parseSpeakers } from "../helper/speaker.js";

export async function getEventsHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const speakers = parseSpeakers(req.query.speaker);
  if (speakers.length === 0) {
    res.status(400).json({
      error:
        "Query parameter 'speaker' is required. Example: /events?speaker=TonyRobbins,Adam",
    });
    return;
  }

  try {
    const allResults = await Promise.all(
      speakers.map((speaker) => findEventsBySpeaker(speaker)),
    );
    const flattened = allResults.flat();
    const filtered = flattened.filter((event) =>
      eventMatchesRequestedSpeaker(event, speakers),
    );
    const deduped = dedupeEvents(filtered);

    res.status(200).json(deduped);
  } catch (error) {
    res.status(500).json({
      error: "Failed to fetch events from Firecrawl",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
}
