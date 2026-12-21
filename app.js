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
  select.replaceChildren();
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
  tbody.replaceChildren();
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

// Imported files are untrusted: player, team and zone names from a CSV or
// JSON import must never be parsed as markup. Everything below is built
// with DOM nodes and textContent, never as HTML strings.
const SVG_NS = "http://www.w3.org/2000/svg";

function svgElement(name, attributes, text) {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) {
    node.setAttribute(key, String(value));
  }
  if (text !== undefined) node.textContent = text;
  return node;
}

function renderMap(events) {
  const svg = el("position-map");
  const opEvents = events.filter((e) => e.weapon === "Operator");
  const parts = [];
  // Schematic zone bands: forward at top, deep at bottom. Original grid,
  // not a game map.
  parts.push(svgElement("rect", { x: 0, y: 0, width: 100, height: 34, fill: "#eef2f6" }));
  parts.push(svgElement("rect", { x: 0, y: 34, width: 100, height: 33, fill: "#f7f8f9" }));
  parts.push(svgElement("rect", { x: 0, y: 67, width: 100, height: 33, fill: "#eef2f6" }));
  parts.push(svgElement("line", { x1: 33, y1: 0, x2: 33, y2: 100, stroke: "#d8dcdf" }));
  parts.push(svgElement("line", { x1: 67, y1: 0, x2: 67, y2: 100, stroke: "#d8dcdf" }));
  const labels = [
    [2, 6, "Forward"], [2, 40, "Mid"], [2, 73, "Deep"],
    [12, 97, "A side"], [45, 97, "Mid"], [78, 97, "B side"],
  ];
  for (const [x, y, text] of labels) {
    parts.push(svgElement("text", { x, y, "font-size": 4, fill: "#5a5a5a" }, text));
  }
  for (const e of opEvents) {
    const fill = e.firstBlood === "win" ? "#1f4e79" : e.died ? "#8a8f94" : "#5b84a8";
    const circle = svgElement("circle", {
      cx: e.x, cy: e.y, r: 1.4, fill, "fill-opacity": 0.75,
    });
    circle.appendChild(
      svgElement("title", {}, `${e.player}, ${e.zone}, round ${e.round}`)
    );
    parts.push(circle);
  }
  svg.replaceChildren(...parts);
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
  el("summary-grid").replaceChildren(
    ...items.map(([value, label]) => {
      const item = document.createElement("div");
      item.className = "summary-item";
      const valueNode = document.createElement("div");
      valueNode.className = "value";
      valueNode.textContent = value;
      const labelNode = document.createElement("div");
      labelNode.className = "label";
      labelNode.textContent = label;
      item.append(valueNode, labelNode);
      return item;
    })
  );

  el("notes-list").replaceChildren(
    ...notes.map((n) => {
      const li = document.createElement("li");
      li.textContent = n.text;
      return li;
    })
  );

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
