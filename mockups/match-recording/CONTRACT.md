# Event log/export contract (proposed v1)

- Status: revision 4 proposal, not implemented. UI: [design](DESIGN.md).
- Automatic local event logging for ordinary matches; one share/export control. No start/stop controls, periodic state samples, final-state snapshot, replay or dashboard.

## Export file

- One UTF-8 JSON object: `format: "dotfield.match"`, `schemaVersion: 1`.
- `matchId`: random local ID; `gameVersion`: build version/commit; `exportedAt`: UTC ISO time.
- `initial`: captured once. Exact generated map with stable city/faction IDs, coordinates, units, roles/features, home IDs, terrain, rivers/bridges, Relay, resolved rules/settings and AI configuration/controller identity. Not just a seed.
- `coverage`: start/end game time, last event sequence, status (`recording | finished | interrupted`), completeness and known gaps/reasons. Ongoing exports are not complete matches.
- `events`: ordered event stream. `notes`: optional text with game-time anchor.
- `result`: known status, reason, winner ID or null, and result time or null.
- Filename: `dotfield-<UTC-start>-<matchId>.json`. No personal/device identifiers or remote endpoints.

## Events

- Every event: `seq` (strictly increasing), `atMs` (active simulation milliseconds), `kind`, `origin` (`player | ai | simulation | recorder`), `factionId` (null when not applicable), `data`.
- Commands: ground orders/replacements, aircraft launches, city conversions. Include unique command ID, source/target or role arguments, accepted/rejected/no-op result and actual reason when available.
- Accepted commands expose created/replaced/canceled order and transfer/trip IDs. Simulation outcomes reference those IDs when known; do not fabricate one cause for aggregate combat.
- Outcomes: departures, arrivals with actual units and reinforce/defend/capture/block result, captures with old/new owner, conversions/cost, and match result with winner/reason.
- AI: chosen action or deliberate wait, decision ID, evaluated snapshot time (timestamp only, not a stored snapshot), return/apply times and existing rationale when available. Log stale/dropped/rejected results and failures separately from applied commands.
- Do not add a new AI evaluator, candidate search or verbose per-candidate trace for logging.
- Lifecycle: match start, pause/resume, background/foreground, interruption/recovery and end.
- Record at real command and committed simulation boundaries, never scrape console/render feedback or record forecasts. Preserve multiple transitions inside one frame.
- No per-frame/per-dot logs, growth events, comprehensive combat accounting or derived metric counters in v1.
- Pause/background time adds nothing to game time. Wall-clock worker latency, if available, is separate.

## Lifecycle and sharing

- Logging begins automatically with each fresh match; result seals the log. No manual start, stop or resume.
- Export freezes the current event prefix and matching result/coverage metadata without stopping gameplay or clearing the log.
- Optional note has an editable game-time anchor defaulting to sheet-open time.
- Share the JSON file through native file sharing when supported; otherwise download. AirDrop/Files are OS choices. Never upload automatically or claim successful delivery to the Mac.
- Canceled/failed export leaves the log and note intact. An export request is not proof of delivery.
- Retain multiple matches locally across Home/Restart/new matches, including interrupted partial logs. Home exposes History, defaulting to unsent matches with a separate Sent archive.
- Result screen offers a blank-allowed Note, saved automatically and editable in History. Result notes describe the match; timestamped in-match notes remain separate.
- Batch envelope: `format: "dotfield.matches"`, `schemaVersion: 1`, `exportedAt`, `matches` containing complete single-match export objects. Default Export all includes only unsent matches; details allow single-match export.
- After export request offer Mark as sent or Keep unsent. Only explicit confirmation archives the exact exported match IDs. Cancellation/failure never changes sent state; confirmation records user intent, not verified remote receipt.
- Persist sent state locally outside gameplay events. Archived matches can be re-exported. Delete all removes both sent and unsent only after confirmation; no silent automatic deletion.
- Local persistence must checkpoint log coverage with saved game progress. Do not silently join mismatched histories after reload. Restored matches without earlier events are explicitly partial.
- Storage/quota failure must not break gameplay: retain the recoverable prefix and show an incomplete-log warning with Export. No silent truncation.
- Use bounded event buffering/local writes; no periodic capture of game state. Reuse existing game save lifecycle rather than introducing telemetry snapshots. Exact storage integration is an implementation detail to verify.

## Analysis limits

- Useful for tactical timelines, commands versus outcomes, AI intent and timestamped observations.
- Not sufficient for exact army/production curves, capped/idle durations, exhaustive troop accounting or counterfactual opportunities.
- Commands alone do not guarantee deterministic reconstruction. Replay and richer instrumentation are deferred, not implied by this contract.

## Acceptance examples for implementation

- Identical player/AI orders retain distinct origins and command/decision IDs.
- Failed commands, AI waits and dropped worker results are distinguishable from accepted orders.
- Arrivals, captures and conversions record actual outcomes at their simulation times.
- Pause/background adds no gameplay time. Multiple transitions inside a frame remain distinct.
- Export during play gives consistent valid JSON; event logging continues and sharing cancellation loses nothing.
- Win/loss/Relay result seals the log with the actual winner/reason.
- Reload, quota failure and navigation preserve recoverable events or explicitly report gaps.
- Result notes survive navigation/reload; batch export includes notes and only the selected unsent set. Explicit Mark as sent hides that set; Sent allows re-export. Canceling keeps it unsent.
- Delete all requires confirmation and affects both lists; navigation never silently replaces logs.
- No periodic state samples or manual recording controls exist.
- Real-device Safari sharing/download and Mac JSON parsing remain required checks. Begin with ordinary wins/losses and short notes.
