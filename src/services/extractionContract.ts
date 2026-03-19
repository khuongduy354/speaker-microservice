import { EventRecord } from "../types.js";

export type ScrapedDocument = {
  url: string;
  markdown: string;
};

export type ExtractEventsFn = (
  speaker: string,
  scrapedDocs: ScrapedDocument[],
) => Promise<EventRecord[]>;
