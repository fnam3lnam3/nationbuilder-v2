# Probability-of-success model

Code: `src/model/stability.ts` (model), `src/model/linalg.ts` (helpers).
Tests: `src/__tests__/stability.test.ts`.

The results page used to show six scores built from hand-written formulas
such as `Math.min(90, resources*8 + tech*5 + education*3)`. They had no
probabilistic meaning, saturated at arbitrary caps, and could not answer
"what are my odds?". They are replaced by a small, fully transparent model.

## What is being predicted

**Failure** = the founding order ends: revolution, coup, conquest,
secession, state collapse, or (off-world) loss of the settlement.
**Success over T years** = no failure in the first T years.

The output is a survival curve S(t) = P(no failure by year t), shown at 10,
25, 50 and 100 years, with an 80% range at 25 years, the median lifespan, and
the inputs that move the odds most.

This is an explanatory model, not a forecast. Its weights are set by
judgement, anchored to broad findings in the comparative-politics literature
(more education, income, inclusive institutions and state capacity go with
more durable orders; ethnic/linguistic fragmentation and resource stress with
less; young regimes are more fragile than old ones). It has not been fitted
to a dataset. Every weight is in this file and in the code, and every
property below is unit-tested.

## 1. Features (linear-algebra input)

Each selection becomes a feature in [0, 1], giving x ∈ ℝ¹⁶:

| # | feature | built from |
|---|---|---|
| 0 | populationScale | log₁₀(population) / 10 |
| 1 | resources | (resources − 1) / 9 |
| 2 | education | (education − 1) / 9 |
| 3 | technology | (technology − 1) / 9 |
| 4 | linguisticFragmentation | 1 − 1/languages |
| 5 | religiousDiversity | religions / 10 |
| 6 | environmentalStress | min(1, challenges / 8) |
| 7 | rightsProtections | share of: habeas corpus, jury trial, jury sentencing, appeal police, appeal courts |
| 8 | repression | 0.5·detention without charge + 0.3·executive final authority + 0.2·capital punishment |
| 9 | accountability | share of: graft punished, recall referendum, legislative referendum, direct lobbying |
| 10 | politicalInclusion | lookup by political structure (direct democracy 1.0 … martial law 0.0) |
| 11 | economicOpenness | lookup by economic model (free market 1.0 … feudal 0.1) |
| 12 | stateCapacity | ½·(security systems / 7) + ½·(resource systems / 7) |
| 13 | publicGoods | 0.4·universal schooling + 0.4·universal healthcare + 0.2·preventive care |
| 14 | socialMobility | merit / knowledge / ethics-based clout vs caste / wealth / seniority |
| 15 | offworld | 1 planetary colony or space station, 0.6 underwater, 0 otherwise |

"Uncertain, you pick" choices are first resolved to a concrete
recommendation (`src/utils/resolveChoices.ts`).

## 2. Capacity scores: z = W x + b, m = σ(z)

W is a 6 × 16 matrix; σ is the logistic function. The six results-page
metrics are m × 100.

| feature | resourceEfficiency | rightsProtection | adaptability | socialCohesion | economicGrowth | sustainability |
|---|---:|---:|---:|---:|---:|---:|
| populationScale | 0.2 | · | -0.3 | -0.5 | · | -0.3 |
| resources | 1.5 | · | · | · | 0.6 | 0.6 |
| education | 0.8 | 0.6 | 1.4 | · | 1.2 | · |
| technology | 1.5 | · | 1.6 | · | 1.3 | 0.8 |
| linguisticFragmentation | · | · | · | -1.4 | · | · |
| religiousDiversity | · | · | · | -1.0 | · | · |
| environmentalStress | -1.2 | · | · | -0.6 | -0.6 | -1.6 |
| rightsProtections | · | 2.2 | · | · | 0.4 | · |
| repression | · | -2.5 | -0.6 | -0.7 | -0.5 | · |
| accountability | · | 1.2 | 0.6 | · | · | 0.4 |
| politicalInclusion | · | 1.5 | 0.6 | 0.5 | · | · |
| economicOpenness | 0.6 | · | 0.8 | · | 1.3 | · |
| stateCapacity | 1.0 | · | · | · | 0.5 | 0.8 |
| publicGoods | · | 0.4 | · | 0.9 | · | · |
| socialMobility | · | · | 0.8 | 0.6 | · | · |
| offworld | -0.8 | · | · | · | · | -1.0 |
| **bias b** | -1.6 | -2.0 | -1.9 | 0.9 | -1.7 | -0.6 |

## 3. Hazard (calculus)

Log hazard ratio, centred so that all-50 metrics give η = 0:

    η = βᵀ (m − ½·1) + γ · x_offworld
    β = (−0.9, −0.5, −0.7, −1.0, −0.6, −0.6)   (order as the metrics above)
    γ = 0.9

Weibull proportional hazards with shape κ = 0.7 (< 1, so risk falls as the
order ages) and scale τ:

    h(t) = (κ/τ) (t/τ)^(κ−1) e^η            instantaneous hazard
    Λ(t) = ∫₀ᵗ h(s) ds = (t/τ)^κ e^η         cumulative hazard
    S(t) = exp(−Λ(t))                         survival
    P_fail(T) = 1 − S(T)

τ is calibrated so η = 0 gives S(25) = 0.65:
τ = 25 / (−ln 0.65)^(1/κ) ≈ 83.2 years.

Closed forms used on the page:

    E[T]   = ∫₀^∞ S(t) dt = τ e^(−η/κ) Γ(1 + 1/κ)
    median = τ e^(−η/κ) (ln 2)^(1/κ)

## 4. Sensitivities (chain rule)

    ∂η/∂x       = Wᵀ (β ⊙ σ′(z)) + γ e_offworld,   σ′(z) = σ(z)(1 − σ(z))
    ∂P_fail/∂x  = S(T) Λ(T) ∂η/∂x

"Biggest levers" ranks inputs by |∂P_fail(25)/∂xⱼ| × headroom, where
headroom is how far xⱼ can still move in the helpful direction. It is the
first-order change, in percentage points, if that one input went to its best
value.

## 5. Uncertainty (delta method)

θ = (β, γ) is treated as uncertain: sd(βᵢ) = 0.3·|βᵢ|, sd(γ) = 0.3.
η is linear in θ, so

    Var(η) = Σᵢ (mᵢ − ½)² sd(βᵢ)² + x_offworld² sd(γ)²

and the 80% range on S(25) is S(25) evaluated at η ± 1.2816·sd(η)
(S is decreasing in η, so the bounds swap).

## 6. What the tests check

- W is 6×16, every feature lies in [0, 1], calibration S(25 | η=0) = 0.65.
- Closed-form E[T] equals numerical ∫S(t)dt (Simpson, log-substituted).
- h(t) equals dΛ/dt numerically; Λ(T) equals ∫h numerically.
- Median solves S(t) = ½; hazard decreases with age.
- Analytic ∂η/∂x and ∂P_fail/∂x match central finite differences.
- Probabilities lie in (0, 1); survival is decreasing in t; the interval
  contains the point estimate.
- Monotonicity: more education / technology / resources / rights raise
  survival; repression, environmental stress, linguistic fragmentation and an
  off-world habitat lower it.
- Face validity: the Denmark archetype > a neutral baseline > the Siberian
  exile-colony archetype; modern USA > the dystopian archetype.

## 7. Known limits

- Weights are expert-set, not estimated. A next step is fitting β and W to a
  regime-durability dataset (e.g. by maximum likelihood on the Weibull model)
  and reporting out-of-sample calibration.
- Pre-modern dynasties (Qing, Ottoman) lasted far longer than the model
  implies: it reflects modern-era relationships between rights, inclusion and
  durability, and has no term for dynastic legitimacy or isolation.
- Off-world numbers have no historical base rate at all; the off-world term
  is a stated assumption.
