# Persistent enemy plans

## State and execution

- Production worker and synchronous AI use `choosePlannedActionWithTrace`; pure `chooseAction`/`chooseActionWithTrace` remain tactical evaluators for rule tests.
- Each faction owns at most one main plan (capture-and-hold or airfield assault) plus one independent limited counterattack. Serializable state stores identity, objective, staging/contributor city IDs, phase, deadline and cancellation reason. It survives pause/reload and clears on restart.
- Main lifecycle: prepare real supplies → execute ordinary attacks → secure captured territory → finish. Timeout, staging loss, lost objective or infeasibility cancels it. Deadline never resets simply because another target scores better.
- Preparation locks a staging city and up to six contributors. Existing legal ground orders, all-but-one dispatch, source/home safety, known-order forecasts, shields, growth and terminal clocks still apply. The planned preparation must forecast a successful capture; it does not grant resources or issue future commands in advance.
- A [proactive Artillery build](ai-production.md#assemble-then-attack) can start the same capture-and-hold plan with the forecast attacker as its staging city and sole contributor. There is no separate siege state or guaranteed attack: normal follow-up evaluation can cancel the plan.
- A spent capture-and-hold assault with no pending plan deliveries can return to preparation, recruiting up to six safe rear contributors for the same objective/staging city. Active counterattack resources remain excluded. The normal preparation forecast must prove the renewed assault; identity and original deadline never reset.
- `updatedAtMs` tracks plan activity: issued plan orders, pending deliveries and secure-phase progress, not idle evaluations. Ground plans and counterattacks time out after fifteen simulation seconds without activity, even under repeated budget truncation. Pending deliveries still obey the original absolute deadline.
- Actual execution issues one normal action per existing decision cadence. No synchronized arrivals, teleports, future player orders, resource bonuses or Relay placement changes.
- A known emergency or active hostile Relay recapture can interrupt without replacing the main objective. Committed contributors are not spent on unrelated optional conversion/redistribution.
- Safe [counter-artillery](ai-production.md#assemble-then-attack) may use an unreserved city while both plans wait, before independent neutral expansion. Ready plan actions still win; construction does not redirect an existing objective/resources or reset its deadline. [Decision/simulation scenarios](../src/game/ai/plans/app/artillery-adaptation.test.ts) cover this priority and the resource safeguards.
- Counterattacks use one unreserved source against a forecast-feasible opponent city with observable outgoing troops. They run only when no main-plan action is ready, retain their own short deadline, and do not steal the main army/objective. There is no inferred player intention or omniscient future command access.
- While the main plan is active, independent neutral expansion can use an already forecast-evaluated tactical candidate only when neither plan has an action ready. Both endpoints must be outside both active plans' contributors, staging cities and objectives. It creates no extra persistent plan and leaves objectives, staging, contributors and deadlines unchanged; hostile attacks still require the limited-counterattack policy.

## Boundaries and extension

- [Plan contracts/registry](../src/game/ai/plans/domain/types.ts) define kinds, common lifecycle, contributor limits, duration and secure time. [Coordinator](../src/game/ai/plans/app/decision.ts) owns identity, reservations, interruptions and choosing the next real command. [Preparation feasibility](../src/game/ai/plans/app/feasibility.ts) shares physical forecasts.
- To add a plan kind, define its policy/constraints and proposal/action selection using the same lifecycle and validation, rather than a second controller or separate timing loop. Current policies are capture-and-hold, airfield assault, and limited counterattack.
- Worker replies propose plans; the session validates city references, shape and time before accepting. Pause/background invalidates in-flight work even if its reply arrives after resume. Old diagnostic results may still display, but cannot apply commands or plans. Restart/disposal discard old requests.
- Saved-round validation rejects malformed plans, unknown cities/factions, invalid timestamps, excessive contributor counts and conflicting active reservations.
- Worker activity-only replies update live plan state but do not force round/history checkpoints. New/changed/cleared plan intent still saves; pause/background/page exit flush the latest activity timestamps. This keeps repeated waits aggregatable without changing actual checkpoint-prefix guarantees.
- Enemy dashboard displays accepted objective, phase and contributors, with map highlighting. Match history records meaningful identity/phase/reason changes, not repeated plan dumps per tick. Ordinary worker decision diagnostics remain sampled.

## Airfield assaults

- An airfield assault occupies the main plan. It names one Airfield site, one cross-barrier landing, and at most one donor city. The same plan survives pause/reload and clears on restart. The known-order rehearsal uses the real conversion cost, aircraft timer, legal ground supply, cargo capacity, shields and growth.
- If needed, a safe donor supplies the Airfield once, after a fresh forecast for the reserved landing. Otherwise the aircraft prepares using the local garrison. Preparation and supplies can overlap. An aircraft does not fly if the live forecast no longer supports the landing; the plan cancels or reaches its 60-second deadline rather than promising a capture. Emergency defense and an urgent Relay recapture can interrupt as before.
- [Airfield scenarios](../src/game/ai/plans/app/airfield-assault.test.ts) exercise construction, supply, paused save/restore, launch, capture, and abandoning an over-reinforced target.

## Verification and limits

- [Spent-assault recovery/idle timeout tests](../src/game/ai/plans/app/recovery.test.ts), [recorded river opening regressions](../src/game/ai/river-playtests.test.ts) (passive-player simulation, not historical replay).
- [Lifecycle/counterattack tests](../src/game/ai/plans/app/decision.test.ts), [saved identity](../src/game/ai/plans/domain/persistence.test.ts), [worker parity](../src/game/ai/worker.test.ts), [async lifecycle](../src/board/start-board.test.ts), [real worker journey](../tests/assault-plans.spec.ts).
- Tactical candidate enumeration and plan forecasts share the worker's overall deadline, with time reserved for plan verification. A truncated candidate set is not evidence that an existing main/counterattack plan is infeasible; missing actions leave it waiting until a complete evaluation, an explicit preparation failure, resource/objective loss or timeout. Budget truncation alone does not establish infeasibility and does not refresh deadlines. Score ties retain original map/action order, not prioritized enumeration order. Forecasts are bounded but a running forecast is not preempted.
- Plans are heuristic, use known orders only and may be invalidated by new opposition. Human difficulty/quality, real iPhone performance and long-session balance remain playtesting questions; tests do not establish an unbeatable opponent.
