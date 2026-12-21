# AngleLedger

Operator tendency profiler for VALORANT coaching staff. AngleLedger turns
round-by-round match data into a short scouting report: who holds the
Operator, where they set up, when they peek, how often the team buys it on a
force, and what that means for the counter-strat.

Built for the Cloud9 x JetBrains "Sky's The Limit" Hackathon 2026,
Category 1 (VALORANT Tactical Scouting, Utility Placement & Operator
Profiler), following the Operator Tendency & Sniper Profiler blueprint.

## What it does

- Filters by team, map and side.
- Operator buy rate per team-round, split by economy band (eco, force,
  bonus, full buy), so glass-cannon force buys are visible.
- Holder table: share of Operator rounds, first-blood rate, survival rate,
  round win rate and median first-contact timing per player.
- Setup zones grouped by depth (forward, mid, deep) with first-blood and
  death rates, plus a schematic position plot.
- First-contact timing distribution.
- Operator handoff rate: how often the weapon changes hands between
  consecutive rounds.
- Counter-strat notes generated from evidence thresholds. Every note shows
  its sample size, and the tool abstains when the sample is too small
  instead of guessing.
- Export the report as Markdown or JSON for the coaching staff.
- Import real scouting data as CSV or JSON. Files are parsed in the
  browser; nothing is uploaded anywhere.

## Data

The bundled dataset is synthetic sample data with fictional teams, players,
roles and maps, generated deterministically by `tools/generate-sample.mjs`.
It is labelled as sample data in the interface. It is not real match
telemetry, and no game artwork or assets are used. The position plot is an
original schematic zone grid, not a game map.

Import format: one row per player per round.

| Column | Meaning |
|---|---|
| matchId | Match identifier |
| map | Map name |
| side | attack or defense |
| round | Round number |
| team | Team name |
| player | Player name |
| agent | Agent or role |
| weapon | Operator, Rifle, Other or None |
| zone | Setup zone name |
| x, y | Position, 0-100 schematic coordinates |
| teamEconomy | Team credits at round start |
| firstBlood | win, loss or none |
| died | true or false |
| roundWon | true or false |
| peekSecond | Seconds into the round of first contact, may be empty |

Invalid rows are rejected and counted, never silently repaired. That
includes rows without a `matchId`, and whole team-rounds whose rows
disagree on map, side, team economy or round result.

## Run it

Static site, no build step and no dependencies.

```sh
npm run serve
# open http://localhost:8080
```

Or open `index.html` through any static file server. ES modules require
http(s), so opening the file directly will not work in most browsers.

## Tests

```sh
npm test
```

27 tests cover parsing, validation, team-round accounting and
consistency, economy bands, holder and zone statistics, timing buckets,
handoffs (including multi-team and multi-match grouping), note
thresholds, safe rendering of imported names and the bundled sample data.

## Project layout

- `core.js` - pure analytics functions, shared by the page and the tests
- `app.js` - interface wiring and rendering
- `index.html`, `styles.css` - page and styling
- `sample-data.js` - generated sample dataset
- `tools/generate-sample.mjs` - deterministic sample generator
- `tests/core.test.js` - test suite
- `METHODOLOGY.md` - approach and design decisions
- `.idea/` - JetBrains IDE project configuration with run configurations
  for the tests and the local server

## JetBrains tooling

The repository ships a JetBrains IDE project configuration in `.idea/`
(module definition, JavaScript language level, and shared run
configurations for `Tests` and `Serve`). Open the folder in WebStorm and
the run configurations are available immediately.

## License

MIT. See `LICENSE`.

AngleLedger is an independent scouting tool. It is not affiliated with
Riot Games or Cloud9.
