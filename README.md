# speaker-microservice

A TypeScript microservice using Express, Firecrawl (search/scrape), and OpenAI (structured extraction) to return events for requested speakers.

## Requirements

- Node.js 20+
- Firecrawl API key
- OpenAI API key
- Optional: `OPENAI_MODEL` (default: `gpt-4.1-mini`)

## Setup

1. Copy `.env.example` to `.env`
2. Set `FIRECRAWL_API_KEY`
3. Set `OPENAI_API_KEY`
4. Install deps:
   - `npm install`

## Run

- Dev: `npm run dev`
- Build: `npm run build`
- Start compiled server: `npm start`

Server default port: `3000`

## Logging

- Logs support two formats: `pretty` (human-friendly) and `json` (machine-friendly).
- Set `LOG_FORMAT` to control output style: `pretty`, `json`.
- All log levels are emitted by default (`debug`, `info`, `warn`, `error`).
- Default format: `pretty`.

## Endpoint

- `GET /events?speaker=TonyRobbin,Adam`

Returns:

- Array of event objects:
  - `event_name`
  - `date`
  - `location`
  - `url`
  - `speakers`

Error responses include:

- `error`: safe error message
- `code`: machine-readable error code

## Extraction flow

Per speaker:

1. Search candidate pages (`search`) for URLs first
2. Normalize + dedupe candidate URLs and filter blocked hosts
3. Scrape each candidate URL independently (`scrape`)
4. For each scraped doc, call OpenAI extraction immediately (in parallel per URL)
5. Wait for all candidate tasks to settle, aggregate extracted events, then validate with Zod before returning



## Code structure

- `src/server.ts`: Express server + route wiring
- `src/controllers/eventsController.ts`: request handler logic for `/events`
- `src/services/firecrawlClient.ts`: Firecrawl search/scrape orchestration
- `src/services/openai.ts`: OpenAI structured extraction call
- `src/schema/eventExtraction.ts`: extraction schema + payload validation
- `src/helper/*`: reusable helpers (speaker parsing, event filtering, URL normalization, logging, errors)
- `src/types.ts`: shared types
