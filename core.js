// AngleLedger core analytics.
// Pure functions only: no DOM access, so the same code runs in the browser
// and under node --test.
//
// Event schema (one row per player per round):
// {
//   matchId, map, side ("attack" | "defense"), round, team, player, agent,
//   weapon ("Operator" | "Rifle" | "Other" | "None"),
//   zone, x (0-100), y (0-100), teamEconomy (credits, team total),
//   firstBlood ("win" | "loss" | "none"), died (bool), roundWon (bool),
//   peekSecond (seconds into the round of first contact, or null)
// }

export const ECONOMY_BANDS = [
  { id: "eco", label: "Eco (< 10000)", min: 0, max: 9999 },
  { id: "force", label: "Force (10000-18999)", min: 10000, max: 18999 },
  { id: "bonus", label: "Bonus (19000-26999)", min: 19000, max: 26999 },
  { id: "full", label: "Full buy (27000+)", min: 27000, max: Infinity },
];

export const TIMING_BUCKETS = [
  { id: "0-10", label: "0:00-0:10", min: 0, max: 10 },
  { id: "10-25", label: "0:10-0:25", min: 10, max: 25 },
  { id: "25-45", label: "0:25-0:45", min: 25, max: 45 },
  { id: "45-75", label: "0:45-1:15", min: 45, max: 75 },
  { id: "75+", label: "1:15+", min: 75, max: Infinity },
];

// Zones are grouped by how far forward the Operator sets up.
export const ZONE_DEPTH = {
  "A main": "forward",
  "B main": "forward",
  "Mid doors": "forward",
  "A link": "mid",
  "B link": "mid",
  "Mid": "mid",
  "A site": "deep",
  "B site": "deep",
  "Back site": "deep",
};

const WEAPONS = ["Operator", "Rifle", "Other", "None"];
const SIDES = ["attack", "defense"];
const FIRST_BLOOD = ["win", "loss", "none"];

function toNumber(value, fallback = null) {
  if (value === null || value === undefined || value === "") return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function toBool(value) {
  if (typeof value === "boolean") return value;
  const s = String(value).trim().toLowerCase();
  return s === "true" || s === "1" || s === "yes";
}

// Returns a normalized event, or null when the row cannot be trusted.
export function normalizeEvent(raw) {
  if (!raw || typeof raw !== "object") return null;
  const side = String(raw.side || "").trim().toLowerCase();
  const weaponRaw = String(raw.weapon || "").trim();
  const weapon = WEAPONS.find((w) => w.toLowerCase() === weaponRaw.toLowerCase());
  const firstBlood = String(raw.firstBlood || "none").trim().toLowerCase();
  const round = toNumber(raw.round);
  const x = toNumber(raw.x);
  const y = toNumber(raw.y);
  const teamEconomy = toNumber(raw.teamEconomy);

  if (!SIDES.includes(side)) return null;
  if (!weapon) return null;
  if (!FIRST_BLOOD.includes(firstBlood)) return null;
  if (round === null || round < 1) return null;
  if (x === null || x < 0 || x > 100) return null;
  if (y === null || y < 0 || y > 100) return null;
  if (teamEconomy === null || teamEconomy < 0) return null;
  if (!raw.team || !raw.player || !raw.map) return null;
  // matchId is required. Inventing a default would merge separate matches
  // that happen to share round numbers, so a missing id rejects the row.
  if (raw.matchId === null || raw.matchId === undefined) return null;
  const matchId = String(raw.matchId).trim();
  if (matchId === "") return null;

  const peekSecond = toNumber(raw.peekSecond);
  return {
    matchId,
    map: String(raw.map),
    side,
    round,
    team: String(raw.team),
    player: String(raw.player),
    agent: String(raw.agent || "Unknown"),
    weapon,
    zone: String(raw.zone || "Mid"),
    x,
    y,
    teamEconomy,
    firstBlood,
    died: toBool(raw.died),
    roundWon: toBool(raw.roundWon),
    peekSecond: peekSecond !== null && peekSecond >= 0 ? peekSecond : null,
  };
}

// Rows that describe the same team-round (same match, round and team) must
// agree on the shared facts: map, side, team economy and whether the round
// was won. When they disagree there is no way to know which row is right,
// so the whole team-round is rejected rather than silently keeping the
// first row's values.
export function consistentEvents(events) {
  const groups = new Map();
  for (const e of events) {
    const key = [e.matchId, e.round, e.team].join("|");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(e);
  }
  const kept = [];
  let rejected = 0;
  let rejectedTeamRounds = 0;
  for (const group of groups.values()) {
    const first = group[0];
    const consistent = group.every(
      (e) =>
        e.map === first.map &&
        e.side === first.side &&
        e.teamEconomy === first.teamEconomy &&
        e.roundWon === first.roundWon
    );
    if (consistent) kept.push(...group);
    else {
      rejected += group.length;
      rejectedTeamRounds += 1;
    }
  }
  return { events: kept, rejected, rejectedTeamRounds };
}

export function parseCsv(text) {
  const lines = String(text).split(/\r?\n/).filter((l) => l.trim() !== "");
  if (lines.length < 2) return { events: [], rejected: 0 };
  const headers = splitCsvLine(lines[0]).map((h) => h.trim());
  const events = [];
  let rejected = 0;
  for (const line of lines.slice(1)) {
    const cells = splitCsvLine(line);
    const raw = {};
    headers.forEach((h, i) => { raw[h] = cells[i]; });
    const event = normalizeEvent(raw);
    if (event) events.push(event);
    else rejected += 1;
  }
  const checked = consistentEvents(events);
  return { events: checked.events, rejected: rejected + checked.rejected };
}

function splitCsvLine(line) {
  const cells = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') { current += '"'; i += 1; }
      else inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      cells.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells;
}

export function parseJsonEvents(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { events: [], rejected: 0, error: "File is not valid JSON." };
  }
  const rows = Array.isArray(parsed) ? parsed : parsed.events;
  if (!Array.isArray(rows)) {
    return { events: [], rejected: 0, error: "JSON must be an array of events or an object with an events array." };
  }
  const events = [];
  let rejected = 0;
  for (const row of rows) {
    const event = normalizeEvent(row);
    if (event) events.push(event);
    else rejected += 1;
  }
  const checked = consistentEvents(events);
  return { events: checked.events, rejected: rejected + checked.rejected };
}

export function filterEvents(events, filters = {}) {
  return events.filter((e) => {
    if (filters.team && e.team !== filters.team) return false;
    if (filters.map && e.map !== filters.map) return false;
    if (filters.side && e.side !== filters.side) return false;
    if (filters.player && e.player !== filters.player) return false;
    return true;
  });
}

export function distinctValues(events, key) {
  return [...new Set(events.map((e) => e[key]))].sort();
}

function rate(numerator, denominator) {
  return denominator > 0 ? numerator / denominator : null;
}

// A team-round is one team in one round of one match. Operator buy rate is
// measured per team-round, not per player row, so a five-player round counts
// once.
export function teamRounds(events) {
  const byKey = new Map();
  for (const e of consistentEvents(events).events) {
    const key = [e.matchId, e.map, e.round, e.team].join("|");
    if (!byKey.has(key)) {
      byKey.set(key, {
        matchId: e.matchId,
        map: e.map,
        round: e.round,
        team: e.team,
        side: e.side,
        teamEconomy: e.teamEconomy,
        roundWon: e.roundWon,
        operatorHolders: [],
      });
    }
    if (e.weapon === "Operator") byKey.get(key).operatorHolders.push(e.player);
  }
  return [...byKey.values()];
}

export function summarize(inputEvents) {
  // Inconsistent team-rounds are excluded from every figure below, not
  // just the team-round table, so no statistic silently uses disputed data.
  const events = consistentEvents(inputEvents).events;
  const rounds = teamRounds(events);
  const opEvents = events.filter((e) => e.weapon === "Operator");
  const roundsWithOp = rounds.filter((r) => r.operatorHolders.length > 0);
  const roundsWithoutOp = rounds.filter((r) => r.operatorHolders.length === 0);

  const economy = ECONOMY_BANDS.map((band) => {
    const inBand = rounds.filter(
      (r) => r.teamEconomy >= band.min && r.teamEconomy <= band.max
    );
    const withOp = inBand.filter((r) => r.operatorHolders.length > 0);
    return {
      id: band.id,
      label: band.label,
      rounds: inBand.length,
      opRounds: withOp.length,
      buyRate: rate(withOp.length, inBand.length),
    };
  });

  const byPlayerMap = new Map();
  for (const e of opEvents) {
    if (!byPlayerMap.has(e.player)) {
      byPlayerMap.set(e.player, {
        player: e.player,
        agent: e.agent,
        opRounds: 0,
        firstBloodWins: 0,
        firstBloodLosses: 0,
        deaths: 0,
        roundWins: 0,
        peekSeconds: [],
      });
    }
    const p = byPlayerMap.get(e.player);
    p.opRounds += 1;
    if (e.firstBlood === "win") p.firstBloodWins += 1;
    if (e.firstBlood === "loss") p.firstBloodLosses += 1;
    if (e.died) p.deaths += 1;
    if (e.roundWon) p.roundWins += 1;
    if (e.peekSecond !== null) p.peekSeconds.push(e.peekSecond);
  }
  const byPlayer = [...byPlayerMap.values()]
    .map((p) => ({
      ...p,
      share: rate(p.opRounds, opEvents.length),
      firstBloodRate: rate(p.firstBloodWins, p.firstBloodWins + p.firstBloodLosses),
      survivalRate: rate(p.opRounds - p.deaths, p.opRounds),
      roundWinRate: rate(p.roundWins, p.opRounds),
      medianPeekSecond: median(p.peekSeconds),
    }))
    .sort((a, b) => b.opRounds - a.opRounds);

  const byZoneMap = new Map();
  for (const e of opEvents) {
    if (!byZoneMap.has(e.zone)) {
      byZoneMap.set(e.zone, { zone: e.zone, depth: ZONE_DEPTH[e.zone] || "mid", count: 0, firstBloodWins: 0, deaths: 0, roundWins: 0 });
    }
    const z = byZoneMap.get(e.zone);
    z.count += 1;
    if (e.firstBlood === "win") z.firstBloodWins += 1;
    if (e.died) z.deaths += 1;
    if (e.roundWon) z.roundWins += 1;
  }
  const byZone = [...byZoneMap.values()]
    .map((z) => ({
      ...z,
      share: rate(z.count, opEvents.length),
      firstBloodRate: rate(z.firstBloodWins, z.count),
      deathRate: rate(z.deaths, z.count),
      roundWinRate: rate(z.roundWins, z.count),
    }))
    .sort((a, b) => b.count - a.count);

  const depthCounts = { forward: 0, mid: 0, deep: 0 };
  for (const e of opEvents) depthCounts[ZONE_DEPTH[e.zone] || "mid"] += 1;
  const depth = Object.entries(depthCounts).map(([id, count]) => ({
    id,
    count,
    share: rate(count, opEvents.length),
  }));

  const timing = TIMING_BUCKETS.map((bucket) => {
    const inBucket = opEvents.filter(
      (e) => e.peekSecond !== null && e.peekSecond >= bucket.min && e.peekSecond < bucket.max
    );
    return {
      id: bucket.id,
      label: bucket.label,
      contacts: inBucket.length,
      firstBloodWins: inBucket.filter((e) => e.firstBlood === "win").length,
      deaths: inBucket.filter((e) => e.died).length,
    };
  });

  const sideSplit = SIDES.map((side) => {
    const sideRounds = rounds.filter((r) => r.side === side);
    const withOp = sideRounds.filter((r) => r.operatorHolders.length > 0);
    return {
      side,
      rounds: sideRounds.length,
      opRounds: withOp.length,
      buyRate: rate(withOp.length, sideRounds.length),
    };
  });

  // How often the Operator changes hands between consecutive rounds.
  // Rounds are grouped by match and team first: in an all-teams view the
  // two teams' rounds interleave (round 1 Northline, round 1 Vantage,
  // round 2 Northline...), so sorting everything together would compare
  // rounds that are not consecutive for either team.
  const roundsByMatchTeam = new Map();
  for (const r of rounds) {
    const key = [r.matchId, r.team].join("|");
    if (!roundsByMatchTeam.has(key)) roundsByMatchTeam.set(key, []);
    roundsByMatchTeam.get(key).push(r);
  }
  let handoffs = 0;
  let comparablePairs = 0;
  for (const teamRoundList of roundsByMatchTeam.values()) {
    const sortedRounds = [...teamRoundList].sort((a, b) => a.round - b.round);
    for (let i = 1; i < sortedRounds.length; i += 1) {
      const prev = sortedRounds[i - 1];
      const curr = sortedRounds[i];
      if (prev.operatorHolders.length === 0 || curr.operatorHolders.length === 0) continue;
      comparablePairs += 1;
      if (prev.operatorHolders[0] !== curr.operatorHolders[0]) handoffs += 1;
    }
  }

  return {
    eventCount: events.length,
    teamRoundCount: rounds.length,
    opEventCount: opEvents.length,
    opBuyRate: rate(roundsWithOp.length, rounds.length),
    winRateWithOp: rate(roundsWithOp.filter((r) => r.roundWon).length, roundsWithOp.length),
    winRateWithoutOp: rate(roundsWithoutOp.filter((r) => r.roundWon).length, roundsWithoutOp.length),
    roundsWithOp: roundsWithOp.length,
    roundsWithoutOp: roundsWithoutOp.length,
    economy,
    byPlayer,
    byZone,
    depth,
    timing,
    sideSplit,
    handoffs,
    comparablePairs,
    handoffRate: rate(handoffs, comparablePairs),
  };
}

export function median(values) {
  if (!values || values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function pct(value) {
  return value === null || value === undefined ? "n/a" : `${Math.round(value * 100)}%`;
}

// Counter-strat notes. Every note carries its sample size, and the tool
// abstains instead of guessing when the sample is too small.
export function counterNotes(summary, minSample = 12) {
  const notes = [];
  if (summary.teamRoundCount < minSample) {
    notes.push({
      level: "insufficient",
      text: `Only ${summary.teamRoundCount} team-rounds in this filter. At least ${minSample} are needed before tendency notes are reliable.`,
    });
    return notes;
  }

  const topPlayer = summary.byPlayer[0];
  if (topPlayer && topPlayer.share !== null && topPlayer.share >= 0.6) {
    notes.push({
      level: "tendency",
      text: `${topPlayer.player} holds the Operator in ${pct(topPlayer.share)} of Operator rounds (${topPlayer.opRounds} of ${summary.opEventCount}). Denying or trading this player removes most of the Operator threat.`,
    });
  }

  const forceBand = summary.economy.find((b) => b.id === "force");
  if (forceBand && forceBand.rounds >= 8 && forceBand.buyRate !== null && forceBand.buyRate >= 0.35) {
    notes.push({
      level: "tendency",
      text: `Force-buy Operator is common: bought in ${pct(forceBand.buyRate)} of force rounds (${forceBand.opRounds} of ${forceBand.rounds}). Expect a glass-cannon Operator after lost pistol rounds.`,
    });
  }

  const forward = summary.depth.find((d) => d.id === "forward");
  const deep = summary.depth.find((d) => d.id === "deep");
  if (forward && forward.share !== null && forward.share >= 0.45) {
    notes.push({
      level: "tendency",
      text: `Forward setups dominate (${pct(forward.share)} of Operator rounds, ${forward.count} of ${summary.opEventCount}). Early utility into main entrances and mid doors should clear the first angle.`,
    });
  } else if (deep && deep.share !== null && deep.share >= 0.45) {
    notes.push({
      level: "tendency",
      text: `Deep setups dominate (${pct(deep.share)} of Operator rounds, ${deep.count} of ${summary.opEventCount}). The Operator plays for retake and late-round picks; plant denial matters more than entry clearing.`,
    });
  }

  const topZone = summary.byZone[0];
  if (topZone && topZone.share !== null && topZone.share >= 0.3 && topZone.count >= 8) {
    notes.push({
      level: "tendency",
      text: `Most frequent setup is ${topZone.zone} (${pct(topZone.share)}, ${topZone.count} rounds, first blood ${pct(topZone.firstBloodRate)}). Default utility should cover this angle first.`,
    });
  }

  const early = summary.timing[0];
  const earlyTotal = summary.timing.reduce((sum, t) => sum + t.contacts, 0);
  if (early && earlyTotal >= 12 && early.contacts / earlyTotal >= 0.35) {
    notes.push({
      level: "tendency",
      text: `First contact comes early: ${early.contacts} of ${earlyTotal} Operator contacts happen inside 10 seconds. Slow defaults give away the opening duel.`,
    });
  }

  if (
    summary.winRateWithOp !== null &&
    summary.winRateWithoutOp !== null &&
    summary.roundsWithOp >= 12 &&
    summary.roundsWithoutOp >= 12
  ) {
    const delta = summary.winRateWithOp - summary.winRateWithoutOp;
    notes.push({
      level: "impact",
      text: `Round win rate is ${pct(summary.winRateWithOp)} with an Operator (${summary.roundsWithOp} rounds) and ${pct(summary.winRateWithoutOp)} without (${summary.roundsWithoutOp} rounds), a ${delta >= 0 ? "+" : ""}${Math.round(delta * 100)} point difference.`,
    });
  }

  if (summary.comparablePairs >= 10 && summary.handoffRate !== null && summary.handoffRate >= 0.4) {
    notes.push({
      level: "tendency",
      text: `The Operator changes hands often (${summary.handoffs} of ${summary.comparablePairs} consecutive Operator rounds). Tracking one player is not enough; track the weapon.`,
    });
  }

  if (notes.length === 0) {
    notes.push({
      level: "none",
      text: "No strong tendency passed the evidence thresholds in this filter. Widen the filter or add more matches.",
    });
  }
  return notes;
}

export function reportMarkdown(summary, notes, filters = {}) {
  const scope = [
    filters.team ? `Team: ${filters.team}` : "Team: all",
    filters.map ? `Map: ${filters.map}` : "Map: all",
    filters.side ? `Side: ${filters.side}` : "Side: both",
  ].join(" | ");
  const lines = [
    "# Operator tendency report",
    "",
    scope,
    "",
    `- Team-rounds analysed: ${summary.teamRoundCount}`,
    `- Operator buy rate: ${pct(summary.opBuyRate)} (${summary.roundsWithOp} rounds)`,
    `- Round win rate with Operator: ${pct(summary.winRateWithOp)}`,
    `- Round win rate without Operator: ${pct(summary.winRateWithoutOp)}`,
    "",
    "## Holders",
    "",
    "| Player | Agent | Op rounds | Share | First blood | Survival | Round win |",
    "|---|---|---:|---:|---:|---:|---:|",
    ...summary.byPlayer.map(
      (p) => `| ${p.player} | ${p.agent} | ${p.opRounds} | ${pct(p.share)} | ${pct(p.firstBloodRate)} | ${pct(p.survivalRate)} | ${pct(p.roundWinRate)} |`
    ),
    "",
    "## Setup zones",
    "",
    "| Zone | Depth | Rounds | Share | First blood | Death rate |",
    "|---|---|---:|---:|---:|---:|",
    ...summary.byZone.map(
      (z) => `| ${z.zone} | ${z.depth} | ${z.count} | ${pct(z.share)} | ${pct(z.firstBloodRate)} | ${pct(z.deathRate)} |`
    ),
    "",
    "## Economy",
    "",
    "| Band | Rounds | Operator rounds | Buy rate |",
    "|---|---:|---:|---:|",
    ...summary.economy.map(
      (b) => `| ${b.label} | ${b.rounds} | ${b.opRounds} | ${pct(b.buyRate)} |`
    ),
    "",
    "## Counter-strat notes",
    "",
    ...notes.map((n) => `- ${n.text}`),
    "",
  ];
  return lines.join("\n");
}
