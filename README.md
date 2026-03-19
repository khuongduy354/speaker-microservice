# speaker-microservice

A TypeScript microservice using Express and the Firecrawl SDK to return events for requested speakers.

## Requirements

- Node.js 20+
- Firecrawl API key

## Setup

1. Copy `.env.example` to `.env`
2. Set `FIRECRAWL_API_KEY`
3. Install deps:
   - `npm install`

## Run

- Dev: `npm run dev`
- Build: `npm run build`
- Start compiled server: `npm start`

Server default port: `3000`

## Endpoint

- `GET /events?speaker=TonyRobbin,Adam`

Returns:

- Array of event objects:
  - `event_name`
  - `date`
  - `location`
  - `url`
  - `speakers`

## Firecrawl flow

Per speaker:

1. Search candidate pages (`search`)
2. Scrape candidate pages (`scrape`)
3. Extract structured events (`extract` with JSON schema)
4. Validate extracted records with Zod (including URL and ISO date)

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
- `src/firecrawlClient.ts`: Firecrawl SDK integration
- `src/helper/*`: reusable helpers (speaker parsing, event filtering, extract parsing, load-test math)
- `src/testing/load-test.ts`: load test runner
