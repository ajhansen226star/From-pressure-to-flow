import { markets, sideNames } from "./markets.mjs";

const icons = {
  flag: '<path d="M5 21V4m0 1c5-4 9 4 14 0v10c-5 4-9-4-14 0"/>',
  wings: '<path d="M18.1 4.2a4 4 0 0 1 .9 5.8l-5.7 6.2-3.6.7-1.3 1.4a2 2 0 1 1-3.4 1.8 2 2 0 0 1-1.5-3.4c.5-.6 1.4-.8 2-.6l1.3-1.4.6-3.7 5.3-6.1a4 4 0 0 1 5.4-.7Z"/>',
  ranch: '<path d="M4 9h16l-2 8a2 2 0 0 1-2 1H8a2 2 0 0 1-2-1L4 9Zm0 0c0-2 4-3 8-3s8 1 8 3-4 3-8 3-8-1-8-3Z"/>',
  water: '<path d="M6 8h12l-1.4 11H7.4L6 8Zm-.7 0h13.4M13 8l2-5h3M7 12h10"/>',
  breaks: '<circle cx="12" cy="12" r="8"/><path d="M10 9v6m4-6v6"/>',
};

const grid = document.querySelector("#pick-grid");
const chart = document.querySelector("#chart");
const leaderFeature = document.querySelector("#leader-feature");
const problem = document.querySelector("#problem");
const counter = document.querySelector("#counter");
const announcement = document.querySelector("#announcement");
const tabs = [...document.querySelectorAll("[data-tab]")];
const pending = new Set();
const cards = new Map();
const rows = new Map();
let current = null;
let refreshing = false;

const voteLabel = (count) => `${count} ${count === 1 ? "pick" : "picks"}`;

function stats(market) {
  const info = current?.markets[market.id] ?? { counts: [0, 0], own: null, current: market.opening };
  const [first, second] = info.counts;
  const total = first + second;
  const percentages = total ? [Math.round(first / total * 100), 100 - Math.round(first / total * 100)] : [50, 50];
  const lead = first === second ? null : Number(second > first);
  return { ...info, total, percentages, lead, names: sideNames(market) };
}

function icon(key) {
  return `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">${icons[key]}</svg>`;
}

for (const market of markets) {
  const number = market.opening === undefined ? "" : ` ${market.opening}`;
  const card = document.createElement("article");
  card.className = "pick-card";
  card.dataset.market = market.id;
  card.innerHTML = `
    <div class="card-head">
      <span class="market-icon">${icon(market.icon)}</span>
      <h3>${market.title}</h3>
      <span class="line" data-line ${number ? "" : "hidden"}></span>
    </div>
    <div class="card-status"><span data-lead></span><span data-count></span></div>
    <div class="split-bar" aria-hidden="true"><span></span><span></span></div>
    <div class="choices" role="group" aria-label="${market.title}">
      ${sideNames(market).map((name, index) => `
        <button class="choice" type="button" data-choice="${index}" aria-pressed="false" disabled>
          <span>${name}${number}</span><strong>—</strong>
        </button>`).join("")}
    </div>`;
  cards.set(market.id, card);
  grid.append(card);

  const row = document.createElement("div");
  row.className = "chart-row";
  row.innerHTML = `
    <div class="chart-top"><h3>${market.chartLabel}</h3><span data-line></span></div>
    <div class="chart-labels"><span></span><span></span></div>
    <div class="split-bar" aria-hidden="true"><span></span><span></span></div>
    <p class="row-meta"></p>`;
  rows.set(market.id, row);
  chart.append(row);
}

leaderFeature.innerHTML = `
  <div><span class="eyebrow">CROWD FAVORITE</span><strong id="featured-name"></strong></div>
  <span id="featured-note"></span>`;

function paintBar(parent, percentages) {
  const bar = parent.querySelector(".split-bar");
  bar.style.setProperty("--first-share", `${percentages[0]}%`);
}

function render() {
  let selected = 0;
  for (const market of markets) {
    const values = stats(market);
    const { total, percentages, lead, names, own } = values;
    selected += Number(own !== null);
    const card = cards.get(market.id);
    const tag = card.querySelector("[data-line]");
    if (market.opening !== undefined) tag.textContent = `Crowd line ${values.current}`;
    const leadLabel = lead === null ? total ? "Even split" : "No picks yet" :
      market.id === "winner" ? `${names[lead]} is favored` : `${names[lead]} favored`;
    card.querySelector("[data-lead]").textContent = leadLabel;
    card.querySelector("[data-count]").textContent = voteLabel(total);
    paintBar(card, percentages);

    for (const [index, button] of [...card.querySelectorAll("button")].entries()) {
      button.querySelector("strong").textContent = total ? `${percentages[index]}%` : "—";
      button.setAttribute("aria-pressed", String(own === index));
      button.disabled = !current;
      button.setAttribute("aria-disabled", String(pending.has(market.id)));
    }

    const row = rows.get(market.id);
    const chartLine = row.querySelector("[data-line]");
    chartLine.textContent = market.opening === undefined ? leadLabel : `Crowd line ${values.current}`;
    row.querySelectorAll(".chart-labels span").forEach((label, index) => {
      label.textContent = `${names[index]}${total ? ` ${percentages[index]}%` : ""}`;
    });
    row.querySelector(".row-meta").textContent = market.opening === undefined ?
      voteLabel(total) : `Opened at ${market.opening} · ${leadLabel} · ${voteLabel(total)}`;
    paintBar(row, percentages);
  }

  counter.textContent = `${selected} of ${markets.length} picked`;
  const winner = stats(markets[0]);
  document.querySelector("#featured-name").textContent = winner.lead === null ? "Even matchup" : `${winner.names[winner.lead]} leads`;
  document.querySelector("#featured-note").textContent = winner.total ?
    `Adam ${winner.percentages[0]}% · Xavier ${winner.percentages[1]}%` : "Waiting for the first winner pick";
}

function connection(status, label) {
  const badge = document.querySelector("#connection");
  badge.dataset.status = status;
  badge.querySelector("#connection-label").textContent = label;
}

async function request(path, options) {
  const response = await fetch(`./api/${path}`, { cache: "no-store", ...options });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  if (!result.markets) throw new Error("The board returned an invalid response.");
  if (!current || result.revision >= current.revision) current = result;
  connection("live", "Live board");
}

async function refresh() {
  if (refreshing) return;
  refreshing = true;
  try {
    await request("board");
  } catch {
    connection("offline", current ? "Reconnecting" : "Waiting for live board");
    if (!current) {
      problem.textContent = "Couldn’t reach the live board. Retrying automatically.";
      problem.hidden = false;
      problem.dataset.source = "connection";
    }
  } finally {
    if (current && problem.dataset.source === "connection") problem.hidden = true;
    refreshing = false;
    render();
  }
}

grid.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-choice]");
  const id = button?.closest("[data-market]")?.dataset.market;
  if (!current || !id || pending.has(id)) return;
  const choice = Number(button.dataset.choice);
  const selected = current.markets[id].own === choice ? null : choice;
  pending.add(id);
  problem.hidden = true;
  render();
  try {
    await request("pick", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ market: id, choice: selected }),
    });
    announcement.textContent = selected === null ? "Pick cleared." : `Pick saved: ${button.firstElementChild.textContent}.`;
  } catch (error) {
    problem.textContent = error.message || "Couldn’t save your pick. Try again.";
    problem.hidden = false;
    problem.dataset.source = "pick";
  } finally {
    pending.delete(id);
    render();
  }
});

function showTab(id) {
  for (const tab of tabs) {
    const active = tab.dataset.tab === id;
    tab.setAttribute("aria-selected", String(active));
    tab.tabIndex = active ? 0 : -1;
    document.getElementById(tab.dataset.tab).hidden = !active;
  }
}

for (const [index, tab] of tabs.entries()) {
  tab.addEventListener("click", () => {
    showTab(tab.dataset.tab);
    if (location.hash !== `#${tab.dataset.tab}`) history.replaceState(null, "", `#${tab.dataset.tab}`);
  });
  tab.addEventListener("keydown", (event) => {
    const next = { ArrowLeft: (index + 1) % tabs.length, ArrowRight: (index + 1) % tabs.length, Home: 0, End: tabs.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    tabs[next].focus();
    tabs[next].click();
  });
}
const useHash = () => showTab(location.hash === "#leaderboard" ? "leaderboard" : "picks");
window.addEventListener("hashchange", useHash);
useHash();
render();
refresh();
setInterval(() => { if (!document.hidden) refresh(); }, 2500);
document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
