# Methodology

## Problem

Preparing for an opponent's Operator usually means hours of manual VOD
review. A coach needs a small set of answers fast: who holds it, where do
they set up, how early do they peek, will they force it on a weak economy,
and does the round actually swing when it is in play. AngleLedger computes
those answers from structured round data and writes them as a short report
with the evidence attached.

## Approach

The unit of analysis is the team-round, not the player row. Buy rate and
round win rate are measured once per team per round, so a five-player round
cannot inflate the numbers. Player-level statistics (holder share,
first-blood rate, survival, median peek timing) are measured over Operator
rounds only.

Economy is split into four bands (eco, force, bonus, full buy) because the
force-buy Operator is the case that surprises teams: it appears after lost
pistol rounds when the defending team is expected to play light. A single
overall buy rate hides it.

Setup zones are grouped by depth. Forward setups (main entrances, mid
doors) can be cleared with early utility. Deep setups (site, back site)
play for retakes and late picks, and the counter is plant denial rather
than entry clearing. The depth split turns a list of zone names into a
decision.

First-contact timing is bucketed rather than averaged, because the useful
question is distributional: what share of contacts happen inside the first
ten seconds, when a slow default has not yet taken space.

The handoff rate tracks whether the Operator stays with one player or moves
around the team. A high handoff rate means scouting one player is not
enough; the weapon itself has to be tracked.

## Evidence rules

Counter-strat notes are generated only when a tendency passes a fixed
threshold and a minimum sample size. Every note states its counts, for
example "16 of 20". Below twelve team-rounds the tool refuses to draw
conclusions and says so. This is deliberate: a scouting tool that guesses
from three rounds is worse than no tool.

Imported rows are validated field by field. Rows with an unknown side,
weapon, out-of-range coordinates, negative economy or a missing match id
are rejected and counted in the interface. Rows describing the same
team-round must also agree on map, side, team economy and round result;
when they disagree the whole team-round is rejected, because there is no
way to know which row is right. Nothing is silently repaired, because a
repaired row would quietly change the statistics. Imported names are
rendered as text, never as markup, so a hostile CSV cannot inject HTML
into the page.

## Data honesty

The bundled dataset is synthetic, with fictional teams, players, roles and
maps, and it is labelled as sample data in the interface. Two opposing
tendencies are built into it (a forward, force-happy team and a deep,
patient team) so the filters demonstrably change the report. Real scouting
data in the documented CSV or JSON schema can be imported and is parsed
locally in the browser; no data leaves the machine.

No game artwork, map images or other publisher assets are used. The
position plot is an original schematic zone grid.

## Implementation

Vanilla JavaScript ES modules, no dependencies and no build step, so the
tool runs on modest hardware and deploys as static files. All analytics
live in `core.js` as pure functions shared by the page and the Node test
suite (27 tests). The interface is plain and table-first, matching how
coaching staff already read scouting sheets.

The repository includes a JetBrains IDE project configuration in `.idea/`
with shared run configurations for the test suite and the local server, so
the project opens ready to run in WebStorm.
