# Questions ?  

Which fields are required


# Decisions 
- Node.js for I/O intensive tasks 

- For multiple speakers, we can batch them using Promise.all, if there're too much requests 
Rate limiting: https://docs.firecrawl.dev/rate-limits. Queueing is generous. 


- Firecrawl with LLM vs Web search and manual extraction? 
/extract fireCrawl limitations:  

https://docs.firecrawl.dev/features/extract#known-limitations-beta

1. Large-Scale Site Coverage
Full coverage of massive sites (e.g., “all products on Amazon”) in a single request is not yet supported. 

2. Complex Logical Queries
Requests like “find every post from 2025” may not reliably return all expected data. More advanced query capabilities are in progress.  

Since we're looking for a specific speaker's event, we can 



### /extract endpoint is deprecated, they telll to use the /agent for automnomus
- https://docs.firecrawl.dev/developer-guides/usage-guides/choosing-the-data-extractor 

### /agent is long due to LLM processing, violates SLA <10s 


we dont know what the LLM is doing

so search + openai looks like the only option. tradeoffs: it limits to static sites, LLM may be more extensive research 

We only need basic information about speakers


### Only url is required, cuz we can open the page manually and check for other infos, in case the fields are missing 


# Improvements 

- Rate limit
- More advanced tags for events ? like speaker A and speaker B, time filter 