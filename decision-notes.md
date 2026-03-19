# Questions ?

# Decisions

- Choose Express.js due to the I/O bound nature of the service, its event loop can help tremendously. 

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

- Additional tradeoffs in current codebase:
  - Firecrawl strategy (`search` + `scrape`) instead of Firecrawl extraction endpoint:
    - Better control, more predictable performance, and easier fallback handling.
    - Tradeoff: quality now depends on OpenAI extraction prompt/schema and source page quality.

  - Response quality vs latency:
    - Running extraction per speaker concurrently improves latency.
    - Tradeoff: more concurrent upstream calls can hit rate limits and increase failure probability under load due to no backpressure or retry logic implemented yet.

  - Strict schema validation:
    - Prevents malformed output.
    
### Missing 
  - Operational safeguards not implemented yet:
    - No cache for repeated speaker queries.
    - No endpoint-level rate limiting.

### Optimizations 


```js
// this perform search and scrape at the same time which reduce roundtrips 
    searchResponse = await firecrawl.search(searchQuery, {
      limit: 5,
      sources: ["web"],
      scrapeOptions: {
        formats: ["markdown"],
      },
    });
```
- For multiple speakers, we can batch them using Promise.all, and perform multiple Firecrawl concurrent search and scrape. Depending on Firecrawl subscription plan (rate limit), this can significantly reduce the response time.
- Rate limiting: https://docs.firecrawl.dev/rate-limits. 


- Dedupes candidate URLs before scraping. 
- Add a blocked sites list and filter URLs before sending scrape requests (for unsupported/high-noise domains like major social media). This reduces wasted requests and improves extraction signal quality.
