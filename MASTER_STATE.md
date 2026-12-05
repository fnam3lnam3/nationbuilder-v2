# Nationbuilder: master state

The single record of where the Nationbuilder app and the nationbuilder.pro site stand. Update it whenever the live site, hosting or major features change.

## Identity
- **Site:** https://nationbuilder.pro (domain in JN's GoDaddy account). Not to be confused with nationbuild.org, which is the separate Enki agent site.
- **Repo:** github.com/fnam3lnam3/nationbuilder-v2
- **Stack:** Vite + React + TypeScript + Tailwind, hosted on Netlify. The backend was Supabase (auth, database, Stripe functions).

## Live status (5 December 2026)
- The live site serves the original Bolt-built app (bundle `index-DaqUqFmO.js`).
- Its Supabase project no longer resolves, so login, saving and leaderboards are dead on the live site.
- Rebuild work is in six stacked pull requests (#1–#6): fixes and leaderboards, a probability model, Claude historical analysis, treaty checks, the constitution generator, and the mobile and desktop UX redo. They are not merged or deployed yet.

## Site history (snapshots for showing the progression)
| Date | What | Where |
|---|---|---|
| 2026-12-05 | Original live site, every page, desktop + mobile, with page text | [docs/site-history/2026-12-05-live](docs/site-history/2026-12-05-live/README.md) |

Add a new dated folder under `docs/site-history/` after each release, in the same format (screenshots plus `pages.json`), and a row here.

## Pending decisions (JN)
- Claude API key in Netlify (turns on the AI analysis; costs per use).
- A new Supabase project for accounts, cloud saves and Stripe (costs money).
- Deploying the rebuilt app to nationbuilder.pro.
- Whether this history is used in a story on juliananeelbauer.com (not started).
