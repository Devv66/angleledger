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
      const heat = /^(\d+)%$/.exec(cell);
      if (heat) {
        td.className = "heat";
        td.style.setProperty("--heat", String(Math.min(100, Number(heat[1])) / 100));
      }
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
  parts.push(svgElement("rect", { x: 0, y: 0, width: 100, height: 34, fill: "#161c22" }));
  parts.push(svgElement("rect", { x: 0, y: 34, width: 100, height: 33, fill: "#12161b" }));
  parts.push(svgElement("rect", { x: 0, y: 67, width: 100, height: 33, fill: "#0f1318" }));
  for (const x of [16.7, 33.3, 50, 66.7, 83.3]) {
    parts.push(svgElement("line", { x1: x, y1: 0, x2: x, y2: 100, stroke: "#222a31", "stroke-width": 0.3 }));
  }
  for (const y of [16.7, 33.3, 50, 66.7, 83.3]) {
    parts.push(svgElement("line", { x1: 0, y1: y, x2: 100, y2: y, stroke: "#222a31", "stroke-width": 0.3 }));
  }
  // Centre reticle.
  parts.push(svgElement("circle", { cx: 50, cy: 50, r: 13, fill: "none", stroke: "#313c45", "stroke-width": 0.35, "stroke-dasharray": "1.6 1.6" }));
  parts.push(svgElement("circle", { cx: 50, cy: 50, r: 0.7, fill: "#e8a33d" }));
  const labels = [
    [2, 6, "FORWARD"], [2, 40, "MID"], [2, 73, "DEEP"],
    [10, 97, "A SIDE"], [45, 97, "MID"], [76, 97, "B SIDE"],
  ];
  for (const [x, y, text] of labels) {
    parts.push(svgElement("text", {
      x, y, "font-size": 3.4, fill: "#6e7a86",
      "font-family": "monospace", "letter-spacing": 0.6,
    }, text));
  }
  // Slow scan sweep across the grid (disabled under reduced motion).
  const scan = svgElement("rect", { x: 0, y: 0, width: 100, height: 6 });
  scan.setAttribute("class", "scan-line");
  parts.push(scan);
  let pointIndex = 0;
  for (const e of opEvents) {
    const won = e.firstBlood === "win";
    const fill = won ? "#e8a33d" : e.died ? "#c96a57" : "#6fae8f";
    if (won) {
      const ring = svgElement("circle", { cx: e.x, cy: e.y, r: 1.6 });
      ring.setAttribute("class", "pulse-ring");
      // Stagger the pulses so the map breathes instead of blinking in unison.
      ring.style.animationDelay = `${(e.round % 7) * 0.4}s`;
      parts.push(ring);
    }
    const circle = svgElement("circle", {
      cx: e.x, cy: e.y, r: 1.35, fill, "fill-opacity": 0.88,
    });
    circle.setAttribute("class", "map-point");
    circle.style.animationDelay = `${(pointIndex++ % 24) * 0.018}s`;
    circle.appendChild(
      svgElement("title", {}, `${e.player}, ${e.zone}, round ${e.round}`)
    );
    parts.push(circle);
  }
  svg.replaceChildren(...parts);
}

const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)");

// Count numeric KPI values up from zero; names and "n/a" stay as-is.
function animateValue(node, value) {
  const match = /^(\d+)(%?)$/.exec(value);
  if (!match || REDUCED_MOTION.matches) return;
  const target = Number(match[1]);
  const suffix = match[2];
  if (target === 0) return;
  const start = performance.now();
  const duration = 750;
  const tick = (now) => {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    node.textContent = `${Math.round(target * eased)}${suffix}`;
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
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
    ...items.map(([value, label], i) => {
      const item = document.createElement("div");
      item.className = "summary-item";
      item.style.animationDelay = `${i * 0.06}s`;
      const valueNode = document.createElement("div");
      valueNode.className = "value";
      valueNode.textContent = value;
      const labelNode = document.createElement("div");
      labelNode.className = "label";
      labelNode.textContent = label;
      item.append(valueNode, labelNode);
      const percent = /^(\d+)%$/.exec(value);
      if (percent) {
        const meter = document.createElement("div");
        meter.className = "summary-meter";
        const fillNode = document.createElement("div");
        fillNode.className = "summary-meter-fill";
        meter.appendChild(fillNode);
        item.appendChild(meter);
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            fillNode.style.transform = `scaleX(${Math.min(100, Number(percent[1])) / 100})`;
          });
        });
      }
      animateValue(valueNode, value);
      return item;
    })
  );

  el("notes-list").replaceChildren(
    ...notes.map((n, i) => {
      const li = document.createElement("li");
      li.style.animationDelay = `${i * 0.07}s`;
      const index = document.createElement("span");
      index.className = "note-index";
      index.setAttribute("aria-hidden", "true");
      index.textContent = String(i + 1).padStart(2, "0");
      const text = document.createElement("span");
      text.textContent = n.text;
      li.append(index, text);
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
  el("depth-line").textContent = `Setup depth: ${depthText}. Amber points won the first blood, sage survived, rust died.`;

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

// Local desk clock in the command bar. It shows the viewer's own time;
// it is not live match data.
const clockNode = el("session-clock");
if (clockNode) {
  const tickClock = () => {
    clockNode.textContent = new Date().toLocaleTimeString([], { hour12: false });
  };
  tickClock();
  setInterval(tickClock, 1000);
}

/* Scroll reveal: transform/opacity only. The js class gates the hidden
   state, so content stays visible if this file ever fails to load. */
(function initReveal() {
  document.documentElement.classList.add("js");
  const items = document.querySelectorAll(".reveal");
  if (REDUCED_MOTION.matches || !("IntersectionObserver" in window)) {
    items.forEach((item) => item.classList.add("is-in"));
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-in");
        observer.unobserve(entry.target);
      }
    });
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
  items.forEach((item, i) => {
    item.style.transitionDelay = `${(i % 3) * 0.07}s`;
    observer.observe(item);
  });
})();

/* Motion polish: scroll progress, hero count-up, nav active state,
   light card tilt and scope parallax. Transform/opacity only, one
   lerped rAF per interaction, fine-pointer desktop only. */
(function initMotion() {
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  const wideEnough = () => window.innerWidth > 760;

  const progress = el("scroll-progress");
  if (progress && !REDUCED_MOTION.matches) {
    let ticking = false;
    const update = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = max > 0 ? Math.min(1, window.scrollY / max) : 0;
      progress.style.transform = `scaleX(${ratio})`;
      ticking = false;
    };
    window.addEventListener("scroll", () => {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
    update();
  }

  // Hero stat count-up: 27/27 and 9 count, 0 and Synthetic stay exact.
  document.querySelectorAll(".hero-stats dt").forEach((node) => {
    const match = /^(\d+)(\/\d+)?$/.exec(node.textContent.trim());
    if (!match || REDUCED_MOTION.matches) return;
    const target = Number(match[1]);
    if (target === 0) return;
    const suffix = match[2] || "";
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / 1100);
      const eased = 1 - Math.pow(1 - t, 4);
      node.textContent = `${Math.round(target * eased)}${suffix}`;
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  // Nav underline follows the section in view.
  const navLinks = document.querySelectorAll(".command-nav a");
  if ("IntersectionObserver" in window && navLinks.length) {
    const byId = new Map();
    navLinks.forEach((a) => byId.set(a.getAttribute("href").slice(1), a));
    const navObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        navLinks.forEach((a) => a.classList.remove("is-active"));
        const link = byId.get(entry.target.id);
        if (link) link.classList.add("is-active");
      });
    }, { rootMargin: "-30% 0px -60% 0px" });
    byId.forEach((_, id) => {
      const target = document.getElementById(id);
      if (target) navObserver.observe(target);
    });
  }

  if (REDUCED_MOTION.matches || !finePointer.matches) return;

  // Lerped tilt: pointer target eased toward in rAF, settles then stops.
  function attachTilt(node, maxDeg, lift, onMove) {
    let tx = 0, ty = 0, cx = 0, cy = 0, raf = null, hovering = false;
    const frame = () => {
      cx += (tx - cx) * 0.12;
      cy += (ty - cy) * 0.12;
      node.style.transform =
        `perspective(900px) rotateY(${(cx * maxDeg).toFixed(2)}deg) ` +
        `rotateX(${(-cy * maxDeg).toFixed(2)}deg) translateY(${hovering ? -lift : 0}px)`;
      if (onMove) onMove(cx, cy);
      if (Math.abs(tx - cx) > 0.001 || Math.abs(ty - cy) > 0.001) {
        raf = requestAnimationFrame(frame);
      } else {
        raf = null;
        if (!hovering) {
          node.style.transform = "";
          node.classList.remove("is-tilting");
          if (onMove) onMove(0, 0);
        }
      }
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
    node.addEventListener("pointermove", (event) => {
      if (!wideEnough()) return;
      const r = node.getBoundingClientRect();
      tx = ((event.clientX - r.left) / r.width - 0.5) * 2;
      ty = ((event.clientY - r.top) / r.height - 0.5) * 2;
      hovering = true;
      node.classList.add("is-tilting");
      kick();
    }, { passive: true });
    node.addEventListener("pointerleave", () => {
      tx = 0; ty = 0; hovering = false;
      kick();
    });
  }

  const scopeCard = document.querySelector(".scope-card");
  if (scopeCard) {
    attachTilt(scopeCard, 3.2, 0, (cx, cy) => {
      scopeCard.style.setProperty("--sx", cx.toFixed(3));
      scopeCard.style.setProperty("--sy", cy.toFixed(3));
    });
  }
  // Summary cards are re-rendered on filter change: delegate via closest.
  const grid = el("summary-grid");
  if (grid) {
    grid.addEventListener("pointerover", (event) => {
      const item = event.target.closest(".summary-item");
      if (item && !item.dataset.tiltBound) {
        item.dataset.tiltBound = "1";
        attachTilt(item, 2.4, 3);
      }
    }, { passive: true });
  }
})();
