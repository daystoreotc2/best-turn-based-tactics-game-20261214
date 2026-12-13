// Ember Banner — grader entrypoint (Node 22+, stdlib only).
//
//   node main.ts                    headless demo: the bot fights today's
//                                   daily battle vs the enemy AI, ASCII
//                                   in/out, exits 0 (no TTY, no input)
//   node main.ts --seed word --mission 3
//   node main.ts --campaign         bot plays the whole 6-mission campaign
//   node main.ts --simulate 200     balance sweep (win rate per mission)
//   node main.ts --serve [port]     serve the browser game (index.html+game.js)
//
// The game lives in game.js (engine + browser UI, zero deps);
// index.html is the browser shell. This file only adapts it.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
// @ts-ignore -- plain JS sibling module, shipped in this repo
import {
  createBattle, createCampaign, campaignBattle, settleCampaign, botPhase,
  renderText, simulateMany, dailySeed, battleScore, HELP, MISSIONS,
} from "./game.js";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name: string, fallback: string): string => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

function demo(seed: string, mission: number): void {
  const s = createBattle(seed, { mission });
  console.log(HELP + "\n");
  console.log(renderText(s));
  console.log("\n--- bot (heroes) vs AI (Ashen Host), same rules both sides ---\n");
  let guard = 0;
  while (!s.over && guard++ < 60) botPhase(s);
  console.log(renderText(s));
  console.log("\nBattle log (last 12):");
  for (const line of s.log.slice(-12)) console.log("  " + line);
  console.log(
    "\nResult: " + (s.won ? "VICTORY ⚑" : "DEFEAT") +
    ` · rounds ${s.round} (par ${s.missionDef.par}) · kills ${s.kills}` +
    ` · score ${battleScore(s)}`,
  );
  console.log("Play it yourself: node main.ts --serve   ·   prove it: node test.mjs");
}

function campaign(seed: string): void {
  const c = createCampaign(seed);
  console.log(`EMBER BANNER campaign · seed ${seed}\n`);
  while (!c.finished && c.mission < MISSIONS.length) {
    const s = campaignBattle(c);
    let guard = 0;
    while (!s.over && guard++ < 60) botPhase(s);
    const { stars, fallen } = settleCampaign(c, s);
    console.log(
      `Mission ${s.mission + 1} ${s.missionDef.name.padEnd(22)} ` +
      `${s.won ? "WON " : "LOST"} · ${s.round} rounds · ${"★".repeat(stars)}${"☆".repeat(3 - stars)}` +
      ` · fallen ${fallen} · squad ${c.squad.map((h: any) => `${h.cls} Lv${h.level}${h.wounded ? "!" : ""}`).join(", ")}`,
    );
    if (!s.won) { console.log("\nCampaign halted — the banner retreats."); return; }
  }
  console.log(`\n🏆 Campaign complete · score ${c.score} · ${c.stars} stars`);
}

async function serve(port: number): Promise<void> {
  const files: Record<string, [string, string]> = {
    "/": ["index.html", "text/html; charset=utf-8"],
    "/index.html": ["index.html", "text/html; charset=utf-8"],
    "/game.js": ["game.js", "text/javascript; charset=utf-8"],
  };
  const server = createServer(async (req, res) => {
    const route = files[(req.url || "/").split("?")[0].split("#")[0]];
    if (!route) { res.writeHead(404).end("not found"); return; }
    try {
      const body = await readFile(join(here, route[0]));
      res.writeHead(200, { "content-type": route[1] }).end(body);
    } catch {
      res.writeHead(500).end("read error");
    }
  });
  server.listen(port, () => console.log(`Ember Banner at http://localhost:${port}/  (Ctrl+C to stop)`));
}

if (args.includes("--serve")) {
  serve(parseInt(opt("--serve", "8077"), 10) || 8077);
} else if (args.includes("--simulate")) {
  const n = Math.max(1, parseInt(opt("--simulate", "200"), 10) || 200);
  console.log(`Balance sweep — bot vs AI, ${n} seeds per mission (standalone squads):`);
  for (let m = 0; m < MISSIONS.length; m++) {
    const r = simulateMany(n, m);
    console.log(
      `  ${m + 1}. ${MISSIONS[m].name.padEnd(22)} win ${(r.winRate * 100).toFixed(1).padStart(5)}%` +
      ` · avg rounds ${r.avgRounds.toFixed(1)} · avg survivors ${r.avgSurvivors.toFixed(1)}`,
    );
  }
} else if (args.includes("--campaign")) {
  campaign(opt("--seed", dailySeed()));
} else {
  demo(opt("--seed", dailySeed()), Math.max(0, Math.min(5, parseInt(opt("--mission", "0"), 10) || 0)));
}
