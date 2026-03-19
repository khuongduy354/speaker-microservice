# Decisions 

- Choose Express.js due to the I/O bound nature of the service, its event loop can help tremendously. 

- Only url field is required, other field can go missing. 
Justification: we can click on url to get other infos manually. Other field if missing still returns. 

- Graceful error return 
- Picked model gpt-4.1-nano: it super fast, very important decision

- Firecrawl and OpenAI decisions? 
  - /extract fireCrawl limitations:
  https://docs.firecrawl.dev/features/extract#known-limitations-beta 
  - The endpoint is also currently deprecated: 
  https://docs.firecrawl.dev/developer-guides/usage-guides/choosing-the-data-extractor   
  - /agent endpoint use a LLM and fetches the web many times, causing very long response time, which violates our SLA. 

  -> The viable option is to use Firecrawl search + scrape, and Open AI to extract the data ourselves.

  - Potential tradeoffs: 
    - LLM search is more extensive and can find more data.  
    - Search + scrape is limited to static sites, unlike LLM, which clicks on the site and wait for the Javascript to load 
    - Firecrawl strategy (`search` + `scrape`) instead of Firecrawl extraction endpoint:
    - Better control, more predictable performance, and easier fallback handling.
    - Quality now depends on OpenAI extraction prompt/schema and source page quality.


  - Strict schema validation:
    - Prevents malformed output.

  - Reduced limit search results to 3 to reduce response time, and max timeout 2000s
  with the tradeoff of potentially missing some events.
    
### Missing 
  - More concurrent upstream calls can hit rate limits and increase failure probability under load due to no backpressure or retry logic implemented yet.
  - Operational safeguards not implemented yet:
    - No cache for repeated speaker queries.
    - No endpoint-level rate limiting.
    - No explicit timeout/retry/backoff policy for Firecrawl/OpenAI calls in [src/services/firecrawlClient.ts](src/services/firecrawlClient.ts) and [src/services/openai.ts](src/services/openai.ts), increasing risk of long-tail latency and transient-failure drops.

### Optimizations 


```js
// OLD: search + scrapeOptions together (disabled)
// searchResponse = await firecrawl.search(searchQuery, {
//   limit: 5,
//   sources: ["web"],
//   scrapeOptions: {
//     formats: ["markdown"],
//   },
// });

// NEW: search URLs first, then scrape each URL and run OpenAI extraction immediately per URL
searchResponse = await firecrawl.search(searchQuery, {
  limit: 5,
  sources: ["web"],
});

const extractionTasks = searchCandidates.map(async (candidate) => {
  const scrapeResult = await firecrawl.scrape(candidate.url, {
    formats: ["markdown"],
    onlyMainContent: true,
    timeout: 2000,
  });

  const markdown = typeof scrapeResult.markdown === "string"
    ? scrapeResult.markdown
    : "";

  if (!markdown.trim()) return [];

  // run OpenAI now for this doc, no waiting for all docs
  return await extractEventsWithOpenAi(speaker, [{ url: candidate.url, markdown }]);
});

await Promise.allSettled(extractionTasks);
```
- For multiple speakers, we can batch them using Promise.all, and perform multiple Firecrawl concurrent search and scrape. Depending on Firecrawl subscription plan (rate limit), this can significantly reduce the response time.
- Rate limiting: https://docs.firecrawl.dev/rate-limits. 


- Dedupes candidate URLs before scraping. 
- Add a blocked sites list and filter URLs before sending scrape requests (for unsupported/high-noise domains like major social media). This reduces wasted requests and improves extraction signal quality.
