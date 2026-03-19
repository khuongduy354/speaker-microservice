A microservice with 1 endpoint 

GET /events?speaker=TonyRobbin,Adam
SLA: <10s per request

return  

```json 
// contains events with TonyRobbin or Adam
[{
    "event_name": "Unleash the Power Within", 
    "date": "2024-09-01", 
    "location": "Las Vegas, NV", 
    "url": "https://www.tonyrobbins.com/events/unleash-the-power-within-las-vegas/",
    "speakers": ["Tony Robbins"]
},
{
    "event_name": "Adam's Leadership Summit", 
    "date": "2024-10-15", 
    "location": "New York, NY", 
    "url": "https://www.adamsleadershipsummit.com/",
    "speakers": ["Adam"]
}
]
```

Use firecrawl for searching, scraping and extract structured output 

code in Typescript standard http module. 

create a load test file 




