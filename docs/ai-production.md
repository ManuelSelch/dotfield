# Production-aware AI logistics

The enemy uses the same 50-troop production cap, all-but-one orders and physical simulation as the player. Friendly arrivals can exceed 50. No troop bonuses are added. [Persistent assault plans](ai-plans.md) now retain objectives/resources across ordinary tactical decisions; player [supply routes](supply-routes.md) are separate from AI logistics.

## Behavior

- Safe rear cities become eligible for economic redistribution when they are at the cap or will reach it within five seconds. Time-to-cap uses the current owner's real production rate, local Factory bonus and fractional growth; a Factory therefore becomes eligible earlier than an otherwise equivalent ordinary city.
- Sources feed the best legally reachable staging city rather than distribute their reserves across many almost-full cities. A staging city may accumulate well above 50 while donor cities resume growing.
- Only usable destinations participate in that preference. An Airfield with insufficient room for the whole all-but-one order (including reserved/incoming supplies), or a destination under known ground/air attack, cannot veto another eligible staging city. A full Airfield must not strand the entire production economy at 50.
- A useful staging city has a legal manual-staging path toward a hostile city. Strategic distances account for mountains and paired river crossings. The distance estimate does not forward armies automatically or assume neutral cities are already captured.
- Existing attack, expansion and emergency-defense candidates remain available. Large collected armies can attack when the normal battle forecast finds a successful order; they are not permanently assigned a passive staging role.
- Aggressive normally prioritizes a forecast-feasible attack/expansion over optional role conversion; older saved Aggressive configs infer this preference from their attack score. All behaviors share the narrow counter-artillery exception below.

## Candidate evaluation

- The normal frontline rule still accepts substantial forward concentration. Production relief additionally allows consolidation between similarly positioned cities; it does not require the previous 60-unit improvement toward the front.
- Production candidates compare the normal known-order battle forecast against the same forecast with the proposed transfer. Both use a horizon of at least 15 seconds, extended when the order or relevant arrivals take longer.
- Compare faction-wide surviving troops, including airborne groups but excluding duplicate counts of unlaunched reservations. This credits resumed growth and subtracts recipient production lost to capping. A transfer itself creates no benefit. Collision/combat losses are also reflected: this is a net army benefit, not a separate exact production counter.
- At least two additional forecast troops are required to relax the frontline rule. A bounded, increasing score bonus favors larger net gains without turning economic urgency into an unbounded override of defense. Travel cost still uses the order/arrival duration, not the minimum economic lookahead.
- Existing incoming friendly armies and faction/Factory growth modifiers are included by the shared real simulation. No future player orders or future AI decisions are invented.

## Safety and stability

- Economic redistribution is disabled when known hostile groups target the source or destination. A threatened destination instead uses the existing defense evaluation.
- Hold a source when a hostile city has a useful available army and a legal direct route whose first batch can arrive within three seconds for Aggressive, or five seconds for Balanced/Defensive, at its normal speed. This guard protects exposed capped strongholds even before an enemy dispatch; it is not a perfect future-threat model. Slow effects can make actual arrival later. The separate aircraft-departure guard remains five seconds for every behavior.
- A friendly transfer cannot receive a positive score by sacrificing a source that the no-order forecast would retain. The destination must also remain owned in the proposed forecast.
- Production transfers follow a stable staging priority: nearer front-distance bands, then lower production rate within a band, then shorter front distance, then city ID for equal positions. Band width uses `AiConfig.frontlineAdvance` (60 by default).
- Priority does not depend on current garrison or friendly incoming troop counts, so merely filling a collection city does not reverse the direction. The best reachable eligible sink receives the donors. A Factory can export into an ordinary city in the same band to preserve the higher-value production site.
- Rearward economic transfers are not allowed across front bands. Ownership/strategic-front changes may legitimately change the preferred staging city. Known contested destinations are not used as economic sinks.
- Existing source-busy rules, minimum dispatch size, terrain legality and manual river staging remain unchanged. Holding a capped army is valid when no safe, useful consolidation exists.

## Tuning and verification

`PRODUCTION_AI` in `src/game/ai/config.ts` contains the lookahead, cap lead time, default source-threat window, minimum gain and bounded bonus scale. Aggressive's optional `roleConversionPenalty` affects action selection only; legacy configs derive the same penalty from their existing attack score. Aggressive overrides the production source-threat window with optional `AiConfig.productionThreatTravelMs: 3000`; Balanced/Defensive and legacy saved configs without that field use the five-second default. Existing saved rounds retain their compiled settings; start a new match to receive the new Aggressive override. All AI factions use this policy independently; their existing defense/attack/frontline scores still differ.

`src/game/ai/production.test.ts` covers pre-cap relief, repeated decisions without ping-pong, consolidation above 100, premature evacuation, Factory timing and priority, a net-negative Factory sink, queue accounting, stronghold preservation, known threats, emergency defense, attacks from collected armies, disabled production, bridge/mountain legality, independent factions and immutability. `tests/ai-production.spec.ts` exercises the real worker and production round-save entry path at mobile and desktop widths.

`src/game/ai/capped-stall.test.ts` reproduces the full-Airfield deadlock, checks all behaviors, partial room, reserved supplies, a non-default faction and Relay-off compatibility, then runs 130 seconds of repeated production/decisions through consolidation above 100 and a successful attack. `tests/ai-capped-stall.spec.ts` repeats the progression through the real asynchronous worker and saved-round entry; virtual stepping waits for worker replies rather than applying stale decisions after large clock jumps.

These checks establish rule behavior, not optimal play or human balance. The policy remains a deterministic heuristic with known-order forecasts; its persistent assault plans are bounded operations, not a long-term campaign optimizer or predictions of enemy feints. See [plan lifecycle and limits](ai-plans.md).

## Decision performance

A decision runs inside the AI worker, so its cost is visible as _Waiting for worker response_ in the enemy dashboard. Large Courtyard + Relay boards (30 cities, city roles, many in-flight armies) previously took 10–18 s per decision because `chooseOrder` ran a full battle forecast for every source/target pair and baselines were recomputed per candidate.

The following work is skipped **without changing which action is chosen**:

- **Necessary-condition pruning.** A candidate that the feasibility rules would reject is dropped before its forecast. Friendly targets are skipped when they are neither front-line nor production relief nor a useful airlift sink, or when a full Airfield cannot take the order. Hostile/neutral targets are skipped when even the best possible case — every committed friendly troop plus every in-range artillery shot — cannot outnumber the current garrison. Since combat trades 1:1 and only artillery can lower a garrison without a matching attacker loss, this lower bound is exact for pruning.
- **Already-safe defense.** If the baseline leaves a threatened friendly target owned and above the defense buffer, skip the proposed reinforcement forecast: the normal evaluator would reject it as `reinforce-no-benefit`. [Pruning regressions](../src/game/ai/forecast-pruning.test.ts) verify avoided work, unchanged input and real rescue behavior.
- **Shared baselines.** Ground, flight and conversion branches share one decision-scoped `BaselineForecasts` cache keyed by horizon; a relay recapture also stops before forecasting donor prefixes when no prefix can outnumber the holder.

`src/game/ai/candidates.ts` holds the shared lower-bound helpers. `src/game/ai/forecast.ts` exposes `resetForecastCalls`/`forecastCallCount` for profiling. `src/game/ai/decision-latency.test.ts` builds a 30-city Courtyard + Relay state and bounds both the forecast count and wall-clock time, so candidate enumeration cannot silently regress to forecasting every pair.

## Decision time budget

- `chooseActionWithTrace` accepts `{ budgetMs, now }`; the worker uses `AI_DECISION_BUDGET_MS` (1500 ms). Pure `chooseAction` calls remain unlimited. [Budget windows](../src/game/ai/budget.ts) share one overall deadline; unused phase time remains available to later work.
- Persistent decisions reserve 35% for plan verification/execution. Within tactical selection, ground enumeration gets at most half the remaining time, assembly one third of what remains, flights half of what then remains, and conversions the rest. Ground gives multi-wave Relay recapture up to 20% of its own remaining window before ordinary pairs. These are computation limits, not extra commands or resources.
- Ground pairs evaluate known threats, active Relay objectives and committed plan routes before ordinary offense and optional redistribution. Cheap distance/garrison estimates order candidates within a tier. Flights consider threatened friendly cities and hostile/neutral objectives before optional friendly supplies. Full evaluation retains original map-order score ties.
- Each enumerator keeps its best fully evaluated action. Expiry is checked before starting another forecast, never inside one; one running forecast can overrun its window or the overall deadline. A `decision-budget` blocker records any exhausted phase, even when the overall deadline still has time. Budget pressure no longer silently hides truncated earlier phases.
- [Budget regressions](../src/game/ai/decision-budget.test.ts) cover urgent late-map defense, assault preparation verification, useful flights/conversions after truncated logistics, deadline overrun and stable unlimited ties. These deterministic checks do not establish device latency or human difficulty.

## Assemble-then-attack

`src/game/ai/assembly.ts` adds a general preparation fallback (new behaviors, not a campaign planner):

- For the highest-value objectives no single city can currently capture — an active hostile Relay first, then economic neutrals and breach targets — choose **one** stable staging city: the closest owned city that can legally reach the objective and can still receive troops (a full Airfield is never a staging city).
- Pull from **rear-ward donors only** (strictly farther from the objective than the staging city) so assembly always flows toward the front and cannot shuffle troops backwards. The same all-but-one, home-reserve and Airfield-room rules apply.
- Only assemble when the whole faction plus every in-range artillery shot could eventually outnumber the garrison; the AI never builds an army that can never capture.
- A feasible direct attack/expansion and any emergency defence are never delayed; assembly only replaces a lower-value economic reinforcement.
- Ordinary Artillery/Watchtower builds are skipped while a feasible attack/expansion or a chosen assembly is available (`offense-available`). A Defender for an exposed city is always considered.
- A proactive Artillery build can replace the preferred neutral expansion when no operation is active. The AI compares the next decision with and without a gun: its automatic fire must soften a hostile city and make a legal ground capture feasible using a separate owned city. The gun uses the normal troop cost, economy, site safety and one-Artillery limit. The regular capture-and-hold plan reserves the attacking city and rechecks the attack against live orders; it can abort if the opportunity disappears. Emergency responses and counter-artillery remain ahead of the build. [Siege scenarios](../src/game/ai/plans/app/artillery-siege.test.ts) exercise construction and capture across all three behaviors.
- A planned Airfield can replace a neutral expansion only for a hostile landing blocked by ground access. With no available offensive order, a useful blocked neutral landing can also qualify. The AI forecasts real conversion, preparation, an optional single donor order, and a successful flight before paying for the Airfield. It keeps the usual producer, safety, and one-Airfield limits. See [airfield plans](ai-plans.md#airfield-assaults).
- When hostile artillery currently targets this faction, an already forecast-feasible capture of that gun takes priority over construction. Otherwise a safe counter-artillery build may precede unrelated offense/expansion. Its real automatic target must be a bombarding gun, and the forecast must show reduced gun troops versus no build while retaining the build site. Existing costs, production safeguards, home protection, pending-order exclusions and the one-Artillery limit still apply.
- Emergency defense and urgent Relay recapture retain priority for both ground orders and evaluated airlifts, ahead of counter-artillery construction or a gun-capture detour. Ready persistent-plan actions also retain priority over construction. Counter-artillery uses no committed plan city, does not create an unrelated assault plan, and shares the existing conversion budget/baseline cache. [Adaptation scenarios](../src/game/ai/plans/app/artillery-adaptation.test.ts) cover these outcomes, all behaviors, another faction and budget exhaustion at the pure decision/simulation boundary; they do not establish device latency or human balance.

`src/game/ai/assembly.test.ts` covers staging, the multi-decision capture, the preserved direct-relay path and the no-donor case. `src/game/ai/decision-budget.test.ts` covers budget equivalence, expiry and truncation trace. `tests/ai-capped-stall.spec.ts` still drives the real worker through resumed production and a real capture.
