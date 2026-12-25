# Devpost submission draft

Category: Category 1 (VAL/GC) - VALORANT Tactical Scouting, Utility
Placement & Operator Profiler

Project name: AngleLedger

Tagline: Operator tendency profiler that turns round data into a
counter-strat report with the evidence attached.

## Inspiration

An opponent's Operator can decide a series, but preparing for it usually
means hours of manual VOD review. Coaches need a few answers quickly: who
holds it, where they set up, how early they peek, whether they force it on
a weak economy, and how much the round swings when it is in play.

## What it does

AngleLedger filters match data by team, map and side, then reports the
Operator buy rate per team-round split by economy band, a holder table with
share, first-blood rate, survival and median peek timing, setup zones
grouped by depth (forward, mid, deep) with a schematic position plot,
first-contact timing distribution, and the rate at which the Operator
changes hands between rounds. It finishes with counter-strat notes that
carry their sample sizes, and exports the report as Markdown or JSON.

## How it was built

Vanilla JavaScript ES modules with no dependencies and no build step. All
analytics are pure functions in one module shared by the page and a Node
test suite (27 tests). The design is plain and table-first, like the
scouting sheets coaching staff already read.

JetBrains tooling: [Fill in after real use - for example: developed and
debugged in WebStorm using the shared run configurations in .idea/ for the
test suite and local server. Do not submit this bracket text.]

## Data

The bundled dataset is synthetic sample data with fictional teams, players,
roles and maps, labelled as sample data in the interface. Real scouting
data can be imported as CSV or JSON in the documented schema and is parsed
locally in the browser. No game artwork or publisher assets are used; the
position plot is an original schematic zone grid.

## Challenges

Keeping the statistics honest. Buy rate is measured per team-round rather
than per player row so five-player rounds cannot inflate it. Notes only
appear when a tendency passes a threshold and a minimum sample, and every
note shows its counts. Invalid imported rows are rejected and counted
instead of being silently repaired, including rows without a match id and
team-rounds whose rows disagree on shared facts.

## Testing instructions

Open the live link. The sample data loads automatically. Switch the team
filter between Northline and Vantage Five to see the report change: one
team sets up forward and forces the Operator, the other plays deep and
rarely forces. Use the export buttons to download the report. To test the
import, import a CSV or JSON file in the schema documented in the README;
invalid rows are reported, not hidden.

Built with: javascript, html, css, node-test, vercel
(Add webstorm here only after genuine WebStorm use evidence exists.)

## Links

- Live demo: https://angleledger.vercel.app
- Code: https://github.com/Devv66/angleledger
- Demo video: https://youtu.be/wSl1KPS4vRA

## Limitations

- The bundled dataset is synthetic sample data with fictional teams,
  players, roles and maps. It demonstrates the workflow; it is not real
  match telemetry and proves nothing about any real team.
- The position plot is an original schematic zone grid, not a game map,
  and no publisher assets are used.
- Counter-strat notes only appear past a threshold and minimum sample,
  and the tool abstains on small samples instead of guessing.
- Imported data is parsed locally in the browser; there is no server,
  account or live data feed.
