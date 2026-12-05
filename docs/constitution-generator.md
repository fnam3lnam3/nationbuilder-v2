# Constitution generator

`src/constitution/generate.ts` builds the constitution from the nation design. `validate.ts`
checks it; the tests run the validator over every political structure × economic model ×
(no legal options / all legal options) × (Earth / Mars / seabed) × (small / large population).

## What it guarantees

- **Institutions fit the structure.** A monarchy gets a monarch and a royal council, a theocracy a
  supreme religious leader, a direct democracy a rotating council chair. The head of state named in
  the text is the one in the signature block. Only democracies claim popular sovereignty or free elections.
- **Only what you chose is asserted.** Each clause records which inputs produced it. Every legal
  option you pick appears in a clause; nothing you did not pick (death penalty, jury trial, habeas
  corpus) is written in.
- **Contradictions are resolved and disclosed.** For example habeas corpus plus detention without
  charge: habeas corpus wins, emergency detention is capped at 72 hours with court review, and a
  drafting note says so. Executive-final-authority plus judicial review, referendums in a
  non-democracy, caste in a democracy and theocracy with high religious diversity are handled the same way.
- **Uncertain picks are resolved** with the recommender and disclosed.
- **Numbers scale with the nation.** Assembly size follows the cube-root law (about population^⅓,
  odd, 5–601 seats); bicameral only above 5 million people; petition thresholds are 2% of the population.
- **One source of truth** for the amendment rule (the old version stated two different ones).
- **Treaty references** (Mars and seabed settlements) go through the treaty registry; only verified
  citations are included and listed.
- **Downloads** as Markdown or plain text, including drafting notes and the treaty list.
