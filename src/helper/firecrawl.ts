import { EventRecord } from "../types.js";
import { z } from "zod";

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const parsedDate = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsedDate.getTime())) {
    return false;
  }

  return parsedDate.toISOString().slice(0, 10) === value;
}

const eventRecordSchema = z.object({
  event_name: z.string().trim().min(1),
  date: z
    .string()
    .trim()
    .refine(isIsoDate, "date must be in YYYY-MM-DD format"),
  location: z.string().trim().min(1),
  url: z.string().trim().url(),
  speakers: z.array(z.string().trim().min(1)).min(1),
});

export const EVENT_EXTRACT_SCHEMA = {
  type: "object",
  properties: {
    events: {
      type: "array",
      items: {
        type: "object",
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

export function normalizeUrl(url: string): string {
  try {
    const parsed = new URL(url.trim());
    return parsed.toString();
  } catch {
    return "";
  }
}

export function parseExtractedEvents(payload: unknown): EventRecord[] {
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

    const parsed: EventRecord[] = [];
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

      const event: EventRecord = {
        event_name: String(record.event_name ?? "").trim(),
        date: String(record.date ?? "").trim(),
        location: String(record.location ?? "").trim(),
        url: String(record.url ?? "").trim(),
        speakers,
      };

      const validated = eventRecordSchema.safeParse(event);
      if (validated.success) {
        parsed.push(validated.data);
      }
    }

    if (parsed.length > 0) {
      return parsed;
    }
  }

  return [];
}
