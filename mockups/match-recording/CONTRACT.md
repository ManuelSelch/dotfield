# Match recording/export contract (proposed v1)

- Status: proposal for approval, not implemented. UI: [design](DESIGN.md).
- Scope: ordinary real matches only; never forecasts, map previews or mockup battles. No replay or analytics dashboard.

## File envelope

- One UTF-8 JSON object, `format: "dotfield.match"`, `schemaVersion: 1`.
- `matchId`: random local ID; `gameVersion`: build version + commit identifier; `exportedAt`: UTC ISO time.
- `initial`: exact generated map in logical coordinates, stable city/faction IDs, opening units/roles/features, home IDs, terrain, rivers/bridges, Relay, resolved rules, setup settings and AI configuration/controller identity. Store the generated map, not just its seed.
- `coverage`: start/end game time, status (`recording | stopped | finished | interrupted`), completeness, gaps and stop reason. Incomplete recordings are never labeled full matches.
- `events`: ordered event stream; `samples`: ordered snapshots; `notes`: user observations with game time and text.
- `result`: known status, reason, winner ID or null, and result time or null. Stopped recordings cannot claim later match outcomes.
- `finalState`: full simulation snapshot at the export boundary; paired event/sample watermark prevents mixed-time exports.
- Filename: `dotfield-<UTC-start>-<matchId>.json`. No personal/device identifiers or remote endpoints.

## Time, identity and causality

- All gameplay timestamps are numeric `atMs` from active simulation time; pause/background time adds nothing. Preserve fractional event times.
- Every event: `seq` (strictly increasing), `atMs`, `kind`, `origin` (`player | ai | simulation | recorder`), `factionId` (null when not applicable), `data`.
- Command events carry a unique `commandId`, command arguments, accepted/rejected status and a stable rejection reason. Record invocation even if invalid; distinguish rejection from accepted no-op.
- Accepted commands expose created/replaced/canceled order and transfer/trip IDs. Outcomes reference those IDs and causal command IDs when known; do not invent one cause for aggregate combat.
- AI decision IDs link request, evaluated snapshot time, returned decision, and actual application/rejection time. Capture controller version, chosen action or wait, available rationale/scores, considered candidates and actual blockers. Explicitly label unavailable/truncated diagnostics.
- Record stale/dropped worker results and failures; an AI proposal is not an applied command. Wall-clock worker latency may be stored separately, never used as game time.
- Observe committed real state transitions, not drawing feedback or expired one-second arrival arrays. Instrument simulation boundaries so multiple captures within one frame are not collapsed.

## Event families

- Commands: ground orders/replacements, aircraft launches, city conversions; player and AI origins remain explicit.
- AI: decision requested/completed/applied/dropped/failed, including deliberate waits and available opportunity diagnostics.
- Simulation: queued launch/departure, arrival (reinforce/defend/capture/block with actual units), ownership change (old/new owner), conversion completion/cost, combat losses, weapon hits, shield blocks, aircraft phases, Relay transitions, elimination and match result.
- Order lifecycle: queued, launched, canceled, replaced, completed; classify intended mission at issue time (`attack | expand | reinforce`) and record target owner then and on arrival.
- Recorder: start, pause/resume, background/foreground, stop, interruption, recovery or storage failure. Game events have priority over presentation-level feedback.
- Generated/consumed/lost units and affected positions/IDs make troop accounting checkable. No per-animation-frame or per-rendered-dot logging.

## Samples and metric semantics

- Sample at game time 0, every 2000 ms, and stop/result/export boundaries; no duplicate periodic sample after backgrounding. Record actual sample time, never label a later state as an earlier sample.
- Per city: ID, owner, role/features, units, capacity (null if uncapped), growth remainder, nominal and effective production rate, cap-blocked production, outgoing orders and queued units.
- Per faction: cities, garrison/queued/traveling/airborne troop totals without double-counting, nominal/effective production, units by city role and mission.
- Per transfer/trip: stable IDs, owner, source/target, queued versus traveling phase, units/cargo, logical position, progress, command/mission linkage. Include aircraft phases and Relay state.
- Accumulate exact active-time city durations between samples: owned, capped, no outgoing order; troop-time in garrison, queued, traveling, aircraft and reinforcing missions.
- “Idle” means garrison troops with no outgoing order, not proof of wasted troops. Capped means production suppressed by an actual rule, not an arbitrary threshold. Reinforcement mission is classified at command time, not inferred from eventual arrival.
- Samples support trend/position analysis; events and interval counters support timing. Export cannot prove counterfactual opportunity or causation; AI reasoning is only what its evaluator actually provided.
- Current production game has no prototype attacker/defender troop classes: city roles are production/defender/airfield/watchtower/artillery. Record actual runtime rules, not mockup mechanics.

## Lifecycle, local storage and export

- Proposed default: start automatically with each fresh match. Existing restored games without a recording start partial coverage, never fabricated history.
- Stop is irreversible for this match in v1, with confirmation; gameplay continues. Result seals recording automatically.
- Export freezes a consistent copy without stopping gameplay/recording. Optional note has an editable game-time anchor, defaulting to when the sheet opened.
- Local IndexedDB journal, bounded write batches and checkpoints; no automatic uploads. Foreground match uses an in-memory tail. Persist on lifecycle transitions best-effort; do not promise crash-proof history.
- Restore recording and game together only at a shared checkpoint. Mismatches become explicit interrupted coverage/gaps; never stitch incompatible histories. Keep prior local record exportable.
- Retain one current/pending match in v1. Before Restart/Home/new match would replace it, offer Export, Discard or Cancel. Export cancellation/failure leaves the data intact; export invocation is not proof the file reached the Mac.
- Use native file sharing only on explicit Export when supported, otherwise download JSON. AirDrop/Files are OS choices; no automatic destination or transfer confirmation.
- Storage/quota/serialization failure must not break gameplay. Mark recording interrupted, show an actionable export warning and retain the recoverable prefix. No silent truncation or pretending recording continues.
- Initial mobile budget proposal: 20 MiB journal limit; stop recording with explicit reason at limit rather than dropping events. Measure ordinary matches before increasing limits.

## Acceptance examples for implementation

- Player and AI issue the same order: distinct origin, command/decision IDs and committed outcomes.
- Pause/background then resume: no growth in game timestamps or periodic samples during suspension.
- Multiple arrivals/captures in one frame: all actual transitions retain their simulation times.
- AI result arrives after state changed: evaluated/request/apply times and rejection/drop reason visible.
- Export while running: valid consistent JSON, recording continues; cancel sharing loses no data.
- Stop midway: game continues, export reports partial coverage and no invented final winner.
- Win/loss/Relay result: sealed terminal event, final sample/state and actual winner/reason.
- Reload, quota error and replacement navigation: recoverable data or explicit gap; no silent overwrite.
- Mobile Safari share/download and Mac JSON parsing need real-device checks. Start with several wins/losses and short timestamped notes.
