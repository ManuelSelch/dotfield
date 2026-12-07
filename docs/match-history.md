# Local match logs

## Use

- Matches log automatically on this device, including offline. No recording controls or uploads.
- After Victory/Defeat/Draw, enter a **Note** or leave it blank. Changes save automatically; edit later in History.
- Home → **History** → **Export all** exports the default **Unsent** list as one JSON file. Use the OS share sheet/AirDrop on supported devices; otherwise save/download and transfer the file.
- Confirm **Mark as sent** after receiving the file. Sent logs disappear from the default list, but remain in **Sent** for re-export. **Keep unsent** or canceled/failed sharing leaves them unsent.
- Only unchanged exported revisions are marked sent. New events or note edits make a match unsent again.
- Open a row for its note and single-match export. **Delete all** requires confirmation and removes both lists.
- The in-game share button uses the existing footer space when no city is selected (tap outside a city or pause to clear selection). This preserves battlefield/management geometry. It exports the current event prefix without stopping gameplay. Its note can have a game-time anchor. Exporting alone never clears or archives logs.

## File contract

- Batch: `format: "dotfield.matches"`, `schemaVersion: 1`, UTC `exportedAt`, `matches`.
- Each match: `format: "dotfield.match"`, schema version, random `matchId`, build version/commit, UTC start/export times, `initial`, `coverage`, `events`, `notes`, `result`.
- `initial` captures the exact opening map, roles/features, logical coordinates, faction rules/home IDs, terrain/river/Relay, AI configuration and generated setup once. No periodic snapshots or final-state dump.
- Events carry monotonic `seq`, simulation `atMs`, `kind`, `origin` (player/ai/simulation/recorder), faction ID and typed-by-kind `data`. Pause/background time adds no gameplay time.
- Commands record arguments, command/decision IDs, acceptance, generic rules-rejection or inactive reason, created/replaced transfer IDs and aircraft trip ID. Mission is classified from target ownership at issue time.
- Outcomes record every committed capture (including recapture in one update), conversions/cost and match result. Per-batch departures and arrivals are deliberately omitted: five-unit transport traffic would dominate storage. Transfer/trip IDs link captures to commands; aggregate combat is not assigned a fabricated single cause.
- Every AI command is retained with its decision ID and acceptance/rejection. Action-bearing decision diagnostics are sampled at most once per 30 simulation seconds per faction (including the first); sampled entries retain evaluation/return times, latency, action and blocker counts. Every error, dropped result and rejected/inactive apply outcome remains recorded individually. Routine request and successful/no-command apply events are omitted. Decision IDs on commands need not have a sampled diagnostic entry. Alternatives are explicitly omitted; forecasts never enter live logs.
- No-action decisions are aggregated per faction into `ai-decision` intervals spanning less than 10 simulation seconds. Singleton diagnostics stay unchanged. Merged entries add `data.wait`: count, start/end time, observed duration and worker-latency count/total/min/max (null when unavailable). Original timing/decision ID describes the first observation; rationale viable/blocked counts and blocker counts by reason/scope are totals across observations, not unique candidates or idle time. Changing counts/reasons accumulate; other diagnostic-field changes start a new interval. Actions (even sampled-out ones), commands and abnormal outcomes close that faction's interval; retained simulation events close all intervals.
- Action sampling resumes from saved events and resets for each new match. Wait intervals are sealed at game-save checkpoints and start fresh after reload/new matches, so an exported or saved prefix cannot change without a new revision; same-time waits after a checkpoint also advance its event count. Aggregate updates advance coverage/revision, clear sent status and leave earlier exports immutable. It affects history only: live enemy-dashboard diagnostics and AI behavior are unchanged. Coverage completeness means the configured tactical timeline, not exhaustive AI lifecycle telemetry.
- `coverage` exposes start/end time, recording/finished/interrupted status, full-match completeness and known gaps. Result distinguishes a sole winner from player elimination while several enemies remain. A partial restored log never claims earlier history.
- Supply-route set/remove/suspend events and meaningful AI-plan identity/phase/reason changes are recorded. Automatic supply batches do not produce command spam. Partial restored starts include current route/plan metadata in `initial`.
- Notes contain text and nullable simulation-time anchor. Sent/revision metadata is local bookkeeping, omitted from exports.
- Event-only logs support tactical timelines, not individual departures/arrivals, exact production/army curves, exhaustive losses, capped/idle durations, deterministic replay or counterfactual analysis.

## Ownership and durability

- [History store](../src/match-history/app/history-store.ts) owns the active log and archive; [session observer](../src/game/events.ts) is the injected live-game boundary. Simulation functions emit only when a live caller supplies a sink.
- [Local storage adapter](../src/match-history/infra/local-history.ts) stores history separately from round/preferences/editor data. Event writes are batched at most once per second; notes, results and existing game-save lifecycle checkpoints flush immediately. No game-state sampling timer.
- Routine no-action worker replies (including activity timestamp refreshes) do not force round/history checkpoints. Changed plan intent and existing lifecycle/action saves still do; pause/background/page exit save the latest live state. [Worker/recorder integration regression](../src/board/start-board.test.ts) protects aggregation at the actual snapshot boundary.
- Saved rounds carry a log ID/event-count/game-time checkpoint. Reload resumes only a matching checkpoint and game version; mismatches preserve the old prefix and start explicitly partial coverage.
- Home/restart retains interrupted logs rather than prompting to export. The archive is independent of the current round.
- History compresses each match losslessly with LZ-String UTF-16, caching unchanged archived matches between writes. Existing uncompressed history is read intact and compressed on its next save; JSON exports stay uncompressed and unchanged. Ten busy 20-minute, three-enemy matches are covered by a persistence regression, without exporting or deleting logs.
- The archive allows 15 million uncompressed JSON characters and up to 2 million stored characters (roughly 4 MB UTF-16), with an 80% warning on either budget. Actual browser quota can be lower because other app data shares local storage. Budget/quota failures interrupt capture explicitly and retain the available prefix for export; gameplay continues. Cached event-size accounting includes aggregate replacement deltas, sequence/comma overhead and mutable metadata. No silent truncation/eviction; marking logs as sent does not free storage. Export and explicitly delete logs when space is eventually needed.
- Storage failure can leave memory-only data. Browser/OS data clearing, abrupt termination and the latest unflushed second can lose logs. Local storage is not a permanent archive; export regularly.
- Corrupt history is not overwritten automatically. Explicit confirmed deletion resets it. Multi-tab concurrent play/history editing is not synchronized; use one game tab.
- Native sharing requires explicit user activation and browser support; a fulfilled share request cannot verify delivery to the Mac. Real iPhone Safari/AirDrop behavior and travel-device performance still require manual checks.

## Verification

- [Session events](../src/game/session-events.test.ts), [history store](../src/match-history/app/history-store.test.ts), [wait aggregation](../src/match-history/app/wait-aggregation.test.ts), [sharing](../src/match-history/infra/share-logs.test.ts) and [browser journeys](../tests/match-history.spec.ts).
- Browser result-note scenarios use authored completed-game saves; session tests separately cover real command → arrival → capture → result logging.
