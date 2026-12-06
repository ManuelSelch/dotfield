# Player supply routes

- Tap an owned city → route icon → a friendly destination. No sliders, dialogs or long presses. The fixed reserve is 10 troops.
- Routes send up to five troops above the reserve at the faction's normal batch cadence, using ordinary ground travel/combat. No extra production or instantaneous delivery. Friendly chains are allowed; all cycles are rejected.
- The same button shows a route with a small trash badge after creation. Tap to remove. Delete/recreate to change a destination or restart a suspended route. Already travelling troops continue.
- Manual ground orders or flights suspend that source's route only after command acceptance. Lost endpoints or newly blocked ground paths suspend routes; recapture/unblocking does not restart them. New routes cancel old queued orders, not airborne troops.
- The selected outgoing route is blue; other routes are muted. Small solid arrowheads show direction; suspended lines use a different dash. No endpoint numbers, fixed-reserve label or extra panel.
- Route selection/cancellation shares the reserved 66px city strip without changing field geometry. All five city-role icons remain. The current Airfield icon is the Fly action; readiness/away text remains. Keyboard targeting and Escape work alongside touch taps and ordinary dragging.
- Simulation state owns routes and their next-dispatch deadlines. They freeze with pause/background/terminal state, persist with the round, and clear on restart/Home's next fresh match. Saved data validates cities, statuses, finite cadence and cycles.
- [Domain](../src/game/supply-routes/domain/routes.ts), [rendering](../src/game/supply-routes/ui/components/draw-routes.ts), [touch journeys](../tests/supply-routes.spec.ts), [domain tests](../src/game/supply-routes/domain/routes.test.ts), [saved-data tests](../src/game/supply-routes/domain/restore.test.ts).
- History logs route creation/removal/suspension, not an automatic command per batch. A route timeline is not a full transport trace.
