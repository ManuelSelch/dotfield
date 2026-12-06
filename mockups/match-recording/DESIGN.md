# Minimal match recording

- Revision: 1. Status: in review; no approval yet.
- Goal: collect ordinary mobile matches for offline agent analysis, without a dashboard.
- Proposed recording/export contract: [CONTRACT.md](CONTRACT.md). Not current-system documentation.
- Existing green/cream battlefield, player/enemy colors and navigation retained. Mockup board approximates the current canvas; it is not playable.
- Compact recording status + 44px stop/share actions below the map. Stop requires confirmation and leaves gameplay running.
- Export sheet: match/coverage status, optional note and editable game-time anchor. Export while running does not stop recording.
- Result seals recording; stopped/interrupted state remains exportable. Home/Restart guard against silent loss.
- Responsive single column for mobile/desktop. Existing pause, result, Home and Restart journeys must remain in production.
- Proposed new journeys: automatic local recording, export snapshot, stop, note, recoverable storage failure, pending-log navigation guard. Navigation guard is a behavior change requiring approval.
- Review URLs: `?state=recording|export|stopped|victory|defeat|error`.
- Simulated: static game clock/board, storage error and results. Pause changes overlay only. Discard/navigation is simulated.
- Export downloads an explicitly labeled UI fixture, not real telemetry or a complete schema example. Native sharing/AirDrop, persistence, real recording and recovery are not implemented.
- No network calls, automatic upload, replay, analytics or production changes.
- Review: narrow/wide layout, stop confirmation, export note, terminal/partial states and navigation guard.
- Agentation: desktop bottom-right toolbar; annotate elements, copy Markdown batch and paste into chat.
- Outstanding approval: contract/lifecycle defaults, controls revision 1. Actual iPhone share/download behavior and performance need production/device checks.
