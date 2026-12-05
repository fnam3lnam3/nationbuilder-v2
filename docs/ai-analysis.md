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

## Treaty citations are verified before display

Any treaty named in the analysis (in Claude's `treatiesCited` list or anywhere in the prose) goes
through `src/analysis/treatyCheck.ts` before the user sees it:

1. **Registry check** against 50+ real instruments in `src/data/treaties.ts` (name, aliases, signing
   and in-force years, article counts, and whether it is really a treaty or a declaration or a
   non-binding accord). Wrong years are corrected in the text; impossible article numbers are removed.
2. **Red-team review** (`netlify/lib/treatyRedTeam.ts`): anything not in the registry goes to a
   second, sceptical Sonnet call that must positively confirm it. It fails closed: errors, refusals or
   "unsure" count as unconfirmed.
3. **Outcome**: unconfirmed structured citations are dropped. In prose, citations the reviewer calls
   fabricated or misattributed are removed with their sentence; ones nobody could confirm are marked
   "(citation unverified)". The card lists verified treaties with a badge and says what was removed.

The browser runs the registry check again on anything that arrives without a review.
