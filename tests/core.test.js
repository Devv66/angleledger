import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  consistentEvents,
  counterNotes,
  distinctValues,
  filterEvents,
  median,
  normalizeEvent,
  parseCsv,
  parseJsonEvents,
  reportMarkdown,
  summarize,
  teamRounds,
} from "../core.js";
import { SAMPLE_EVENTS } from "../sample-data.js";

function event(overrides = {}) {
  return {
    matchId: "m1",
    map: "Harborline",
    side: "defense",
    round: 5,
    team: "Northline",
    player: "kestrel",
    agent: "Duelist",
    weapon: "Operator",
    zone: "A main",
    x: 20,
    y: 20,
    teamEconomy: 30000,
    firstBlood: "win",
    died: false,
    roundWon: true,
    peekSecond: 8,
    ...overrides,
  };
}

test("normalizeEvent accepts a valid row and coerces types", () => {
  const e = normalizeEvent(event({ round: "7", x: "25", died: "true" }));
  assert.equal(e.round, 7);
  assert.equal(e.x, 25);
  assert.equal(e.died, true);
});

test("normalizeEvent rejects bad side, weapon and coordinates", () => {
  assert.equal(normalizeEvent(event({ side: "middle" })), null);
  assert.equal(normalizeEvent(event({ weapon: "Railgun" })), null);
  assert.equal(normalizeEvent(event({ x: 140 })), null);
  assert.equal(normalizeEvent(event({ teamEconomy: -5 })), null);
  assert.equal(normalizeEvent(null), null);
});

test("parseCsv reads rows and counts rejected rows", () => {
  const csv = [
    "matchId,map,side,round,team,player,agent,weapon,zone,x,y,teamEconomy,firstBlood,died,roundWon,peekSecond",
    "m1,Harborline,defense,5,Northline,kestrel,Duelist,Operator,A main,20,20,30000,win,false,true,8",
    "m1,Harborline,defense,5,Northline,marlow,Sentinel,Rifle,A site,15,15,30000,none,true,true,",
    "broken,row",
  ].join("\n");
  const { events, rejected } = parseCsv(csv);
  assert.equal(events.length, 2);
  assert.equal(rejected, 1);
  assert.equal(events[1].peekSecond, null);
});

test("parseCsv handles quoted cells with commas", () => {
  const csv = [
    "matchId,map,side,round,team,player,agent,weapon,zone,x,y,teamEconomy,firstBlood,died,roundWon,peekSecond",
    'm1,Harborline,attack,3,"Team, Inc",kestrel,Duelist,Rifle,Mid,50,50,20000,none,false,false,',
  ].join("\n");
  const { events } = parseCsv(csv);
  assert.equal(events.length, 1);
  assert.equal(events[0].team, "Team, Inc");
});

test("parseJsonEvents accepts arrays and rejects invalid JSON", () => {
  assert.equal(parseJsonEvents(JSON.stringify([event()])).events.length, 1);
  assert.equal(parseJsonEvents(JSON.stringify({ events: [event()] })).events.length, 1);
  assert.ok(parseJsonEvents("not json").error);
  assert.ok(parseJsonEvents(JSON.stringify({ rows: [] })).error);
});

test("filterEvents and distinctValues", () => {
  const events = [
    event(),
    event({ team: "Vantage Five", player: "oriel", map: "Foundry", side: "attack" }),
  ];
  assert.equal(filterEvents(events, { team: "Northline" }).length, 1);
  assert.equal(filterEvents(events, { side: "attack" }).length, 1);
  assert.deepEqual(distinctValues(events, "team"), ["Northline", "Vantage Five"]);
});

test("teamRounds counts a five-player round once", () => {
  const events = ["a", "b", "c", "d", "e"].map((player, i) =>
    event({ player, weapon: i === 0 ? "Operator" : "Rifle" })
  );
  const rounds = teamRounds(events);
  assert.equal(rounds.length, 1);
  assert.deepEqual(rounds[0].operatorHolders, ["a"]);
});

test("summarize computes buy rate and win rates per team-round", () => {
  const events = [
    event({ round: 5, roundWon: true }),
    event({ round: 6, weapon: "Rifle", player: "marlow", roundWon: false }),
    event({ round: 7, roundWon: true }),
    event({ round: 8, weapon: "Rifle", player: "marlow", roundWon: true }),
  ];
  const s = summarize(events);
  assert.equal(s.teamRoundCount, 4);
  assert.equal(s.opBuyRate, 0.5);
  assert.equal(s.winRateWithOp, 1);
  assert.equal(s.winRateWithoutOp, 0.5);
});

test("summarize economy bands separate force buys from full buys", () => {
  const events = [
    event({ round: 5, teamEconomy: 14000 }),
    event({ round: 6, teamEconomy: 14000, weapon: "Rifle", player: "marlow" }),
    event({ round: 7, teamEconomy: 31000 }),
  ];
  const s = summarize(events);
  const force = s.economy.find((b) => b.id === "force");
  const full = s.economy.find((b) => b.id === "full");
  assert.equal(force.buyRate, 0.5);
  assert.equal(full.buyRate, 1);
});

test("summarize holder share, first blood and survival", () => {
  const events = [
    event({ round: 5, firstBlood: "win", died: false }),
    event({ round: 6, firstBlood: "loss", died: true }),
    event({ round: 7, player: "marlow", agent: "Sentinel", firstBlood: "none", died: false }),
  ];
  const s = summarize(events);
  const kestrel = s.byPlayer.find((p) => p.player === "kestrel");
  assert.equal(kestrel.opRounds, 2);
  assert.equal(kestrel.firstBloodRate, 0.5);
  assert.equal(kestrel.survivalRate, 0.5);
  assert.ok(Math.abs(kestrel.share - 2 / 3) < 1e-9);
});

test("summarize zone depth groups forward and deep setups", () => {
  const events = [
    event({ round: 5, zone: "A main" }),
    event({ round: 6, zone: "Mid doors" }),
    event({ round: 7, zone: "A site" }),
    event({ round: 8, zone: "Unknown corner" }),
  ];
  const s = summarize(events);
  assert.equal(s.depth.find((d) => d.id === "forward").count, 2);
  assert.equal(s.depth.find((d) => d.id === "deep").count, 1);
  assert.equal(s.depth.find((d) => d.id === "mid").count, 1);
});

test("summarize timing buckets use peek second", () => {
  const events = [
    event({ round: 5, peekSecond: 5 }),
    event({ round: 6, peekSecond: 20 }),
    event({ round: 7, peekSecond: null }),
  ];
  const s = summarize(events);
  assert.equal(s.timing[0].contacts, 1);
  assert.equal(s.timing[1].contacts, 1);
});

test("summarize counts Operator handoffs between consecutive rounds", () => {
  const events = [
    event({ round: 5, player: "kestrel" }),
    event({ round: 6, player: "marlow", agent: "Sentinel" }),
    event({ round: 7, player: "marlow", agent: "Sentinel" }),
  ];
  const s = summarize(events);
  assert.equal(s.comparablePairs, 2);
  assert.equal(s.handoffs, 1);
  assert.equal(s.handoffRate, 0.5);
});

test("median handles odd, even and empty input", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([1, 2, 3, 4]), 2.5);
  assert.equal(median([]), null);
});

test("counterNotes abstains on a small sample", () => {
  const s = summarize([event(), event({ round: 6 })]);
  const notes = counterNotes(s);
  assert.equal(notes.length, 1);
  assert.equal(notes[0].level, "insufficient");
});

test("counterNotes flags a dominant holder with sample size", () => {
  const events = [];
  for (let round = 1; round <= 20; round += 1) {
    events.push(event({ round, player: round <= 16 ? "kestrel" : "marlow" }));
  }
  const notes = counterNotes(summarize(events));
  assert.ok(notes.some((n) => n.text.includes("kestrel") && n.text.includes("16 of 20")));
});

test("reportMarkdown contains scope, tables and notes", () => {
  const s = summarize(SAMPLE_EVENTS.filter((e) => e.team === "Northline"));
  const md = reportMarkdown(s, counterNotes(s), { team: "Northline" });
  assert.ok(md.includes("Team: Northline"));
  assert.ok(md.includes("## Holders"));
  assert.ok(md.includes("## Counter-strat notes"));
});

test("bundled sample data is valid and internally consistent", () => {
  assert.ok(SAMPLE_EVENTS.length > 1000);
  for (const row of SAMPLE_EVENTS) {
    assert.ok(normalizeEvent(row), `invalid sample row: ${JSON.stringify(row)}`);
  }
  const s = summarize(SAMPLE_EVENTS);
  assert.equal(s.teamRoundCount, 288);
  assert.ok(s.opBuyRate > 0.2 && s.opBuyRate < 0.8);
});

test("sample data shows the two designed team tendencies", () => {
  const northline = summarize(SAMPLE_EVENTS.filter((e) => e.team === "Northline"));
  const vantage = summarize(SAMPLE_EVENTS.filter((e) => e.team === "Vantage Five"));
  const nForward = northline.depth.find((d) => d.id === "forward").share;
  const vForward = vantage.depth.find((d) => d.id === "forward").share;
  assert.ok(nForward > vForward, "Northline should set up further forward");
  const nForce = northline.economy.find((b) => b.id === "force").buyRate;
  const vForce = vantage.economy.find((b) => b.id === "force").buyRate;
  assert.ok(nForce > vForce, "Northline should force the Operator more often");
});

// Regression tests for the 21 December 2026 audit findings.

test("handoff pairs are grouped by match and team, not interleaved", () => {
  // All-teams view: the two teams' rounds interleave by round number.
  // Northline: kestrel -> marlow -> marlow (2 pairs, 1 handoff).
  // Vantage Five: oriel -> oriel -> pavel (2 pairs, 1 handoff).
  const vantage = { team: "Vantage Five", side: "attack", roundWon: false };
  const events = [
    event({ round: 1, player: "kestrel" }),
    event({ round: 1, player: "oriel", ...vantage }),
    event({ round: 2, player: "marlow" }),
    event({ round: 2, player: "oriel", ...vantage }),
    event({ round: 3, player: "marlow" }),
    event({ round: 3, player: "pavel", ...vantage }),
  ];
  const s = summarize(events);
  assert.equal(s.comparablePairs, 4);
  assert.equal(s.handoffs, 2);
  assert.equal(s.handoffRate, 0.5);
});

test("handoff pairs never cross match boundaries", () => {
  const events = [
    event({ matchId: "m1", round: 24, player: "kestrel" }),
    event({ matchId: "m2", round: 1, player: "marlow" }),
    event({ matchId: "m2", round: 2, player: "marlow" }),
  ];
  const s = summarize(events);
  assert.equal(s.comparablePairs, 1);
  assert.equal(s.handoffs, 0);
});

test("normalizeEvent rejects a missing or empty matchId", () => {
  const missing = event();
  delete missing.matchId;
  assert.equal(normalizeEvent(missing), null);
  assert.equal(normalizeEvent(event({ matchId: "" })), null);
  assert.equal(normalizeEvent(event({ matchId: "   " })), null);
  assert.equal(normalizeEvent(event({ matchId: null })), null);
  assert.equal(normalizeEvent(event({ matchId: " m9 " })).matchId, "m9");
});

test("imports without matchId are rejected and counted", () => {
  const csv = [
    "map,side,round,team,player,agent,weapon,zone,x,y,teamEconomy,firstBlood,died,roundWon,peekSecond",
    "Harborline,defense,5,Northline,kestrel,Duelist,Operator,A main,20,20,30000,win,false,true,8",
  ].join("\n");
  const fromCsv = parseCsv(csv);
  assert.equal(fromCsv.events.length, 0);
  assert.equal(fromCsv.rejected, 1);

  const row = event();
  delete row.matchId;
  const fromJson = parseJsonEvents(JSON.stringify([row, event({ round: 6 })]));
  assert.equal(fromJson.events.length, 1);
  assert.equal(fromJson.rejected, 1);
});

test("inconsistent team-round rows are rejected as a whole group", () => {
  const rows = [
    // Round 5: rows disagree on economy, side and roundWon.
    event({ round: 5, player: "kestrel" }),
    event({ round: 5, player: "marlow", weapon: "Rifle", teamEconomy: 5000, side: "attack", roundWon: false }),
    // Round 6: consistent, must survive.
    event({ round: 6, player: "kestrel" }),
    event({ round: 6, player: "marlow", weapon: "Rifle" }),
  ];
  const checked = consistentEvents(rows);
  assert.equal(checked.events.length, 2);
  assert.equal(checked.rejected, 2);
  assert.equal(checked.rejectedTeamRounds, 1);

  const imported = parseJsonEvents(JSON.stringify(rows));
  assert.equal(imported.events.length, 2);
  assert.equal(imported.rejected, 2);
});

test("each shared team-round field is validated on its own", () => {
  for (const conflict of [
    { map: "Foundry" },
    { side: "attack" },
    { teamEconomy: 12345 },
    { roundWon: false },
  ]) {
    const rows = [
      event({ round: 5, player: "kestrel" }),
      event({ round: 5, player: "marlow", weapon: "Rifle", ...conflict }),
    ];
    assert.equal(consistentEvents(rows).events.length, 0, JSON.stringify(conflict));
  }
});

test("summarize excludes inconsistent team-rounds from every figure", () => {
  const events = [
    event({ round: 5, player: "kestrel" }),
    event({ round: 5, player: "marlow", weapon: "Rifle", teamEconomy: 5000 }),
    event({ round: 6, player: "kestrel" }),
  ];
  const s = summarize(events);
  assert.equal(s.teamRoundCount, 1);
  assert.equal(s.eventCount, 1);
  assert.equal(s.opEventCount, 1);
  assert.equal(teamRounds(events).length, 1);
});

test("app rendering never parses imported values as HTML", () => {
  // Imported player/team/zone names are untrusted. The render path must
  // build DOM nodes and assign text, so a name like the one below stays
  // inert text instead of becoming markup.
  const source = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  assert.ok(!source.includes("innerHTML"), "app.js must not use innerHTML");
  assert.ok(!source.includes("outerHTML"), "app.js must not use outerHTML");
  assert.ok(!source.includes("insertAdjacentHTML"), "app.js must not use insertAdjacentHTML");
  assert.ok(source.includes("textContent"), "app.js should render via textContent");
  assert.ok(source.includes("createElementNS"), "SVG should be built with DOM nodes");

  const hostile = '<img src=x onerror="alert(1)">';
  const imported = parseJsonEvents(JSON.stringify([event({ player: hostile })]));
  assert.equal(imported.events[0].player, hostile);
  const notes = counterNotes(summarize(
    Array.from({ length: 20 }, (_, i) => event({ round: i + 1, player: hostile }))
  ));
  assert.ok(notes.some((n) => n.text.includes(hostile)), "name is data, rendered as text");
});
