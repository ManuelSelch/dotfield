# Revision 2 toy rules
- All experiments are independent local models. No AI, random outcomes, economy, real movement geometry or match-wide validation.

## Troop roles
- Player 60, enemy 90. Guard beats Raider, Raider beats Ranged, Ranged beats Guard.
- Baseline volley: both lose up to 6 troops, preserving 1:1 attrition.
- Role volley: base 6 losses inflicted, multiplied by weighted composition matchups: favorable 2, same 1, unfavorable 0.5. Round damage down, minimum 1 while both sides exist; casualties distributed proportionally with integer remainder allocation.
- Mixed means equal thirds. Setup changes reset the battle; no free mid-battle conversion is implied.
- Real weapon range, unit production, targeting, movement and role conversion are omitted. These are hard-counter sketches, not approved unit designs or costs.
- The enemy can counter-pick or mix; more troops remain useful. A favorable local exchange does not prove anti-snowball balance.

## Occupation
- Start with 60 attackers, 20 city defenders and 40 enemy reserves. Send attack begins the battle.
- Battle exchanges up to 5 troops per side per second, preserving simplified 1:1 losses to isolate the capture change.
- Once defenders reach zero, at least 10 survivors must remain for 8s. More does not speed capture; below 10, incomplete progress decays. No troops are consumed by occupation.
- Mobile survivors remain available in the diagram; actually moving them elsewhere is not modeled.
- A manual response sends 10 enemy reserves, pausing occupation for another battle. The finite reserve is deducted. Secured cities are terminal for this experiment; recapture is not simulated.

## Flanking and morale
- Player 48 vs enemy 80. Player can use one frontal force or two forces of 24, with the second direction arriving after 4s.
- Enemy can hold all 80 forward or split 40/40 to cover the second approach. Cover disables the flank pressure bonus.
- Player loses 5/s; enemy loses 3/s, or 6/s when flanked. Morale falls 2/s normally, 25/s when flanked. Zero morale forces surviving enemies to fall back rather than die.
- Coverage is a coarse setup switch, not two independently simulated local battles. No friendly morale, ability to outmaneuver cover, pursuit, range or flank-angle geometry. Faction-symmetric combat and useful counter-counterplay remain unverified.

## Multi-Relay
- Player 60 vs enemy 90. Either stack at A or spread equally over A/B/C.
- Redeployment takes 4s. One third remains at A; two thirds are in transit, unavailable for contesting. In-flight orders cannot be redirected in this sketch.
- Hold any two sites uncontested to score 1/s; first to 12. Any hostile presence contests, regardless of troop count. This deliberately retains a known weakness; actual combat is omitted.
- Score the elapsed interval before resolving endpoint arrivals. Timely enemy spread can stop scoring; a late response can arrive after the score win.
- Repeating the same order creates no transit. Army totals include in-transit forces and remain conserved.
- Equal fixed travel time is not a map-routing model. No claim that this beats a larger reacting opponent in the real game.
