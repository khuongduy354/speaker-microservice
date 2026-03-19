import { EventRecord } from "../types.js";

function normalizeName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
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
    const key = `${event.event_name.toLowerCase()}|${event.date}|${event.url.toLowerCase()}`;
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    deduped.push(event);
  }

  return deduped;
}
