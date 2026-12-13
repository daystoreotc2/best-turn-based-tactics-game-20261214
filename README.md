# ⚑ Ember Banner — turn-based tactics with teeth

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/daystoreotc2/best-turn-based-tactics-game-20261214/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/daystoreotc2/best-turn-based-tactics-game-20261214/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

Most tactics demos are chess with hit points. Ember Banner is a full
**6-mission campaign**: five hero classes with signature abilities, terrain
that actually matters (cover, high ground, line of sight), flanking, status
effects, rotating objectives, XP and levels, permadeath-lite wounds — and an
enemy AI that hunts your healer, takes cover, and finishes your wounded.
Balance isn't vibes: a bot plays the same rules you do, and the test suite
measures its win rate across hundreds of seeded battles.

**Play:** open `index.html` in any browser (or `node main.ts --serve`).
No build step, no libraries, no assets — canvas art and WebAudio sound,
generated procedurally.

## How to play

Click a blue hero, then a highlighted tile to move or a red-ringed enemy to
attack. Every unit has **2 AP** per round: move + attack, double-move, or
unleash a class ability (once per round, on cooldown):

- **Knight** — Shield Bash: damage + stun. **Archer** — Volley: cross-shaped AoE.
- **Mage** — Fireball: 3×3 blast that ignites. **Cleric** — Mend: heal + cleanse burn.
- **Rogue** — Dash for a free move; flanking hits crit far more often.

**Terrain is tactics:** forest (−20% to be hit) and ruins (−30%, block line of
sight) are cover; hills give ranged units +1 range and +12% accuracy; water is
impassable; forest/hill/ruin cost 2 movement. **Flank** an enemy — ally on the
far side — for +12% hit and bonus crit. Archers can't shoot point-blank.
Cultists set you burning; stuns steal activations.

Objectives rotate across the campaign: **rout**, **seize the banner tile**,
**survive 6 rounds**, **slay the Ash Warlord**. Fallen heroes aren't dead —
they deploy next mission **wounded at 55% HP** (permadeath-lite), while
survivors gain XP and levels. Earn up to ★★★ per mission. There's a **daily
campaign**, shareable seed links (the URL hash carries seed + mission + fog),
optional **fog of war**, and a **bot autoplay** so you can watch the AI fight
itself. Keys: `Tab` next hero, `A` ability, `Space` wait, `E` end turn.

## Why it's the best turn-based tactics game (the engineering)

- **One deterministic engine, three front doors.** The same `game.js` powers
  the browser game, a headless bot-vs-AI demo (`node main.ts`), and the
  invariant tests (`node test.mjs`). Same seed + same orders = bit-identical
  battle everywhere; share the link, share the exact fight.
- **A real AI, not a random walker.** Every activation, the AI enumerates
  every reachable tile (Dijkstra over terrain costs) × every attack, ability,
  heal and AoE placement from it, scoring expected damage, kill confirmation,
  target value (healers and mages die first), focus fire on the wounded,
  cover/high-ground bonuses, and a **threat map** of expected incoming damage
  so fragile units don't suicide into range. The player bot runs the same
  brain with smarter weights; the enemy plays it a little dumber — measured
  bot win rates: **94% / 90% / 88% / 90% / 84% / 62%** across missions 1–6
  (100 seeds each, standalone squads), and the full campaign is a genuine
  fight the bot only sometimes finishes. Humans, who can plan two rounds
  ahead, have real headroom.
- **Maps that can't soft-lock.** Terrain is generated per seed with clear
  spawn lanes, then verified connected (including the banner tile) before
  the battle starts; the test suite re-proves connectivity across 600 maps.
- **Rules with no loopholes.** AP economy, one attack per round, ability
  cooldowns, min-range bands, LOS blocking, enemy-blocked pathing, heal caps,
  stun/burn timing — each is pinned by a test, along with determinism,
  objective wins, campaign progression and balance bounds (37 checks).
- **Polish without assets.** Procedural terrain (pines, ruins, waves, banner),
  HP bars, status pips, particles, floating damage numbers, animated enemy
  phase, hover intel with live hit-chance readout, and a WebAudio soundscape
  from raw oscillators.

## Commands

```sh
node main.ts                    # headless bot fights today's daily battle (ASCII)
node main.ts --seed my-war --mission 3
node main.ts --campaign         # bot plays the whole 6-mission campaign
node main.ts --simulate 100     # balance sweep: win rate per mission
node main.ts --serve            # serve the browser game on :8077
node test.mjs                   # 37 invariant/rules/balance checks, exit 0 = pass
```

## Files

| File | What |
|---|---|
| `index.html` | Browser shell (HUD, controls, legend) |
| `game.js` | Deterministic engine + AI + canvas/WebAudio UI, zero deps |
| `main.ts` | Headless demo / campaign / simulate / serve (Node stdlib only) |
| `test.mjs` | Determinism, connectivity, rules, objectives, balance tests |
| `SUMMARY.md` / `BUILD_LOG.md` | Design summary and build record |

Built for the make.fun bounty
[Make the best turn-based tactics game](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600).
New to make.fun? Join with my referral: https://make.fun/?ref=r0r79t3g
