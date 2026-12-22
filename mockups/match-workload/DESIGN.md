# Match workload readout

- **Revision:** 2, `header` variant, explicitly approved in chat after removing the averaging and units caption.
- **Goal:** Identify sustained work during a hot match without treating FPS, frame pacing, or simulated readings as temperature measurements.
- **Placement:** Compact readout centered between existing match controls. It does not cover the board or add persistent controls. Production diagnostic mode is off by default; opt in for a session using `?workload=1`.
- **Readings:** Board rendering, simulation, and AI worker milliseconds of work per second. Publish at most once per second using a trailing 10-second window; keep separate values for work that can run concurrently. Show only metric names and values while running, with no visible averaging or units caption. No summed percentage or heat warning. Canvas pixel throughput is deferred.
- **States:** No elements or sampling when off; show collecting until a full window is available; pause freezes the last result; restart begins a new window. Background time does not count toward the active match window.
- **Mockup:** Static board and fake measurements. Pause/resume and restart demonstrate readout states only; home and enemy dashboard icons provide placement context. Toolbar state changes reload the preview and reset local interactions.
