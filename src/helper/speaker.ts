export function parseSpeakers(rawSpeakerParam: unknown): string[] {
  const speakerValues: string[] = [];

  if (typeof rawSpeakerParam === "string") {
    speakerValues.push(rawSpeakerParam);
  } else if (Array.isArray(rawSpeakerParam)) {
    for (const value of rawSpeakerParam) {
      if (typeof value === "string") {
        speakerValues.push(value);
      }
    }
  }

  if (speakerValues.length === 0) {
    return [];
  }

  return [
    ...new Set(
      speakerValues
        .flatMap((value) => value.split(","))
        .map((name) => name.trim())
        .filter((name) => name.length > 0),
    ),
  ];
}
