import { EventRecord } from "../types.js";

function normalizeName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function normalizeUrlForDedupe(url: string): string {
  const raw = url.trim().toLowerCase();
  if (!raw) {
    return "";
  }

  try {
    const parsed = new URL(raw);
    parsed.hash = "";
    if (parsed.pathname.endsWith("/") && parsed.pathname !== "/") {
      parsed.pathname = parsed.pathname.slice(0, -1);
    }

    return parsed.toString().toLowerCase();
  } catch {
    return raw.replace(/\/+$/, "");
  }
}

export function eventMatchesRequestedSpeaker(
  event: EventRecord,
  requestedSpeakers: string[],
): boolean {
  const requestedNormalized = requestedSpeakers.map(normalizeName);
  const eventSpeakersNormalized = event.speakers.map(normalizeName);

  return requestedNormalized.some((candidate) =>
    eventSpeakersNormalized.some(
      (speaker) => speaker.includes(candidate) || candidate.includes(speaker),
    ),
  );
}

export function dedupeEvents(events: EventRecord[]): EventRecord[] {
  const seen = new Set<string>();
  const deduped: EventRecord[] = [];

  for (const event of events) {
    const key = normalizeUrlForDedupe(event.url);
    if (key.length === 0) {
      continue;
    }

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    deduped.push(event);
  }

  return deduped;
}
