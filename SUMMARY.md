# Ember Banner — design summary

A deterministic turn-based tactics game: 5 hero classes (Knight, Archer,
Mage, Cleric, Rogue — the Rogue joins at mission 3) vs the Ashen Host
(Brutes, Skirmishers, Cultists, Ash Wolves, and the Ash Warlord boss) across
a 6-mission campaign with rotating objectives (rout / seize / survive /
boss).

## Core systems
- **AP economy:** 2 AP per unit per round; move (Dijkstra over terrain
  costs), one attack, or one class ability on cooldown.
- **Terrain:** forest/ruin cover (−20%/−30% to be hit), ruins block LOS,
  hills grant ranged +1 range/+12% accuracy, water impassable, rough ground
  costs 2 movement. Maps are seed-generated and connectivity-verified.
- **Combat:** hit chance from class accuracy, cover, height, range falloff
  and flanking (+12%, bonus crit; Rogues crit hard on flanks); armor
  subtracts flat damage; min-range band for archers; stun and burn status.
- **Abilities:** Shield Bash (stun), Volley (cross AoE), Fireball (3×3 +
  burn), Mend (heal + cleanse), Dash (free move).
- **Progression:** XP/levels for survivors (even in defeat), ★★★ mission
  ratings, permadeath-lite — fallen heroes deploy next mission at 55% HP.
- **AI:** full activation search — every reachable tile × attack/ability/
  heal/AoE — scored by expected damage, kill confirmation, target value,
  focus fire, terrain, and a threat map of expected incoming damage.
  Player bot = same brain, smarter weights; enemy = slightly dumber.
- **Modes:** campaign, skirmish (any mission/seed), daily seed, shareable
  hash links, optional fog of war, bot autoplay, headless demo/campaign/
  balance sweep.

## Measured balance (bot vs AI, 100 seeds/mission, standalone squads)
Mission win rates 94 / 90 / 88 / 90 / 84 / 62%, avg 6.1–8.6 rounds.
Full-campaign bot completion ≈ 7/40 seeds — a hard campaign for a bot that
can't plan two rounds ahead; humans have headroom.
