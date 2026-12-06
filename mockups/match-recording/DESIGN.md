# Match history and export

- Revision: 4. Status: approved for implementation by the user: “approved. implement”.
- Goal: collect event-only logs during travel; batch-share later. No manual recording controls, snapshots or analytics.
- Home exposes History. Default list is Unsent; Sent archive is hidden until selected. Rows show date, result, duration and note.
- Export all bundles the visible list into one JSON file. Default exports only unsent matches; archived logs can be re-exported.
- After export request ask whether the file reached the Mac: Mark as sent or Keep unsent. Mark as sent hides those logs from the default list, but retains them locally.
- Never mark sent automatically on download/share invocation. Cancellation/failure retains unsent status. This confirmation is intentional because delivery cannot be verified.
- Delete all affects both Unsent and Sent and requires confirmation; no silent automatic deletion.
- Post-match result shows Note (blank allowed), Home and Play again. Note updates automatically, editable later in match details.
- Home/Restart do not require export/discard prompts: logs survive independently. Interrupted matches should also be retained with partial coverage.
- Match details allow note editing and single-match export. Existing in-game export remains available.
- Current-system production untouched. Contract: [CONTRACT.md](CONTRACT.md).
- Review states: `?state=home|history|victory|defeat|empty|storage|recording|export|error`.
- Mockup uses static sample matches and React memory only; reload resets changes. Export downloads explicitly labeled fixtures, not real logs. Native share/AirDrop, storage, actual recording and persistence are not implemented.
- Home is a minimal navigation stand-in, not a redesign of production setup. Battlefield static; pause/result/navigation simulated.
- Review: post-match note → Home → History → Export all → Mark as sent → Sent. Also empty/storage warning and destructive confirmation.
- Agentation: bottom-right desktop toolbar, annotate elements and paste copied Markdown batch.
- Real-device share/download, persistence/quota handling and mobile performance remain unverified. Revision 4 UI/lifecycle approved. Approved source preserved; mockup preview stopped before implementation.
