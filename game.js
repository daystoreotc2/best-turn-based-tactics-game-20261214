// Ember Banner — a turn-based tactics game of banners, high ground and bad odds.
// One deterministic engine, three front doors: the browser game (index.html),
// a headless bot-vs-AI demo (main.ts) and the invariant tests (test.mjs).
// Zero dependencies, zero assets: canvas art and WebAudio are procedural.
//
// Rules in one breath: every unit gets 2 action points per round. Moving
// costs 1 AP and covers up to MOV tiles of terrain cost; attacking or using
// an ability costs 1 AP and can be done once per round. Forest and ruins
// give cover, hills give ranged units reach and accuracy, water is a wall,
// ruins block line of sight. Fallen heroes are wounded, not dead — they deploy
// next mission scarred at 55% HP (permadeath-lite).

export const HELP = `EMBER BANNER — turn-based tactics
Squad of heroes vs the Ashen Host across a 6-mission campaign.
2 AP per unit: move (terrain costs), attack once, or use a class ability.
Forest/ruin = cover · hill = +range/+accuracy for ranged · water = impassable.
Objectives rotate: rout, seize the banner tile, survive, slay the warlord.
Fallen heroes are wounded and deploy next mission at 55% HP. Same seed = same battle.`;

// ---------- seeded RNG (mulberry32 over a string hash) ----------
export function hashSeed(str) {
  let h = 2166136261 >>> 0;
  const s = String(str);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function makeRng(seed) {
  let a = hashSeed(seed) || 1;
  return function rng() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function dailySeed(date = new Date()) {
  return "ember-" + date.toISOString().slice(0, 10);
}

// ---------- static data ----------
export const TERRAIN = {
  ".": { name: "plain", cost: 1, cover: 0 },
  F: { name: "forest", cost: 2, cover: 20 },
  "^": { name: "hill", cost: 2, cover: 10, height: 1 },
  R: { name: "ruin", cost: 2, cover: 30, blocksLos: true },
  "~": { name: "water", cost: Infinity, cover: 0 },
  B: { name: "banner", cost: 1, cover: 0 },
};
export const CLASSES = {
  knight: { name: "Knight", glyph: "K", hp: 31, mov: 4, minR: 1, maxR: 1, dmg: 9, armor: 2, hit: 88, crit: 10,
    ability: "bash", abilityName: "Shield Bash", abilityDesc: "Adjacent: damage + stun (target loses next activation)." },
  archer: { name: "Archer", glyph: "A", hp: 21, mov: 4, minR: 2, maxR: 4, dmg: 8, armor: 0, hit: 80, crit: 15,
    ability: "volley", abilityName: "Volley", abilityDesc: "Rain arrows on a tile and its neighbours (range 2-4)." },
  mage: { name: "Mage", glyph: "M", hp: 19, mov: 4, minR: 1, maxR: 3, dmg: 10, armor: 0, hit: 82, crit: 10,
    ability: "fireball", abilityName: "Fireball", abilityDesc: "3x3 blast that sets survivors burning (range 1-3)." },
  cleric: { name: "Cleric", glyph: "C", hp: 23, mov: 4, minR: 1, maxR: 2, dmg: 6, armor: 1, hit: 82, crit: 5,
    ability: "heal", abilityName: "Mend", abilityDesc: "Heal an ally in range 3 for 12 HP." },
  rogue: { name: "Rogue", glyph: "R", hp: 23, mov: 6, minR: 1, maxR: 1, dmg: 8, armor: 0, hit: 90, crit: 25,
    ability: "dash", abilityName: "Dash", abilityDesc: "Gain a free extra move. Flanking hits crit far more often." },
  brute: { name: "Brute", glyph: "b", hp: 25, mov: 4, minR: 1, maxR: 1, dmg: 8, armor: 1, hit: 82, crit: 10 },
  skirmisher: { name: "Skirmisher", glyph: "s", hp: 17, mov: 5, minR: 2, maxR: 4, dmg: 7, armor: 0, hit: 76, crit: 10 },
  cultist: { name: "Cultist", glyph: "c", hp: 16, mov: 4, minR: 1, maxR: 3, dmg: 9, armor: 0, hit: 78, crit: 10, burnOnHit: true },
  wolf: { name: "Ash Wolf", glyph: "w", hp: 15, mov: 7, minR: 1, maxR: 1, dmg: 7, armor: 0, hit: 86, crit: 15 },
  warlord: { name: "Ash Warlord", glyph: "W", hp: 42, mov: 4, minR: 1, maxR: 2, dmg: 11, armor: 2, hit: 84, crit: 15, boss: true },
};
export const MISSIONS = [
  { name: "Embers at the Ford", w: 11, h: 8, objective: "rout", squad: ["knight", "archer", "mage", "cleric"],
    enemies: ["brute", "brute", "skirmisher", "wolf"], density: 0.16, par: 6,
    brief: "Rout the raiding party before it burns the ford village." },
  { name: "The Banner Stone", w: 12, h: 8, objective: "seize", squad: ["knight", "archer", "mage", "cleric"],
    enemies: ["brute", "skirmisher", "skirmisher", "wolf", "wolf"], density: 0.18, par: 7,
    brief: "Plant your banner on the marked stone (B) — or rout them trying." },
  { name: "Thieves in the Pines", w: 12, h: 9, objective: "rout", squad: ["knight", "archer", "mage", "cleric", "rogue"],
    enemies: ["wolf", "wolf", "skirmisher", "cultist", "brute", "skirmisher"], density: 0.24, par: 7,
    brief: "A rogue joins the banner. Clear the pine road ambush." },
  { name: "Hold the Ruin", w: 12, h: 9, objective: "survive", surviveRounds: 6, squad: ["knight", "archer", "mage", "cleric", "rogue"],
    enemies: ["brute", "brute", "cultist", "skirmisher", "wolf", "wolf", "brute"], density: 0.2, par: 6,
    brief: "Survive 6 rounds in the ruin until the relief column arrives." },
  { name: "Cult of the Cinder", w: 13, h: 9, objective: "rout", squad: ["knight", "archer", "mage", "cleric", "rogue"],
    enemies: ["cultist", "cultist", "brute", "brute", "skirmisher", "wolf", "wolf", "skirmisher"], density: 0.2, par: 8,
    brief: "Break the cinder cult before the ritual completes." },
  { name: "The Ash Warlord", w: 13, h: 9, objective: "boss", squad: ["knight", "archer", "mage", "cleric", "rogue"],
    enemies: ["warlord", "brute", "cultist", "skirmisher", "wolf", "wolf", "brute"], density: 0.18, par: 8,
    brief: "Slay the Ash Warlord. His guard will not make it easy." },
];
const ENEMY_SCALE = [1, 1, 1, 1.05, 1.05, 1.1]; // hp/dmg pressure per mission

// ---------- helpers ----------
export const key = (x, y) => x + "," + y;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const inBounds = (s, x, y) => x >= 0 && y >= 0 && x < s.w && y < s.h;
export const tileAt = (s, x, y) => s.grid[y][x];
export const unitAt = (s, x, y) => s.units.find((u) => u.alive && u.x === x && u.y === y) || null;
export const byId = (s, id) => s.units.find((u) => u.id === id) || null;
export const alive = (s, side) => s.units.filter((u) => u.alive && u.side === side);

export function hasLos(s, a, b) {
  // Bresenham; ruins between the endpoints block the shot.
  let x0 = a.x, y0 = a.y;
  const dx = Math.abs(b.x - x0), dy = -Math.abs(b.y - y0);
  const sx = x0 < b.x ? 1 : -1, sy = y0 < b.y ? 1 : -1;
  let err = dx + dy;
  for (let guard = 0; guard < 64; guard++) {
    if (x0 === b.x && y0 === b.y) return true;
    if (!(x0 === a.x && y0 === a.y) && TERRAIN[tileAt(s, x0, y0)].blocksLos) return false;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
  return true;
}
export function isFlanked(s, attacker, target) {
  // An ally of the attacker stands on the opposite side of the target.
  const dx = Math.sign(target.x - attacker.x), dy = Math.sign(target.y - attacker.y);
  if (!dx && !dy) return false;
  const o = unitAt(s, target.x + dx, target.y + dy);
  return !!(o && o.side === attacker.side && o.id !== attacker.id);
}
export function hitChance(s, attacker, target, from = attacker) {
  const c = CLASSES[attacker.cls];
  let hit = c.hit;
  hit -= TERRAIN[tileAt(s, target.x, target.y)].cover;          // cover
  if (c.maxR > 1 && TERRAIN[tileAt(s, from.x, from.y)].height) hit += 12; // high ground
  if (c.maxR > 1 && TERRAIN[tileAt(s, target.x, target.y)].height) hit -= 8;
  const d = dist(from, target);
  if (d > 3) hit -= (d - 3) * 6;                                // long shots
  if (isFlanked(s, { ...attacker, x: from.x, y: from.y }, target)) hit += 12;
  return Math.max(25, Math.min(97, hit));
}
export function expectedDamage(s, attacker, target, from = attacker) {
  const raw = Math.max(1, attacker.dmg - CLASSES[target.cls].armor);
  return (hitChance(s, attacker, target, from) / 100) * raw * (1 + CLASSES[attacker.cls].crit / 200);
}

// Dijkstra over terrain costs; enemies block, allies can be passed through
// but not stopped on. Returns Map key -> {x,y,cost,path:[{x,y}...]}.
export function reachable(s, unit, budget = CLASSES[unit.cls].mov) {
  const out = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  out.set(key(unit.x, unit.y), start);
  const frontier = [start];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(s, x, y)) continue;
      const cost = cur.cost + TERRAIN[tileAt(s, x, y)].cost;
      if (!isFinite(cost) || cost > budget) continue;
      const occ = unitAt(s, x, y);
      if (occ && occ.side !== unit.side) continue;               // enemy blocks
      const prev = out.get(key(x, y));
      if (prev && prev.cost <= cost) continue;
      const node = { x, y, cost, path: [...cur.path, { x, y }] };
      out.set(key(x, y), node);
      frontier.push(node);
    }
  }
  for (const [k, n] of out) {                                    // can't stop on a unit
    const occ = unitAt(s, n.x, n.y);
    if (occ && occ.id !== unit.id) out.delete(k);
  }
  return out;
}
export function attackTargets(s, unit, from = unit) {
  const c = CLASSES[unit.cls];
  const maxR = c.maxR + (c.maxR > 1 && TERRAIN[tileAt(s, from.x, from.y)].height ? 1 : 0);
  return alive(s, unit.side === "player" ? "enemy" : "player").filter((t) => {
    const d = dist(from, t);
    return d >= c.minR && d <= maxR && (d === 1 || hasLos(s, from, t));
  });
}

// ---------- battle creation ----------
let nextId = 1;
function makeUnit(cls, side, x, y, level, scale) {
  const c = CLASSES[cls];
  const hp = Math.round((c.hp + (level - 1) * 5) * (side === "enemy" ? scale : 1));
  return {
    id: nextId++, cls, side, x, y, level,
    hp, maxHp: hp,
    dmg: c.dmg + (level - 1) + (side === "enemy" ? Math.round((scale - 1) * 10) : 0),
    ap: 2, attacked: false, cooldown: 0, stunned: false, burning: 0, alive: true,
    kills: 0, xp: 0,
  };
}
function connected(s, sx, sy) {
  const seen = new Set([key(sx, sy)]);
  const q = [{ x: sx, y: sy }];
  while (q.length) {
    const cur = q.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(s, x, y) || seen.has(key(x, y))) continue;
      if (!isFinite(TERRAIN[tileAt(s, x, y)].cost)) continue;
      seen.add(key(x, y)); q.push({ x, y });
    }
  }
  return seen;
}
export function createBattle(seed, opts = {}) {
  const missionIdx = Math.max(0, Math.min(MISSIONS.length - 1, opts.mission ?? 0));
  const m = MISSIONS[missionIdx];
  const rng = makeRng(String(seed) + "::mission" + missionIdx);
  const squadDef = opts.squad || m.squad.map((cls) => ({ cls, level: 1 + Math.floor(missionIdx / 2), wounded: false }));
  const activeSquad = squadDef; // wounded heroes deploy scarred, at reduced HP
  const s = {
    seed: String(seed), mission: missionIdx, missionDef: m,
    w: m.w, h: m.h, grid: [], units: [], round: 1, phase: "player",
    over: false, won: false, log: [], enemyQueue: [], kills: 0, fog: !!opts.fog,
    rngState: null,
  };
  s.rng = makeRng(String(seed) + "::combat" + missionIdx);
  // Terrain: scatter, but keep spawn columns clear and the map connected.
  for (let attempt = 0; attempt < 60; attempt++) {
    s.grid = Array.from({ length: m.h }, () => Array(m.w).fill("."));
    for (let y = 0; y < m.h; y++) for (let x = 2; x < m.w - 2; x++) {
      if (rng() >= m.density) continue;
      const r = rng();
      s.grid[y][x] = r < 0.42 ? "F" : r < 0.66 ? "^" : r < 0.86 ? "R" : "~";
    }
    if (m.objective === "seize") s.grid[Math.floor(m.h / 2)][m.w - 2] = "B";
    const seen = connected(s, 0, Math.floor(m.h / 2));
    let ok = seen.size > m.w * m.h * 0.72;
    if (m.objective === "seize") ok = ok && seen.has(key(m.w - 2, Math.floor(m.h / 2)));
    if (ok || attempt === 59) break;
  }
  const spread = (n, h) => Array.from({ length: n }, (_, i) => Math.floor(((i + 0.5) * h) / n));
  const pRows = spread(activeSquad.length, m.h), eRows = spread(m.enemies.length, m.h);
  activeSquad.forEach((h, i) => {
    const u = makeUnit(h.cls, "player", i % 2, pRows[i], h.level || 1, 1);
    if (h.wounded) u.hp = Math.ceil(u.maxHp * 0.55); // permadeath-lite scar
    u.heroIdx = squadDef.indexOf(h);
    s.units.push(u);
  });
  m.enemies.forEach((cls, i) => {
    const x = m.w - 1 - (i % 2);
    let y = eRows[i];
    if (tileAt(s, x, y) === "B") y = (y + 1) % m.h;
    s.grid[y][x] = s.grid[y][x] === "~" ? "." : s.grid[y][x];
    s.units.push(makeUnit(cls, "enemy", x, y, 1, ENEMY_SCALE[missionIdx]));
  });
  s.log.push(`${m.name} — ${m.brief}`);
  return s;
}
export function createCampaign(seed) {
  return {
    seed: String(seed), mission: 0, score: 0, stars: 0, finished: false,
    squad: MISSIONS[0].squad.map((cls) => ({ cls, level: 1, xp: 0, wounded: false })),
  };
}
export function campaignBattle(campaign) {
  // Grow the roster when a mission introduces a new hero.
  for (const cls of MISSIONS[campaign.mission].squad)
    if (!campaign.squad.some((h) => h.cls === cls))
      campaign.squad.push({ cls, level: 1 + Math.floor(campaign.mission / 2), xp: 0, wounded: false });
  const roster = MISSIONS[campaign.mission].squad.map((cls) => campaign.squad.find((h) => h.cls === cls));
  if (roster.every((h) => h.wounded)) roster.forEach((h) => { h.wounded = false; }); // last stand
  return createBattle(campaign.seed, { mission: campaign.mission, squad: roster });
}
export function settleCampaign(campaign, battle) {
  const roster = MISSIONS[campaign.mission].squad.map((cls) => campaign.squad.find((h) => h.cls === cls));
  for (const u of battle.units.filter((u) => u.side === "player")) {
    const hero = roster[u.heroIdx];
    if (!hero) continue;
    hero.wounded = !u.alive;                       // permadeath-lite
    if (u.alive) { // survivors learn even in defeat
      hero.xp += 75 + u.kills * 35;
      while (hero.xp >= hero.level * 100) { hero.xp -= hero.level * 100; hero.level++; }
    }
  }
  for (const hero of campaign.squad) if (!roster.includes(hero)) hero.wounded = false;
  const fallen = battle.units.filter((u) => u.side === "player" && !u.alive).length;
  const stars = battle.won ? 1 + (fallen === 0 ? 1 : 0) + (battle.round <= battle.missionDef.par ? 1 : 0) : 0;
  campaign.stars += stars;
  campaign.score += battleScore(battle);
  if (battle.won) {
    campaign.mission++;
    if (campaign.mission >= MISSIONS.length) campaign.finished = true;
  }
  return { stars, fallen };
}
export function battleScore(s) {
  if (!s.won) return s.kills * 50;
  const survivors = alive(s, "player").length;
  const hpLeft = alive(s, "player").reduce((a, u) => a + u.hp, 0);
  return 500 + survivors * 120 + hpLeft * 4 + Math.max(0, (s.missionDef.par + 4 - s.round)) * 60 + s.kills * 50;
}

// ---------- actions ----------
function checkEnd(s, events) {
  if (s.over) return;
  const m = s.missionDef;
  if (alive(s, "player").length === 0) { s.over = true; s.won = false; }
  else if (m.objective === "boss" && !alive(s, "enemy").some((u) => CLASSES[u.cls].boss)) { s.over = true; s.won = true; }
  else if (alive(s, "enemy").length === 0) { s.over = true; s.won = true; }
  else if (m.objective === "seize" && alive(s, "player").some((u) => tileAt(s, u.x, u.y) === "B")) { s.over = true; s.won = true; }
  else if (m.objective === "survive" && s.round > m.surviveRounds) { s.over = true; s.won = true; }
  if (s.over) {
    s.phase = "over";
    const msg = s.won ? `Victory in ${s.round} rounds! Score ${battleScore(s)}.` : "The banner falls...";
    s.log.push(msg); events.push({ type: "end", won: s.won, msg });
  }
}
function dealDamage(s, source, target, amount, events, kind) {
  target.hp -= amount;
  events.push({ type: kind, from: source && source.id, to: target.id, x: target.x, y: target.y, amount });
  if (target.hp <= 0 && target.alive) {
    target.alive = false; target.hp = 0;
    if (source && source.side === "player" && target.side === "enemy") { source.kills++; s.kills++; }
    const msg = `${CLASSES[target.cls].name} falls!`;
    s.log.push(msg); events.push({ type: "death", unit: target.id, msg });
  }
}
function doAttack(s, attacker, target, events, opts = {}) {
  const c = CLASSES[attacker.cls];
  const hit = opts.autoHit ? 100 : hitChance(s, attacker, target);
  const roll = s.rng() * 100;
  if (roll > hit) {
    const msg = `${c.name} attacks ${CLASSES[target.cls].name} — miss (${hit}%)`;
    s.log.push(msg); events.push({ type: "miss", from: attacker.id, to: target.id, msg });
    return false;
  }
  const flank = isFlanked(s, attacker, target);
  const critChance = c.crit + (flank ? (attacker.cls === "rogue" ? 35 : 15) : 0);
  const crit = s.rng() * 100 < critChance;
  let dmg = Math.max(1, attacker.dmg + Math.floor(s.rng() * 3) - 1 - CLASSES[target.cls].armor + (opts.bonus || 0));
  if (crit) dmg = Math.round(dmg * 1.6);
  const msg = `${c.name} hits ${CLASSES[target.cls].name} for ${dmg}${crit ? " CRIT" : ""}${flank ? " (flanked)" : ""}`;
  s.log.push(msg);
  dealDamage(s, attacker, target, dmg, events, "hit");
  events[events.length - 1].msg = msg;
  if (c.burnOnHit && target.alive) { target.burning = 2; s.log.push(`${CLASSES[target.cls].name} is burning!`); }
  return true;
}
export function abilityTargets(s, unit) {
  const c = CLASSES[unit.cls];
  if (!c.ability || unit.cooldown > 0 || unit.attacked || unit.ap < 1) return [];
  if (c.ability === "bash") return attackTargets(s, unit).filter((t) => dist(unit, t) === 1);
  if (c.ability === "heal") return alive(s, unit.side).filter((t) => t.id !== unit.id && t.hp < t.maxHp && dist(unit, t) <= 3);
  if (c.ability === "dash") return [unit];
  // volley / fireball: any tile in range with LOS (centre tile)
  const tiles = [];
  const [lo, hi] = c.ability === "volley" ? [2, 4] : [1, 3];
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
    const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
    if (d >= lo && d <= hi && hasLos(s, unit, { x, y })) tiles.push({ x, y });
  }
  return tiles;
}
export function applyAction(s, action) {
  const events = [];
  if (s.over) return events;
  const unit = byId(s, action.unitId);
  if (action.type === "endTurn") {
    if (s.phase !== "player") return events;
    s.phase = "enemy";
    s.enemyQueue = alive(s, "enemy").map((u) => u.id);
    startPhase(s, "enemy", events);
    checkEnd(s, events);
    return events;
  }
  if (!unit || !unit.alive || unit.ap < 1) return events;
  if (unit.side === "player" && s.phase !== "player") return events;
  if (unit.side === "enemy" && s.phase !== "enemy") return events;
  if (action.type === "move") {
    const dest = reachable(s, unit).get(key(action.x, action.y));
    if (!dest || (dest.x === unit.x && dest.y === unit.y)) return events;
    unit.x = dest.x; unit.y = dest.y; unit.ap--;
    events.push({ type: "move", unit: unit.id, path: dest.path, x: dest.x, y: dest.y });
  } else if (action.type === "attack") {
    const target = byId(s, action.targetId);
    if (!target || !target.alive || unit.attacked) return events;
    if (!attackTargets(s, unit).some((t) => t.id === target.id)) return events;
    unit.ap--; unit.attacked = true;
    doAttack(s, unit, target, events);
  } else if (action.type === "ability") {
    const c = CLASSES[unit.cls];
    if (!c.ability || unit.cooldown > 0 || unit.attacked) return events;
    if (c.ability === "bash") {
      const target = byId(s, action.targetId);
      if (!target || dist(unit, target) !== 1 || target.side === unit.side) return events;
      unit.ap--; unit.attacked = true; unit.cooldown = 3;
      if (doAttack(s, unit, target, events, { bonus: -2 }) && target.alive) {
        target.stunned = true; s.log.push(`${CLASSES[target.cls].name} is stunned!`);
        events.push({ type: "stun", to: target.id });
      }
    } else if (c.ability === "heal") {
      const target = byId(s, action.targetId);
      if (!target || target.side !== unit.side || dist(unit, target) > 3 || target.hp >= target.maxHp) return events;
      unit.ap--; unit.attacked = true; unit.cooldown = 2;
      const amount = Math.min(12, target.maxHp - target.hp);
      target.hp += amount; target.burning = 0;
      const msg = `Cleric mends ${CLASSES[target.cls].name} for ${amount}`;
      s.log.push(msg); events.push({ type: "heal", from: unit.id, to: target.id, amount, msg });
    } else if (c.ability === "dash") {
      unit.cooldown = 3; unit.attacked = true; // free move: AP untouched, but no attack after
      events.push({ type: "dash", unit: unit.id, msg: "Rogue dashes!" });
      s.log.push("Rogue dashes!");
      return events;
    } else { // volley / fireball AoE
      const { x, y } = action;
      const ok = abilityTargets(s, unit).some((t) => t.x === x && t.y === y);
      if (!ok) return events;
      unit.ap--; unit.attacked = true; unit.cooldown = 3;
      const foes = alive(s, unit.side === "player" ? "enemy" : "player")
        .filter((t) => Math.abs(t.x - x) + Math.abs(t.y - y) <= (c.ability === "fireball" && Math.abs(t.x - x) <= 1 && Math.abs(t.y - y) <= 1 ? 2 : 1)
          && (c.ability === "volley" ? Math.abs(t.x - x) + Math.abs(t.y - y) <= 1 : Math.abs(t.x - x) <= 1 && Math.abs(t.y - y) <= 1));
      const msg = `${c.name} unleashes ${c.abilityName}!`;
      s.log.push(msg); events.push({ type: "aoe", from: unit.id, x, y, msg });
      for (const foe of foes) {
        const cover = TERRAIN[tileAt(s, foe.x, foe.y)].cover;
        if (s.rng() * 100 <= 88 - cover / 2) {
          dealDamage(s, unit, foe, Math.max(1, unit.dmg - 2 - CLASSES[foe.cls].armor), events, "hit");
          if (c.ability === "fireball" && foe.alive) foe.burning = 2;
        } else events.push({ type: "miss", from: unit.id, to: foe.id });
      }
    }
  } else if (action.type === "wait") {
    unit.ap = 0;
    events.push({ type: "wait", unit: unit.id });
  }
  checkEnd(s, events);
  return events;
}
function startPhase(s, side, events) {
  for (const u of alive(s, side)) {
    if (u.burning > 0) {
      u.burning--;
      s.log.push(`${CLASSES[u.cls].name} burns for 3`);
      dealDamage(s, null, u, 3, events, "burn");
    }
    u.ap = u.stunned ? 0 : 2;
    if (u.stunned) { u.stunned = false; s.log.push(`${CLASSES[u.cls].name} is stunned and loses the activation`); }
    u.attacked = false;
    if (u.cooldown > 0) u.cooldown--;
  }
}
// One enemy activation (move + attack/ability). Returns events; when the
// queue empties the round rolls over to the player.
export function enemyStep(s) {
  const events = [];
  if (s.over || s.phase !== "enemy") return events;
  while (s.enemyQueue.length) {
    const unit = byId(s, s.enemyQueue.shift());
    if (!unit || !unit.alive) continue;
    events.push(...activateAI(s, unit, false));
    break;
  }
  if (!s.over && s.enemyQueue.length === 0) {
    s.round++;
    s.phase = "player";
    startPhase(s, "player", events);
    s.log.push(`— Round ${s.round} —`);
    checkEnd(s, events);
  }
  return events;
}
export function runEnemyPhase(s) {
  const events = [];
  let guard = 0;
  while (!s.over && s.phase === "enemy" && guard++ < 100) events.push(...enemyStep(s));
  return events;
}

// ---------- AI (shared brain; the player bot plays it smarter) ----------
function threatMap(s, side) {
  // Approx expected damage each tile would take next enemy activation.
  const threat = new Map();
  for (const foe of alive(s, side === "player" ? "enemy" : "player")) {
    const c = CLASSES[foe.cls];
    const reach = c.mov + c.maxR;
    for (let y = Math.max(0, foe.y - reach); y <= Math.min(s.h - 1, foe.y + reach); y++)
      for (let x = Math.max(0, foe.x - reach); x <= Math.min(s.w - 1, foe.x + reach); x++) {
        if (Math.abs(x - foe.x) + Math.abs(y - foe.y) > reach) continue;
        const cover = TERRAIN[tileAt(s, x, y)].cover;
        const v = Math.max(1, foe.dmg - 1) * Math.max(0.25, (c.hit - cover) / 100) * 0.55;
        threat.set(key(x, y), (threat.get(key(x, y)) || 0) + v);
      }
  }
  return threat;
}
const TARGET_VALUE = { cleric: 5, mage: 4.5, archer: 3.5, rogue: 3, knight: 1.5, cultist: 4.5, skirmisher: 3.5, wolf: 3, brute: 2, warlord: 6 };
export function planActivation(s, unit, smart) {
  const c = CLASSES[unit.cls];
  const threat = threatMap(s, unit.side);
  const foes = alive(s, unit.side === "player" ? "enemy" : "player");
  const dests = [...reachable(s, unit).values()];
  const exposureW = smart ? 0.85 : 0.45;
  const focusW = smart ? 1 : 0.55;
  let best = null;
  const consider = (plan) => { if (!best || plan.score > best.score) best = plan; };
  for (const dest of dests) {
    const terrainBonus = TERRAIN[tileAt(s, dest.x, dest.y)].cover / 12
      + (c.maxR > 1 && TERRAIN[tileAt(s, dest.x, dest.y)].height ? 2.2 : 0);
    const exposure = (threat.get(key(dest.x, dest.y)) || 0) * exposureW
      * (unit.hp < unit.maxHp * 0.4 ? 1.5 : 1);
    const base = terrainBonus - exposure - dest.cost * 0.08;
    // attack plans from this tile
    if (!unit.attacked) {
      for (const target of attackTargets(s, unit, dest)) {
        const exp = expectedDamage(s, unit, target, dest);
        const killBonus = exp >= target.hp ? 14 : exp >= target.hp * 0.7 ? 5 : 0;
        const woundedBonus = (1 - target.hp / target.maxHp) * 6 * focusW;
        consider({ dest, kind: "attack", targetId: target.id,
          score: base + exp * 1.6 + killBonus + TARGET_VALUE[target.cls] * focusW + woundedBonus });
      }
      // ability plans from any destination tile (move, then unleash)
      if (c.ability && unit.cooldown === 0 && unit.ap >= (dest.cost > 0 ? 2 : 1)) {
        if (c.ability === "heal") {
          for (const ally of alive(s, unit.side)) {
            if (ally.id === unit.id || ally.hp >= ally.maxHp) continue;
            if (Math.abs(ally.x - dest.x) + Math.abs(ally.y - dest.y) > 3) continue;
            const missing = ally.maxHp - ally.hp;
            consider({ dest, kind: "ability", targetId: ally.id,
              score: base + Math.min(12, missing) * 1.5 + (ally.hp < ally.maxHp * 0.35 ? 8 : 0) });
          }
        } else if (c.ability === "bash") {
          for (const target of foes) {
            if (Math.abs(target.x - dest.x) + Math.abs(target.y - dest.y) !== 1) continue;
            const exp = expectedDamage(s, unit, target, dest) * 0.8;
            consider({ dest, kind: "ability", targetId: target.id,
              score: base + exp * 1.6 + 7 + TARGET_VALUE[target.cls] * focusW }); // stun is strong
          }
        } else if (c.ability === "volley" || c.ability === "fireball") {
          const [lo, hi] = c.ability === "volley" ? [2, 4] : [1, 3];
          for (const foe of foes) { // centre the blast on/near a foe
            for (const [ox, oy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const tx = foe.x + ox, ty = foe.y + oy;
              if (!inBounds(s, tx, ty)) continue;
              const d = Math.abs(tx - dest.x) + Math.abs(ty - dest.y);
              if (d < lo || d > hi || !hasLos(s, dest, { x: tx, y: ty })) continue;
              const hits = foes.filter((t) => c.ability === "volley"
                ? Math.abs(t.x - tx) + Math.abs(t.y - ty) <= 1
                : Math.abs(t.x - tx) <= 1 && Math.abs(t.y - ty) <= 1);
              const value = hits.reduce((a, t) => a + Math.min(t.hp, unit.dmg - 2) * 1.3
                + (unit.dmg - 2 >= t.hp ? 12 : 0), 0);
              consider({ dest, kind: "ability", x: tx, y: ty, score: base + value });
            }
          }
        }
      }
    }
    // move-only plan: close on objective / nearest foe, prefer cover
    let goalDist;
    if (s.missionDef.objective === "seize" && unit.side === "player") {
      const b = findBanner(s);
      goalDist = b ? Math.abs(dest.x - b.x) + Math.abs(dest.y - b.y) : 0;
    } else if (foes.length) {
      goalDist = Math.min(...foes.map((f) => Math.abs(dest.x - f.x) + Math.abs(dest.y - f.y)));
    } else goalDist = 0;
    const ideal = c.minR > 1 ? 3 : 1; // archers keep their distance
    const distPenalty = Math.abs(goalDist - ideal) * (smart ? 1.15 : 0.95);
    consider({ dest, kind: "move", score: base - distPenalty + (goalDist <= c.maxR ? 1 : 0) });
  }
  return best;
}
function findBanner(s) {
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++)
    if (s.grid[y][x] === "B") return { x, y };
  return null;
}
export function activateAI(s, unit, smart) {
  const events = [];
  let guard = 0;
  while (!s.over && unit.alive && unit.ap > 0 && guard++ < 4) {
    const plan = planActivation(s, unit, smart);
    if (!plan) break;
    const moved = plan.dest.x !== unit.x || plan.dest.y !== unit.y;
    if (moved) events.push(...applyAction(s, { type: "move", unitId: unit.id, x: plan.dest.x, y: plan.dest.y }));
    if (s.over) break;
    if (plan.kind === "attack" && !unit.attacked && unit.ap > 0)
      events.push(...applyAction(s, { type: "attack", unitId: unit.id, targetId: plan.targetId }));
    else if (plan.kind === "ability" && !unit.attacked && unit.ap > 0)
      events.push(...applyAction(s, { type: "ability", unitId: unit.id, targetId: plan.targetId, x: plan.x, y: plan.y }));
    else if (plan.kind === "move" && unit.ap > 0 && !moved) {
      // Already in position with nothing to hit: rogue dashes closer, else wait.
      const c = CLASSES[unit.cls];
      if (c.ability === "dash" && unit.cooldown === 0 && !unit.attacked) {
        events.push(...applyAction(s, { type: "ability", unitId: unit.id }));
        const plan2 = planActivation(s, unit, smart);
        if (plan2 && (plan2.dest.x !== unit.x || plan2.dest.y !== unit.y))
          events.push(...applyAction(s, { type: "move", unitId: unit.id, x: plan2.dest.x, y: plan2.dest.y }));
      }
      break;
    }
    if (plan.kind !== "move") {
      // After attacking, spend leftover AP retreating to cover if fragile.
      if (unit.ap > 0 && unit.hp < unit.maxHp * 0.45 && CLASSES[unit.cls].maxR > 1) {
        const plan2 = planActivation(s, unit, smart);
        if (plan2 && plan2.kind === "move" && (plan2.dest.x !== unit.x || plan2.dest.y !== unit.y))
          events.push(...applyAction(s, { type: "move", unitId: unit.id, x: plan2.dest.x, y: plan2.dest.y }));
      }
      break;
    }
  }
  if (unit.alive && unit.ap > 0) events.push(...applyAction(s, { type: "wait", unitId: unit.id }));
  return events;
}
// The player-side bot: same rules, smarter weights, focus fire + healing.
export function botPhase(s) {
  const events = [];
  if (s.over || s.phase !== "player") return events;
  for (const unit of alive(s, "player")) {
    if (s.over) break;
    if (unit.alive && unit.ap > 0) events.push(...activateAI(s, unit, true));
  }
  if (!s.over) {
    events.push(...applyAction(s, { type: "endTurn" }));
    events.push(...runEnemyPhase(s));
  }
  return events;
}
export function simulateBattle(seed, opts = {}) {
  const s = createBattle(seed, opts);
  let guard = 0;
  while (!s.over && guard++ < 60) botPhase(s);
  if (!s.over) { s.over = true; s.won = false; } // stalemate counts as a loss
  return { won: s.won, rounds: s.round, score: battleScore(s), kills: s.kills,
    survivors: alive(s, "player").length, state: s };
}
export function simulateMany(n, mission = 0, baseSeed = "sweep") {
  let wins = 0, rounds = 0, survivors = 0;
  for (let i = 0; i < n; i++) {
    const r = simulateBattle(baseSeed + "-" + i, { mission });
    if (r.won) wins++;
    rounds += r.rounds; survivors += r.survivors;
  }
  return { n, mission, winRate: wins / n, avgRounds: rounds / n, avgSurvivors: survivors / n };
}
export function renderText(s) {
  const lines = [];
  lines.push(`${s.missionDef.name} · round ${s.round} · ${s.phase} phase · seed ${s.seed}`);
  lines.push("   " + Array.from({ length: s.w }, (_, x) => String(x % 10)).join(" "));
  for (let y = 0; y < s.h; y++) {
    let row = String(y).padStart(2) + " ";
    for (let x = 0; x < s.w; x++) {
      const u = unitAt(s, x, y);
      row += (u ? (u.side === "player" ? CLASSES[u.cls].glyph : CLASSES[u.cls].glyph) : tileAt(s, x, y)) + " ";
    }
    lines.push(row);
  }
  for (const u of s.units) {
    const c = CLASSES[u.cls];
    lines.push(`${u.side === "player" ? "▸" : "▹"} ${c.name.padEnd(11)} HP ${String(Math.max(0, u.hp)).padStart(2)}/${u.maxHp}` +
      ` @(${u.x},${u.y}) AP${u.ap}${u.cooldown ? " cd" + u.cooldown : ""}${u.burning ? " burning" : ""}${u.alive ? "" : " FALLEN"}`);
  }
  return lines.join("\n");
}

// ---------- browser UI (procedural canvas + WebAudio, no assets) ----------
if (typeof document !== "undefined") {
  const $ = (id) => document.getElementById(id);
  const canvas = $("board"), ctx = canvas.getContext("2d");
  let campaign = null, s = null, selected = null, abilityMode = false;
  let hover = null, particles = [], floaters = [], busy = false, autoTimer = null;
  let audio = null;
  const beep = (freq, dur = 0.09, type = "square", gain = 0.04) => {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(gain, audio.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
      o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
    } catch (e) { /* sound is optional */ }
  };
  const TILE = 56;
  const visible = (u) => !s.fog || u.side === "player"
    || alive(s, "player").some((p) => dist(p, u) <= 5);
  function burst(x, y, color, n = 14) {
    for (let i = 0; i < n; i++) particles.push({
      x: x * TILE + TILE / 2, y: y * TILE + TILE / 2,
      vx: (Math.random() - 0.5) * 3.4, vy: (Math.random() - 0.7) * 3.4,
      life: 26 + Math.random() * 18, color,
    });
  }
  function handleEvents(events) {
    for (const e of events) {
      if (e.type === "hit") { burst(e.x, e.y, "#ffb347"); floaters.push({ x: e.x, y: e.y, text: "-" + e.amount, life: 40, color: "#ffd27d" }); beep(160, 0.1, "sawtooth"); }
      else if (e.type === "miss") { floaters.push({ x: e.x ?? 0, y: e.y ?? 0, text: "miss", life: 34, color: "#bbb" }); beep(90, 0.08); }
      else if (e.type === "heal") { const u = byId(s, e.to); if (u) { burst(u.x, u.y, "#7dff9a"); floaters.push({ x: u.x, y: u.y, text: "+" + e.amount, life: 40, color: "#7dff9a" }); } beep(660, 0.14, "sine"); }
      else if (e.type === "death") beep(70, 0.3, "triangle", 0.07);
      else if (e.type === "move") beep(320, 0.05, "sine", 0.02);
      else if (e.type === "aoe") { burst(e.x, e.y, "#ff6b35", 34); beep(110, 0.25, "sawtooth", 0.07); }
      else if (e.type === "end") { beep(e.won ? 880 : 140, 0.4, "triangle", 0.08); }
    }
    render();
  }
  function draw() {
    if (!s) return;
    canvas.width = s.w * TILE; canvas.height = s.h * TILE;
    const reach = selected && s.phase === "player" && !abilityMode ? reachable(s, selected) : new Map();
    const targets = selected && s.phase === "player" && !abilityMode && !selected.attacked
      ? attackTargets(s, selected).filter(visible) : [];
    const abilityTiles = selected && abilityMode ? abilityTargets(s, selected) : [];
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
      const t = tileAt(s, x, y), px = x * TILE, py = y * TILE;
      ctx.fillStyle = (x + y) % 2 ? "#2e4632" : "#35523a";
      if (t === "~") ctx.fillStyle = "#1d4e6b";
      if (t === "^") ctx.fillStyle = "#6b5a3e";
      if (t === "R") ctx.fillStyle = "#4a4a55";
      if (t === "B") ctx.fillStyle = "#7a5a1e";
      ctx.fillRect(px, py, TILE, TILE);
      ctx.strokeStyle = "rgba(0,0,0,.25)"; ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
      const seedN = hashSeed(s.seed + x + ":" + y);
      if (t === "F") for (let i = 0; i < 3; i++) {
        const tx = px + 12 + ((seedN >> (i * 5)) % 30), ty = py + 14 + ((seedN >> (i * 3 + 2)) % 26);
        ctx.fillStyle = "#173d22";
        ctx.beginPath(); ctx.moveTo(tx, ty - 12); ctx.lineTo(tx - 8, ty + 8); ctx.lineTo(tx + 8, ty + 8); ctx.fill();
        ctx.fillStyle = "#5a3d22"; ctx.fillRect(tx - 1.5, ty + 8, 3, 6);
      }
      if (t === "^") { ctx.strokeStyle = "#8a744a"; ctx.lineWidth = 3; ctx.beginPath();
        ctx.moveTo(px + 10, py + 42); ctx.lineTo(px + 28, py + 16); ctx.lineTo(px + 46, py + 42); ctx.stroke(); ctx.lineWidth = 1; }
      if (t === "R") { ctx.fillStyle = "#5d5d6b"; ctx.fillRect(px + 8, py + 30, 16, 18); ctx.fillRect(px + 30, py + 18, 14, 30);
        ctx.fillStyle = "#3c3c46"; ctx.fillRect(px + 12, py + 36, 6, 8); }
      if (t === "~") { ctx.strokeStyle = "rgba(160,220,255,.6)"; ctx.beginPath();
        for (let i = 0; i < 2; i++) { ctx.moveTo(px + 8, py + 20 + i * 16);
          ctx.quadraticCurveTo(px + 28, py + 12 + i * 16, px + 48, py + 20 + i * 16); } ctx.stroke(); }
      if (t === "B") { ctx.fillStyle = "#ffd27d"; ctx.font = "bold 26px serif"; ctx.textAlign = "center";
        ctx.fillText("⚑", px + TILE / 2, py + 38); }
      if (reach.has(key(x, y)) && !(x === selected.x && y === selected.y)) {
        ctx.fillStyle = "rgba(90,170,255,.35)"; ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
      }
      if (abilityTiles.some((a) => a.x === x && a.y === y)) {
        ctx.fillStyle = "rgba(255,190,60,.4)"; ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
      }
      if (hover && hover.x === x && hover.y === y) {
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4); ctx.lineWidth = 1;
      }
    }
    for (const u of s.units) {
      if (!u.alive || !visible(u)) continue;
      const cx = u.x * TILE + TILE / 2, cy = u.y * TILE + TILE / 2;
      ctx.fillStyle = "rgba(0,0,0,.35)";
      ctx.beginPath(); ctx.ellipse(cx, cy + 16, 17, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = u.side === "player" ? "#2f6fd0" : "#b03a2e";
      if (CLASSES[u.cls].boss) ctx.fillStyle = "#6e1423";
      ctx.beginPath(); ctx.arc(cx, cy, 19, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = selected && selected.id === u.id ? "#ffe27d" : "#101418";
      ctx.lineWidth = selected && selected.id === u.id ? 3.5 : 2; ctx.stroke(); ctx.lineWidth = 1;
      ctx.fillStyle = "#fff"; ctx.font = "bold 19px system-ui"; ctx.textAlign = "center";
      ctx.fillText(CLASSES[u.cls].glyph, cx, cy + 7);
      if (u.ap === 0 && u.side === "player" && s.phase === "player") {
        ctx.fillStyle = "rgba(0,0,0,.45)"; ctx.beginPath(); ctx.arc(cx, cy, 19, 0, Math.PI * 2); ctx.fill();
      }
      // HP bar + status pips
      ctx.fillStyle = "#101418"; ctx.fillRect(cx - 19, cy + 21, 38, 6);
      ctx.fillStyle = u.hp / u.maxHp > 0.4 ? "#57d977" : "#e74c3c";
      ctx.fillRect(cx - 18, cy + 22, 36 * Math.max(0, u.hp / u.maxHp), 4);
      ctx.font = "11px system-ui"; ctx.fillStyle = "#ffd27d";
      const pips = (u.burning ? "🔥" : "") + (u.cooldown ? "⏳" : "");
      if (pips) ctx.fillText(pips, cx, cy - 24);
      if (targets.some((t) => t.id === u.id)) {
        ctx.strokeStyle = "#ff5040"; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(cx, cy, 24, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1;
      }
    }
    particles = particles.filter((p) => p.life-- > 0);
    for (const p of particles) { p.x += p.vx; p.y += p.vy; p.vy += 0.08;
      ctx.fillStyle = p.color; ctx.globalAlpha = Math.min(1, p.life / 22); ctx.fillRect(p.x, p.y, 4, 4); }
    ctx.globalAlpha = 1;
    floaters = floaters.filter((f) => f.life-- > 0);
    ctx.font = "bold 17px system-ui"; ctx.textAlign = "center";
    for (const f of floaters) { ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x * TILE + TILE / 2, f.y * TILE + 8 - (40 - f.life) * 0.7); }
    if (particles.length || floaters.length) requestAnimationFrame(draw);
  }
  function render() {
    draw();
    const m = s.missionDef;
    const objective = m.objective === "survive" ? `Survive ${m.surviveRounds} rounds (round ${Math.min(s.round, m.surviveRounds)}/${m.surviveRounds})`
      : m.objective === "seize" ? "Seize the ⚑ banner tile or rout them"
      : m.objective === "boss" ? "Slay the Ash Warlord (W)" : "Rout all enemies";
    $("status").innerHTML = `<b>Mission ${s.mission + 1}/6 — ${m.name}</b> · Round ${s.round} · ` +
      `${s.phase === "player" ? "Your move" : s.phase === "enemy" ? "Enemy phase…" : s.won ? "🏆 Victory!" : "Defeat"}` +
      `<br>${objective} · Enemies left ${alive(s, "enemy").length} · Seed <code>${s.seed}</code>` +
      (campaign ? `<br>Campaign score ${campaign.score} · ★ ${campaign.stars} · ` +
        campaign.squad.map((h) => `${CLASSES[h.cls].name} Lv${h.level}${h.wounded ? " (wounded)" : ""}`).join(" · ") : "");
    $("log").innerHTML = s.log.slice(-14).map((l) => `<div>${l}</div>`).join("");
    $("log").scrollTop = $("log").scrollHeight;
    const u = selected && selected.alive ? selected : (hover && unitAt(s, hover.x, hover.y));
    if (u && visible(u)) {
      const c = CLASSES[u.cls], t = TERRAIN[tileAt(s, u.x, u.y)];
      $("unitCard").innerHTML = `<b>${c.name}</b> ${u.side === "player" ? "Lv" + u.level : ""} · HP ${u.hp}/${u.maxHp}` +
        ` · DMG ${u.dmg} · ARM ${c.armor} · MOV ${c.mov} · RNG ${c.minR}-${c.maxR} · AP ${u.ap}` +
        `<br>On ${t.name}${t.cover ? ` (cover -${t.cover}% to be hit)` : ""}${t.height ? " (high ground)" : ""}` +
        (c.ability ? `<br><b>${c.abilityName}</b>${u.cooldown ? ` (cooldown ${u.cooldown})` : ""}: ${c.abilityDesc}` : "") +
        (selected && u.side === "enemy" ? `<br>Hit chance for selected: <b>${hitChance(s, selected, u)}%</b>` : "");
    } else $("unitCard").innerHTML = "Click a blue hero, then a highlighted tile to move or a red-ringed enemy to attack. Hover any unit for details.";
    $("abilityBtn").disabled = !(selected && selected.alive && CLASSES[selected.cls].ability
      && !selected.attacked && selected.cooldown === 0 && selected.ap > 0 && s.phase === "player" && !busy);
    $("abilityBtn").textContent = selected && CLASSES[selected.cls].ability
      ? `✦ ${CLASSES[selected.cls].abilityName}${abilityMode ? " (pick target)" : ""}` : "✦ Ability";
    $("endBtn").disabled = s.phase !== "player" || busy || s.over;
    $("waitBtn").disabled = !(selected && selected.ap > 0 && s.phase === "player" && !busy);
    $("nextBtn").style.display = s.over && campaign && !campaign.finished ? "" : "none";
    $("nextBtn").textContent = s.won ? "▶ Next mission" : "↻ Retry mission";
  }
  function settleIfOver() {
    if (!s.over || !campaign || s.settled) return;
    s.settled = true;
    const { stars, fallen } = settleCampaign(campaign, s);
    s.log.push(s.won ? `Mission complete — ${"★".repeat(stars)}${"☆".repeat(3 - stars)}${fallen ? `, ${fallen} wounded` : ""}` : "The squad retreats to lick its wounds.");
    if (campaign.finished) s.log.push(`🏆 CAMPAIGN COMPLETE — score ${campaign.score}, ${campaign.stars} stars!`);
  }
  function afterAction(events) {
    handleEvents(events);
    if (selected && (!selected.alive || selected.ap === 0)) {
      const next = alive(s, "player").find((u) => u.ap > 0);
      selected = s.phase === "player" ? next || null : selected;
    }
    settleIfOver(); render();
  }
  function runEnemyAnimated() {
    busy = true; render();
    const step = () => {
      if (s.over || s.phase !== "enemy") { busy = false; settleIfOver(); render(); return; }
      handleEvents(enemyStep(s));
      setTimeout(step, 520);
    };
    setTimeout(step, 420);
  }
  function startBattle() {
    stopAuto();
    s = campaign ? campaignBattle(campaign) : createBattle($("seedInput").value || dailySeed(),
      { mission: parseInt($("missionSel").value, 10) || 0, fog: $("fogChk").checked });
    s.fog = $("fogChk").checked;
    selected = alive(s, "player")[0] || null; abilityMode = false; busy = false;
    location.hash = `seed=${encodeURIComponent(s.seed)}&mission=${s.mission}${s.fog ? "&fog=1" : ""}`;
    render();
  }
  function stopAuto() { if (autoTimer) { clearInterval(autoTimer); autoTimer = null; $("autoBtn").textContent = "🤖 Bot autoplay"; } }
  canvas.addEventListener("mousemove", (ev) => {
    const r = canvas.getBoundingClientRect();
    hover = { x: Math.floor((ev.clientX - r.left) * canvas.width / r.width / TILE),
              y: Math.floor((ev.clientY - r.top) * canvas.height / r.height / TILE) };
    render();
  });
  canvas.addEventListener("click", (ev) => {
    if (busy || s.over || s.phase !== "player") return;
    const r = canvas.getBoundingClientRect();
    const x = Math.floor((ev.clientX - r.left) * canvas.width / r.width / TILE);
    const y = Math.floor((ev.clientY - r.top) * canvas.height / r.height / TILE);
    if (!inBounds(s, x, y)) return;
    const clicked = unitAt(s, x, y);
    if (abilityMode && selected) {
      const events = applyAction(s, { type: "ability", unitId: selected.id,
        targetId: clicked ? clicked.id : undefined, x, y });
      if (events.length) { abilityMode = false; afterAction(events); return; }
      abilityMode = false; render(); return;
    }
    if (clicked && clicked.side === "player") { selected = clicked; beep(520, 0.05, "sine", 0.02); render(); return; }
    if (!selected || selected.ap < 1) return;
    if (clicked && clicked.side === "enemy" && visible(clicked) && !selected.attacked) {
      afterAction(applyAction(s, { type: "attack", unitId: selected.id, targetId: clicked.id }));
      return;
    }
    afterAction(applyAction(s, { type: "move", unitId: selected.id, x, y }));
  });
  $("endBtn").onclick = () => { if (!busy) { handleEvents(applyAction(s, { type: "endTurn" })); runEnemyAnimated(); } };
  $("waitBtn").onclick = () => selected && afterAction(applyAction(s, { type: "wait", unitId: selected.id }));
  $("abilityBtn").onclick = () => {
    if (!selected) return;
    if (CLASSES[selected.cls].ability === "dash") afterAction(applyAction(s, { type: "ability", unitId: selected.id }));
    else { abilityMode = !abilityMode; render(); }
  };
  $("autoBtn").onclick = () => {
    if (autoTimer) { stopAuto(); return; }
    $("autoBtn").textContent = "⏸ Stop bot";
    autoTimer = setInterval(() => {
      if (s.over) { stopAuto(); settleIfOver(); render(); return; }
      handleEvents(botPhase(s)); settleIfOver(); render();
    }, 750);
  };
  $("newBtn").onclick = () => { campaign = createCampaign($("seedInput").value || dailySeed()); startBattle(); };
  $("skirmishBtn").onclick = () => { campaign = null; startBattle(); };
  $("dailyBtn").onclick = () => { $("seedInput").value = dailySeed(); campaign = createCampaign(dailySeed()); startBattle(); };
  $("nextBtn").onclick = () => { if (campaign && !s.won) campaign.mission = s.mission; startBattle(); };
  $("shareBtn").onclick = async () => {
    try { await navigator.clipboard.writeText(location.href); $("shareBtn").textContent = "✓ Link copied"; }
    catch (e) { $("shareBtn").textContent = location.href; }
    setTimeout(() => { $("shareBtn").textContent = "🔗 Share seed"; }, 2200);
  };
  $("fogChk").onchange = () => { s.fog = $("fogChk").checked; render(); };
  document.addEventListener("keydown", (ev) => {
    if (ev.target.tagName === "INPUT" || ev.target.tagName === "SELECT") return;
    if (ev.key === "e" || ev.key === "E") $("endBtn").click();
    else if (ev.key === "a" || ev.key === "A") $("abilityBtn").click();
    else if (ev.key === " ") { ev.preventDefault(); $("waitBtn").click(); }
    else if (ev.key === "Escape") { abilityMode = false; render(); }
    else if (ev.key === "Tab") { ev.preventDefault();
      const ready = alive(s, "player").filter((u) => u.ap > 0);
      if (ready.length) { const i = ready.indexOf(selected); selected = ready[(i + 1) % ready.length]; render(); } }
  });
  // Boot from shareable hash (#seed=…&mission=…&fog=1), else today's daily campaign.
  const params = new URLSearchParams(location.hash.slice(1));
  $("seedInput").value = params.get("seed") || dailySeed();
  $("missionSel").value = params.get("mission") || "0";
  $("fogChk").checked = params.get("fog") === "1";
  campaign = createCampaign($("seedInput").value);
  campaign.mission = Math.max(0, Math.min(5, parseInt($("missionSel").value, 10) || 0));
  startBattle();
}
