# Historical analysis ("Closest in history")

The results page names the real governmental system and economic system, from any
civilization in history, that a user's design most resembles, with reasoning. It does the
same for the design moved to Mars, using isolated frontier settlements as analogues.

## How it works

1. The browser shows an **offline match** at once (`src/analysis/historicalMatch.ts`):
   a weighted distance over the stability model's 16 features plus "same political
   structure / same economic model", against 34 curated records in
   `src/data/historicalSystems.ts`. Government and economy use different weights.
2. It then calls `POST /api/analyze` (Netlify function, `netlify/functions/analyze.ts`).
   With `ANTHROPIC_API_KEY` set, the function asks Claude (`claude-sonnet-5-5`, effort
   `medium`, JSON-schema structured output, server-side fallback models enabled). The prompt
   includes the design, the model's readout, the offline picks and the reference records,
   but lets Claude choose any society in history.
3. The reply is checked against a schema; refusals, truncation, bad JSON and API errors
   all fall back to the offline match with a caveat. The card's badge says which you got.

## Setup

| Variable | Where | Needed for |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | Netlify environment variables (server only; never `VITE_`) | AI analysis. Without it the offline match is used. |

Each analysis is one Sonnet call (roughly 6–8k input tokens, up to 6k output). Nothing calls
the API in tests; the client is injected and mocked.
