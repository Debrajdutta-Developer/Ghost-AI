# Live news and weather API

These endpoints are served by the existing `/api/search` router. They use public upstream APIs and require no additional API key.

## Live news

`GET /api/search/news?q=India%20technology`

- Provider: GDELT DOC 2.0.
- Searches the latest 24 hours and returns up to 10 article links.
- Results include title, HTTPS URL, publisher domain, indexed date, language, and source country when supplied.
- Responses are cached in memory for 90 seconds. The server enforces a five-second upstream cooldown to respect the public provider.
- A provider response is news coverage, not verified fact. Important claims require independent corroboration.

GDELT DOC 2.0 documentation: https://blog.gdeltproject.org/gdelt-doc-2-0-api-debuts/

## Current weather and three-day forecast

`GET /api/search/weather?latitude=22.57&longitude=88.36`

- Provider: Open-Meteo.
- Requires explicit latitude and longitude from the client; the server does not infer or track a user's location.
- Returns current conditions and a three-day daily forecast, with timezone supplied by Open-Meteo.
- Responses are cached in memory for 90 seconds.
- No API key is required. Attribute weather data to Open-Meteo.

Open-Meteo documentation: https://open-meteo.com/en/docs

## Operational notes

- Both endpoints are server-side proxy routes; browser clients never need upstream credentials.
- Upstream errors are sanitized. Only HTTPS article links are returned.
- Weather coordinates are range-validated.
- GDELT queries are limited to 2–120 printable characters.
- The existing scholarly/general web search remains available at `GET /api/search?q=...`.
- These routes are an API integration baseline. They do not yet add a weather/news panel to the chat interface or automatically inject live data into every AI response.
