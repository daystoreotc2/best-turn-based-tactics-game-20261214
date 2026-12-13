# Build log — Ember Banner

- Engine first (`game.js` part 1): seeded RNG, terrain/classes/missions
  data, Dijkstra reachable-set, Bresenham LOS, hit-chance model
  (cover/height/flank/range), connectivity-verified map generation,
  campaign state (XP, levels, wounds, stars).
- Actions + AI (part 2): move/attack/ability validation, stun/burn,
  objectives, enemy phase stepping, activation-search AI with threat map,
  player bot, battle/campaign simulation, ASCII renderer.
- First balance sweep (60 seeds/mission): 83 / 80 / 47 / 68 / 50 / 23% —
  finale far too brutal, survivors too few. Fixes: hero HP up, enemy
  scaling softened, Warlord HP 46→42, and the AI learned to plan abilities
  *after* moving (move-then-Fireball/Volley/Mend/Bash), which is both
  smarter play and a player-side advantage since heroes own the abilities.
  Result: 93 / 92 / 80 / 88 / 75 / 50%.
- Browser UI (part 3): procedural canvas battlefield, click-to-order with
  reachable/target highlighting, hover intel with live hit chance, animated
  enemy phase, particles/floating numbers, WebAudio, fog toggle, shareable
  hash seeds, bot autoplay, keyboard controls.
- Campaign audit found 0/40 bot completions: wounded-absent cascaded (each
  mission's fallen shrank the next squad) and leveling was too slow.
  Changed permadeath-lite to "deploy scarred at 55% HP", XP 75 + 35/kill
  (kept even in defeat), +5 HP per level. Campaign completion rose to
  7/40 for the bot with standalone win rates 94 / 90 / 88 / 90 / 84 / 62%
  (100 seeds/mission) — hard campaign, winnable missions.
- Tests: 37 checks — determinism, 600-map connectivity, movement/terrain
  rules, combat math, AP economy, status effects, all four objectives,
  campaign progression, termination, balance bounds, daily seed. All pass.
  One test initially failed on the 97% hit cap (flank bonus) — assertion
  corrected, engine was right.
