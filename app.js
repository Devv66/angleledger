import {
  counterNotes,
  distinctValues,
  filterEvents,
  parseCsv,
  parseJsonEvents,
  reportMarkdown,
  summarize,
} from "./core.js";
import { SAMPLE_EVENTS } from "./sample-data.js";

const state = {
  events: SAMPLE_EVENTS,
  sourceLabel: "Bundled sample data (synthetic, fictional teams and maps)",
  filters: { team: "", map: "", side: "" },
};

const el = (id) => document.getElementById(id);
const pct = (v) => (v === null || v === undefined ? "n/a" : `${Math.round(v * 100)}%`);

function fillSelect(select, values, allLabel) {
  const current = select.value;
  select.innerHTML = "";
  const all = document.createElement("option");
  all.value = "";
  all.textContent = allLabel;
  select.appendChild(all);
  for (const value of values) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    select.appendChild(option);
  }
  select.value = values.includes(current) ? current : "";
}

function refreshFilterOptions() {
  fillSelect(el("filter-team"), distinctValues(state.events, "team"), "All teams");
  fillSelect(el("filter-map"), distinctValues(state.events, "map"), "All maps");
}

function tableRows(tbody, rows) {
  tbody.innerHTML = "";
  for (const cells of rows) {
    const tr = document.createElement("tr");
    for (const cell of cells) {
      const td = document.createElement("td");
      td.textContent = cell;
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
  if (rows.length === 0) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.textContent = "No data in this filter.";
    tr.appendChild(td);
    tbody.appendChild(tr);
  }
}

function renderMap(events) {
  const svg = el("position-map");
  const opEvents = events.filter((e) => e.weapon === "Operator");
  const parts = [];
  // Schematic zone bands: forward at top, deep at bottom. Original grid,
  // not a game map.
  parts.push('<rect x="0" y="0" width="100" height="34" fill="#eef2f6"></rect>');
  parts.push('<rect x="0" y="34" width="100" height="33" fill="#f7f8f9"></rect>');
  parts.push('<rect x="0" y="67" width="100" height="33" fill="#eef2f6"></rect>');
  parts.push('<line x1="33" y1="0" x2="33" y2="100" stroke="#d8dcdf"></line>');
  parts.push('<line x1="67" y1="0" x2="67" y2="100" stroke="#d8dcdf"></line>');
  parts.push('<text x="2" y="6" font-size="4" fill="#5a5a5a">Forward</text>');
  parts.push('<text x="2" y="40" font-size="4" fill="#5a5a5a">Mid</text>');
  parts.push('<text x="2" y="73" font-size="4" fill="#5a5a5a">Deep</text>');
  parts.push('<text x="12" y="97" font-size="4" fill="#5a5a5a">A side</text>');
  parts.push('<text x="45" y="97" font-size="4" fill="#5a5a5a">Mid</text>');
  parts.push('<text x="78" y="97" font-size="4" fill="#5a5a5a">B side</text>');
  for (const e of opEvents) {
    const fill = e.firstBlood === "win" ? "#1f4e79" : e.died ? "#8a8f94" : "#5b84a8";
    parts.push(
      `<circle cx="${e.x}" cy="${e.y}" r="1.4" fill="${fill}" fill-opacity="0.75"><title>${e.player}, ${e.zone}, round ${e.round}</title></circle>`
    );
  }
  svg.innerHTML = parts.join("");
}

function render() {
  const filtered = filterEvents(state.events, state.filters);
  const summary = summarize(filtered);
  const notes = counterNotes(summary);

  el("data-status").textContent =
    `${state.sourceLabel}. ${state.events.length} player-rounds loaded, ` +
    `${summary.teamRoundCount} team-rounds in the current filter.`;

  const items = [
    [String(summary.teamRoundCount), "Team-rounds analysed"],
    [pct(summary.opBuyRate), `Operator buy rate (${summary.roundsWithOp} rounds)`],
    [pct(summary.winRateWithOp), "Round win rate with Operator"],
    [pct(summary.winRateWithoutOp), "Round win rate without Operator"],
    [
      summary.byPlayer[0] ? summary.byPlayer[0].player : "n/a",
      summary.byPlayer[0]
        ? `Main holder, ${pct(summary.byPlayer[0].share)} of Operator rounds`
        : "Main holder",
    ],
    [
      summary.byZone[0] ? summary.byZone[0].zone : "n/a",
      summary.byZone[0]
        ? `Most frequent setup, ${pct(summary.byZone[0].share)} of Operator rounds`
        : "Most frequent setup",
    ],
  ];
  el("summary-grid").innerHTML = items
    .map(
      ([value, label]) =>
        `<div class="summary-item"><div class="value">${value}</div><div class="label">${label}</div></div>`
    )
    .join("");

  el("notes-list").innerHTML = notes
    .map((n) => `<li>${n.text}</li>`)
    .join("");

  tableRows(
    document.querySelector("#holders-table tbody"),
    summary.byPlayer.map((p) => [
      p.player,
      p.agent,
      String(p.opRounds),
      pct(p.share),
      pct(p.firstBloodRate),
      pct(p.survivalRate),
      pct(p.roundWinRate),
      p.medianPeekSecond === null ? "n/a" : `${Math.round(p.medianPeekSecond)}s`,
    ])
  );

  tableRows(
    document.querySelector("#zones-table tbody"),
    summary.byZone.map((z) => [
      z.zone,
      z.depth,
      String(z.count),
      pct(z.share),
      pct(z.firstBloodRate),
      pct(z.deathRate),
    ])
  );

  tableRows(
    document.querySelector("#economy-table tbody"),
    summary.economy.map((b) => [b.label, String(b.rounds), String(b.opRounds), pct(b.buyRate)])
  );

  tableRows(
    document.querySelector("#timing-table tbody"),
    summary.timing.map((t) => [t.label, String(t.contacts), String(t.firstBloodWins), String(t.deaths)])
  );

  renderMap(filtered);
  const depthText = summary.depth
    .map((d) => `${d.id} ${pct(d.share)}`)
    .join(", ");
  el("depth-line").textContent = `Setup depth: ${depthText}. Dark points won the first blood, grey points died.`;

  state.currentSummary = summary;
  state.currentNotes = notes;
}

function download(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

el("filter-team").addEventListener("change", (event) => {
  state.filters.team = event.target.value;
  render();
});
el("filter-map").addEventListener("change", (event) => {
  state.filters.map = event.target.value;
  render();
});
el("filter-side").addEventListener("change", (event) => {
  state.filters.side = event.target.value;
  render();
});

el("import-file").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  const text = await file.text();
  const result = file.name.toLowerCase().endsWith(".json")
    ? parseJsonEvents(text)
    : parseCsv(text);
  if (result.error) {
    el("import-message").textContent = result.error;
    return;
  }
  if (result.events.length === 0) {
    el("import-message").textContent =
      "No valid rows found. Check the column names against the format above.";
    return;
  }
  state.events = result.events;
  state.sourceLabel = `Imported file: ${file.name}`;
  state.filters = { team: "", map: "", side: "" };
  el("filter-side").value = "";
  refreshFilterOptions();
  el("import-message").textContent =
    `Imported ${result.events.length} player-rounds. ${result.rejected} rows were rejected as invalid.`;
  render();
});

el("reset-sample").addEventListener("click", () => {
  state.events = SAMPLE_EVENTS;
  state.sourceLabel = "Bundled sample data (synthetic, fictional teams and maps)";
  state.filters = { team: "", map: "", side: "" };
  el("filter-side").value = "";
  el("import-message").textContent = "";
  refreshFilterOptions();
  render();
});

el("export-md").addEventListener("click", () => {
  download(
    "operator-tendency-report.md",
    reportMarkdown(state.currentSummary, state.currentNotes, state.filters),
    "text/markdown"
  );
});

el("export-json").addEventListener("click", () => {
  download(
    "operator-tendency-data.json",
    JSON.stringify(
      { filters: state.filters, summary: state.currentSummary, notes: state.currentNotes },
      null,
      2
    ),
    "application/json"
  );
});

refreshFilterOptions();
render();
