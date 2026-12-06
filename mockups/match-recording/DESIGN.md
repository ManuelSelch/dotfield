# Minimal match export

- Revision: 3. Status: in review; no implementation approval yet.
- Goal: automatic local event logging for mobile matches, one share/export button, no dashboard.
- Contract: [CONTRACT.md](CONTRACT.md). Proposed behavior, not current-system documentation.
- User direction: event-only logging; no manual record/start/stop buttons.
- One 44px share action beside existing navigation below the map. No recording strip or routine status indicator.
- Export sheet: match result/in-progress heading, Note field and editable game-time anchor when populated, Export action. No routine timestamp/status subtitle or mockup explanation paragraph; page-level mockup label and fixture filename remain. Incomplete-log errors remain explicit. Export leaves automatic logging and gameplay running.
- Result seals the log; interrupted coverage remains exportable with a warning.
- Existing green/cream visual language and pause/result/Home/Restart journeys retained; responsive single column.
- Proposed navigation guard before replacing a pending log: Export, Discard or Cancel. Still requires approval.
- Review URLs: `?state=recording|export|victory|defeat|error`.
- Simulated: static board/clock, pause overlay, storage error, results and navigation. Export downloads a labeled fixture, not real telemetry.
- Native sharing, persistence/recovery and real logging are not implemented. No network calls, automatic upload, replay, periodic snapshots or production changes.
- Review: share placement, optional note, results/error state and pending-log guard.
- Agentation: desktop bottom-right toolbar; annotate, copy Markdown batch and paste into chat.
- Outstanding approval: event-only contract and revision 3 UI. Real-device export behavior/performance remain unverified.
