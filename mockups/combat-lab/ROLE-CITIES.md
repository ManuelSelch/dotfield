# Single-role cities
- Prototype revision 03; not production rules.

## Re-equipping and production
- Start: Bridge city 48 Guards, West supply 36 Ranged, East supply 30 Raiders.
- Choosing another role starts a 6s whole-garrison equipment change. Current role remains active until the endpoint; no mixed garrison, evacuation or loss of troops.
- Production continues at 1/s in the current role, stopping at 50. Reinforcement can exceed 50 without being reduced. Completion changes the whole garrison together and selects the subsequent production role.
- Running jobs cannot be replaced by another role choice. Explicit cancellation retains the current role and troop count.
- Sources cannot dispatch during a job. This is a proposed commitment, not an accepted production restriction.

## Friendly arrivals: two alternatives
- Send 12 from any other owned city, leaving at least one behind. Travel is a fixed 4s; departure role remains fixed on the traveling group.
- City decides: arriving strength immediately joins the destination's role at arrival. Example: 12 Raiders reinforce 48 Guards as Guards. No local conversion job.
- Arrivals decide: arriving strength first joins the current single-role garrison, then triggers a 6s job to re-equip the entire city as the incoming role if different.
- Under either rule, an already running job wins: arrivals join current strength without restarting or overriding its countdown.
- Existing jobs complete before same-endpoint arrivals are resolved. Arrival-rule changes reset the toy example.
- Every arrival adopts local equipment without troop losses. This deliberately relaxes permanent unit identity to avoid blocking and evacuation. In Arrivals decide, incoming troops temporarily use current city equipment until the whole city switches.
- These alternatives may make conversion too easy, remove too much logistical commitment or create surprising automatic role changes. Neither is approved.

## Visual and scope boundaries
- Select an owned city on the map. Shield/bow/bolt icons and text show the role independently of faction color.
- Traveling group samples use square/triangle/diamond silhouettes; sample marks are not a one-mark-per-troop count.
- Reinforcement preview shows the current arrival result; changing the destination role while a group travels can change its eventual adoption.
- North has 36 Ranged. The favorable/equal/unfavorable label is a matchup explanation, not a forecast or simulated attack.
- No enemy AI, combat while re-equipping, neutral occupation, capture inheritance, production conversion costs, aircraft interaction or Siege gate behavior. These need separate decisions before implementation.
