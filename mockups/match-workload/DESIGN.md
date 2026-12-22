# Match workload readout

- **Revision:** 3, `header` variant, explicitly approved in chat. Changes from revision 2: Home opt-in and no collecting caption.
- **Goal:** Identify sustained work during a hot match without treating FPS, frame pacing, or simulated readings as temperature measurements.
- **Placement:** Compact readout centered between existing match controls. It does not cover the board or add persistent controls. A **Workload** toggle button next to History on Home controls diagnostics. Off by default, stored on this device, and applies to subsequent matches without editing the URL.
- **Readings:** Board rendering, simulation, and AI worker milliseconds of work per second. Publish at most once per second using a trailing 10-second window; keep separate values for work that can run concurrently. Show only metric names and values while running, with no visible averaging or units caption. No summed percentage or heat warning. Canvas pixel throughput is deferred.
- **States:** No elements or sampling when off; show dashes without a caption until a full window is available; pause freezes the last result; restart begins a new window. Background time does not count toward the active match window.
- **Mockup:** Static board and fake measurements. Workload, Play, Home, pause/resume, and restart demonstrate the diagnostic flow. Other game controls are placement context; the toggle is retained when going back Home, not on reload in the prototype. Toolbar state changes reload the preview and reset local interactions.
