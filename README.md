# speaker-microservice

A TypeScript microservice using Express, Firecrawl (search/scrape), and OpenAI (structured extraction) to return events for requested speakers.

## Requirements

- Node.js 20+
- Firecrawl API key
- OpenAI API key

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
- Set `LOG_LEVEL` to control verbosity: `debug`, `info`, `warn`, `error`.
- Set `LOG_FORMAT` to control output style: `pretty`, `json`.
- Default level: `info`.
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

1. Search candidate pages (`search`)
2. Normalize + dedupe candidate URLs and reuse markdown from search results when available
3. Scrape remaining candidate pages with bounded concurrency (`scrape`)
4. Send scraped markdown to OpenAI with JSON schema response format
5. Validate extracted records with Zod (all event fields required)

## Load test

File: `src/testing/load-test.ts`

Run:

- `npm run load:test`

Optional envs:

- `TARGET_URL` (default: `http://localhost:3000/events?speaker=TonyRobbin,Adam`)
- `REQUESTS` (default: `100`)
- `CONCURRENCY` (default: `20`)

## Code structure

- `src/server.ts`: Express server + route wiring
- `src/controllers/eventsController.ts`: request handler logic for `/events`
- `src/firecrawlClient.ts`: Firecrawl search/scrape orchestration
- `src/helper/openai.ts`: OpenAI structured extraction call
- `src/schema/eventExtraction.ts`: extraction schema + payload validation
- `src/helper/*`: reusable helpers (speaker parsing, event filtering, URL normalization, load-test math)
- `src/testing/load-test.ts`: load test runner
