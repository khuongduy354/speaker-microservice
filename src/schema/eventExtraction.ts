import { createLogger } from "../helper/logger.js";
import { z } from "zod";

const logger = createLogger("eventExtractionSchema");

const eventRecordSchema = z.object({
  event_name: z.string().trim(),
  date: z.string().trim(),
  location: z.string().trim(),
  url: z.string().trim().url(),
  speakers: z.array(z.string().trim()),
});

export type EventRecordType = z.infer<typeof eventRecordSchema>;

export const EVENT_EXTRACT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    events: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          event_name: { type: "string" },
          date: { type: "string" },
          location: { type: "string" },
          url: { type: "string" },
          speakers: {
            type: "array",
            items: { type: "string" },
          },
        },
        required: ["event_name", "date", "location", "url", "speakers"],
      },
    },
  },
  required: ["events"],
} as const;

export function parseExtractedEvents(payload: unknown): EventRecordType[] {
  const candidateArrays: unknown[] = [];

  if (Array.isArray(payload)) {
    candidateArrays.push(payload);
  }

  if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;
    if (Array.isArray(obj.events)) {
      candidateArrays.push(obj.events);
    }

    if (obj.data && typeof obj.data === "object") {
      const dataObj = obj.data as Record<string, unknown>;
      if (Array.isArray(dataObj.events)) {
        candidateArrays.push(dataObj.events);
      }
    }
  }

  for (const arr of candidateArrays) {
    if (!Array.isArray(arr)) {
      continue;
    }

    const parsed: EventRecordType[] = [];
    for (const item of arr) {
      if (!item || typeof item !== "object") {
        continue;
      }

      const record = item as Record<string, unknown>;
      const speakersRaw = record.speakers;
      const speakers = Array.isArray(speakersRaw)
        ? speakersRaw.filter(
            (s): s is string => typeof s === "string" && s.trim().length > 0,
          )
        : [];

      const event: EventRecordType = {
        event_name: String(record.event_name ?? "").trim(),
        date: String(record.date ?? "").trim(),
        location: String(record.location ?? "").trim(),
        url: String(record.url ?? "").trim(),
        speakers,
      };

      const validated = eventRecordSchema.safeParse(event);
      if (validated.success) {
        parsed.push(validated.data);
      } else {
        // If validation fails, we skip the record but log a warning for visibility
        logger.warn("Skipping invalid event record extracted from OpenAI", {
          event,
          issues: validated.error.issues,
        });
      }
    }

    if (parsed.length > 0) {
      return parsed;
    }
  }

  return [];
}
