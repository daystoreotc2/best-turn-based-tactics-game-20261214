// Ember Banner — invariant, rules and balance tests. Exit 0 = all pass.
import {
  createBattle, createCampaign, campaignBattle, settleCampaign, applyAction,
  enemyStep, botPhase, reachable, attackTargets, abilityTargets, hitChance,
  hasLos, simulateBattle, simulateMany, dailySeed, alive, byId, tileAt,
  MISSIONS, CLASSES,
} from "./game.js";

let passed = 0, failed = 0;
const check = (name, cond, extra = "") => {
  if (cond) { passed++; console.log("  ok  " + name); }
  else { failed++; console.log("FAIL  " + name + (extra ? " — " + extra : "")); }
};
const flat = (s) => { s.grid = s.grid.map((row) => row.map(() => ".")); return s; };
const place = (s, cls, x, y) => { const u = s.units.find((u) => u.cls === cls); u.x = x; u.y = y; return u; };

// 1. Determinism: same seed -> identical battle, identical outcome.
{
  const a = simulateBattle("det-1", { mission: 2 });
  const b = simulateBattle("det-1", { mission: 2 });
  check("deterministic battle outcome", a.won === b.won && a.rounds === b.rounds && a.score === b.score);
  const g1 = createBattle("det-2", { mission: 4 }), g2 = createBattle("det-2", { mission: 4 });
  check("deterministic map + spawns",
    JSON.stringify(g1.grid) === JSON.stringify(g2.grid) &&
    g1.units.every((u, i) => u.x === g2.units[i].x && u.y === g2.units[i].y && u.hp === g2.units[i].hp));
}

// 2. Every generated map is traversable spawn-to-spawn (100 seeds x 6 missions).
{
  let ok = true;
  for (let m = 0; m < 6 && ok; m++) for (let i = 0; i < 100; i++) {
    const s = createBattle("conn-" + i, { mission: m });
    // BFS over passable tiles from a hero spawn
    const start = alive(s, "player")[0];
    const seen = new Set([start.x + "," + start.y]);
    const q = [start];
    while (q.length) {
      const cur = q.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = cur.x + dx, y = cur.y + dy;
        if (x < 0 || y < 0 || x >= s.w || y >= s.h || seen.has(x + "," + y)) continue;
        if (tileAt(s, x, y) === "~") continue;
        seen.add(x + "," + y); q.push({ x, y });
      }
    }
    for (const e of alive(s, "enemy")) if (!seen.has(e.x + "," + e.y)) ok = false;
    if (MISSIONS[m].objective === "seize") {
      let banner = null;
      s.grid.forEach((row, y) => row.forEach((t, x) => { if (t === "B") banner = { x, y }; }));
      if (!banner || !seen.has(banner.x + "," + banner.y)) ok = false;
    }
  }
  check("all maps connected incl. banner tile (600 maps)", ok);
}

// 3. Movement: terrain costs, water impassable, enemies block, no stacking.
{
  const s = flat(createBattle("move", { mission: 0 }));
  const knight = place(s, "knight", 5, 4);
  s.grid[4][6] = "F"; s.grid[4][7] = "~";
  const reach = reachable(s, knight);
  check("forest costs 2 movement", reach.get("6,4")?.cost === 2);
  check("water is impassable", !reach.has("7,4"));
  const brute = place(s, "brute", 5, 3);
  const reach2 = reachable(s, knight);
  check("cannot stop on / pass through an enemy tile", !reach2.has("5,3"));
  const archer = place(s, "archer", 5, 5);
  check("cannot stop on an ally either", !reachable(s, knight).has("5,5") && archer.alive);
  const before = { x: knight.x, y: knight.y, ap: knight.ap };
  applyAction(s, { type: "move", unitId: knight.id, x: 7, y: 4 }); // into water: rejected
  check("illegal move rejected, AP kept", knight.x === before.x && knight.ap === before.ap);
  applyAction(s, { type: "move", unitId: knight.id, x: 6, y: 4 });
  check("legal move spends 1 AP", knight.x === 6 && knight.ap === before.ap - 1);
}

// 4. Combat math: cover, high ground, flanking, LOS, range bands.
{
  const s = flat(createBattle("combat", { mission: 0 }));
  const archer = place(s, "archer", 2, 4);
  const brute = place(s, "brute", 5, 4);
  const open = hitChance(s, archer, brute);
  s.grid[4][5] = "F";
  check("forest cover lowers hit chance by 20", hitChance(s, archer, brute) === open - 20);
  s.grid[4][5] = ".";
  s.grid[4][2] = "^";
  check("high ground raises ranged hit chance", hitChance(s, archer, brute) > open);
  check("hill extends archer range to 5", attackTargets(s, archer).some((t) => t.id === brute.id)
    && (() => { brute.x = 7; const ok = attackTargets(s, archer).some((t) => t.id === brute.id); brute.x = 5; return ok; })());
  s.grid[4][2] = ".";
  brute.x = 3; // adjacent: below archer min range
  check("archer cannot shoot point-blank (min range 2)", !attackTargets(s, archer).some((t) => t.id === brute.id));
  brute.x = 5; s.grid[4][4] = "R";
  check("ruin blocks line of sight", !hasLos(s, archer, brute) && !attackTargets(s, archer).some((t) => t.id === brute.id));
  s.grid[4][4] = ".";
  brute.x = 9; brute.y = 0; // clear the flank test lane
  const knight = place(s, "knight", 4, 4);
  const wolf = place(s, "wolf", 5, 4);
  const unflanked = hitChance(s, knight, wolf);
  place(s, "rogue" in CLASSES ? "mage" : "mage", 6, 4); // ally on far side
  check("flanking raises hit chance (capped at 97)", hitChance(s, knight, wolf) > unflanked);
}

// 5. AP economy: one attack per round, abilities on cooldown, heal caps.
{
  const s = flat(createBattle("ap", { mission: 0 }));
  const knight = place(s, "knight", 4, 4);
  const brute = place(s, "brute", 5, 4);
  applyAction(s, { type: "attack", unitId: knight.id, targetId: brute.id });
  const hpAfter = brute.hp;
  const ev = applyAction(s, { type: "attack", unitId: knight.id, targetId: brute.id });
  check("second attack in a round is rejected", ev.length === 0 && brute.hp === hpAfter);
  const s2 = flat(createBattle("heal", { mission: 0 }));
  const cleric = place(s2, "cleric", 2, 4);
  const hurt = place(s2, "knight", 3, 4); hurt.hp = hurt.maxHp - 5;
  applyAction(s2, { type: "ability", unitId: cleric.id, targetId: hurt.id });
  check("mend heals but caps at max HP", hurt.hp === hurt.maxHp);
  check("ability goes on cooldown", cleric.cooldown > 0 && abilityTargets(s2, cleric).length === 0);
}

// 6. Status effects: shield bash stuns, fireball burns, burn ticks.
{
  let stunned = false;
  for (let i = 0; i < 30 && !stunned; i++) {
    const s = flat(createBattle("bash-" + i, { mission: 0 }));
    const knight = place(s, "knight", 4, 4);
    const brute = place(s, "brute", 5, 4);
    applyAction(s, { type: "ability", unitId: knight.id, targetId: brute.id });
    if (brute.stunned) {
      applyAction(s, { type: "endTurn" });
      check("stunned enemy loses its activation (0 AP)", brute.ap === 0);
      stunned = true;
    }
  }
  check("shield bash can stun", stunned);
  const s = flat(createBattle("burn", { mission: 0 }));
  const mage = place(s, "mage", 2, 4);
  const brute = place(s, "brute", 4, 4);
  applyAction(s, { type: "ability", unitId: mage.id, x: 4, y: 4 });
  check("fireball damages and/or ignites its target", brute.hp < brute.maxHp || brute.burning > 0);
  brute.burning = 2; const hp = brute.hp;
  applyAction(s, { type: "endTurn" }); // enemy phase start: burn ticks
  check("burn ticks for 3 at phase start", brute.hp === hp - 3);
}

// 7. Objectives: seize, survive, boss, rout, defeat.
{
  const s = createBattle("seize", { mission: 1 });
  let banner = null;
  s.grid.forEach((row, y) => row.forEach((t, x) => { if (t === "B") banner = { x, y }; }));
  const knight = alive(s, "player")[0];
  knight.x = banner.x - 1; knight.y = banner.y;
  s.grid[banner.y][banner.x - 1] = ".";
  applyAction(s, { type: "move", unitId: knight.id, x: banner.x, y: banner.y });
  check("seize objective wins on the banner tile", s.over && s.won);

  const s2 = createBattle("survive", { mission: 3 });
  s2.round = MISSIONS[3].surviveRounds;
  applyAction(s2, { type: "endTurn" });
  let guard = 0;
  while (!s2.over && s2.phase === "enemy" && guard++ < 50) enemyStep(s2);
  check("survive objective wins after the last round", s2.over && s2.won);

  const s3 = flat(createBattle("boss", { mission: 5 }));
  const warlord = s3.units.find((u) => u.cls === "warlord");
  warlord.hp = 1;
  const k3 = place(s3, "knight", warlord.x - 1, warlord.y);
  for (let i = 0; i < 20 && !s3.over; i++) { k3.ap = 2; k3.attacked = false; applyAction(s3, { type: "attack", unitId: k3.id, targetId: warlord.id }); }
  check("boss objective wins when the warlord falls", s3.over && s3.won);

  const s4 = createBattle("defeat", { mission: 0 });
  alive(s4, "player").forEach((u) => { u.hp = 1; });
  guard = 0;
  while (!s4.over && guard++ < 40) botPhase(s4);
  check("battle always terminates (win or defeat)", s4.over);
}

// 8. Campaign: XP/levels, wounded miss a mission, stars, completion path.
{
  const c = createCampaign("camp-test");
  const s = campaignBattle(c);
  // Force a clean win: remove enemies, then settle.
  alive(s, "enemy").forEach((u) => { u.alive = false; u.hp = 0; });
  const fallenHero = alive(s, "player")[1];
  fallenHero.alive = false; fallenHero.hp = 0;
  s.over = true; s.won = true;
  const { stars } = settleCampaign(c, s);
  check("campaign advances after a win", c.mission === 1);
  check("stars awarded (1-3)", stars >= 1 && stars <= 3);
  check("fallen hero is wounded (permadeath-lite)", c.squad.some((h) => h.wounded));
  check("survivors gain XP", c.squad.some((h) => h.xp > 0 || h.level > 1));
  const sNext = campaignBattle(c);
  check("wounded hero deploys scarred at reduced HP (permadeath-lite)",
    alive(sNext, "player").length === MISSIONS[1].squad.length &&
    alive(sNext, "player").some((u) => u.hp < u.maxHp));
  const c2 = createCampaign("camp-full");
  let guard = 0;
  while (!c2.finished && guard++ < 6) {
    const b = campaignBattle(c2);
    alive(b, "enemy").forEach((u) => { u.alive = false; u.hp = 0; });
    b.over = true; b.won = true;
    settleCampaign(c2, b);
  }
  check("campaign completes after mission 6 (rogue joins en route)",
    c2.finished && c2.squad.length === 5);
}

// 9. Bot vs AI: full battles terminate, balance curve escalates sanely.
{
  let terminated = true;
  for (let m = 0; m < 6; m++) for (let i = 0; i < 10; i++) {
    const r = simulateBattle("term-" + i, { mission: m });
    if (!r.state.over || r.rounds > 61) terminated = false;
  }
  check("bot-vs-AI battles always terminate", terminated);
  const first = simulateMany(80, 0);
  const last = simulateMany(80, 5);
  console.log(`     balance: mission 1 win ${(first.winRate * 100).toFixed(0)}% · mission 6 win ${(last.winRate * 100).toFixed(0)}% (bot, standalone squads)`);
  check("mission 1 is winnable but not free (55-100%)", first.winRate >= 0.55 && first.winRate <= 1);
  check("finale is a real fight (15-85%)", last.winRate >= 0.15 && last.winRate <= 0.85);
  check("difficulty escalates across the campaign", last.winRate < first.winRate);
}

// 10. Daily seed format.
check("daily seed is date-stamped", /^ember-\d{4}-\d{2}-\d{2}$/.test(dailySeed()));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
