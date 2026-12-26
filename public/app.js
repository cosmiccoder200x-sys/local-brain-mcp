"use strict";

const memories = [
  { id: "retry", title: "Transaction retry strategy", summary: "Retry transient failures with exponential backoff.", tags: "database · transactions", agent: "Claude Code", branch: "main", category: "Fix", content: "Use bounded exponential backoff for transient transaction failures, and never retry a non-idempotent operation blindly." },
  { id: "isolate", title: "Isolate tests with transactions", summary: "Rollback each integration test to keep fixtures isolated.", tags: "testing · database", agent: "Cursor", branch: "main", category: "Convention", content: "Wrap each database integration test in a transaction. Roll back the transaction after the test to keep fixtures independent." },
  { id: "validation", title: "Validate API input at the boundary", summary: "Reject invalid payloads before business logic.", tags: "api · validation", agent: "Copilot", branch: "main", category: "Architecture", content: "Validate user-controlled input at the API boundary and keep errors free of sensitive values." },
  { id: "cache", title: "Invalidate cache on model updates", summary: "Refresh derived values after successful writes.", tags: "cache · performance", agent: "Claude Code", branch: "main", category: "Convention", content: "Invalidate the affected cache entries only after a successful write. Recompute derived values on the next read." },
];

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function initStudio() {
  const input = document.getElementById("memory-search");
  const list = document.getElementById("memory-results");
  const resultCount = document.getElementById("result-count");
  const detail = document.getElementById("memory-detail");
  let selected = "retry";

  function renderDetail(memory) {
    if (!memory) {
      detail.replaceChildren(element("h3", "No memory selected"), element("p", "Try another search, or clear the query to browse all sample memories."));
      return;
    }
    const dl = element("dl");
    for (const [label, value] of [["Provenance", memory.agent], ["Branch", memory.branch], ["Category", memory.category]]) {
      const row = element("div");
      const dd = element("dd");
      if (label === "Branch") dd.append(element("code", value)); else dd.textContent = value;
      row.append(element("dt", label), dd);
      dl.append(row);
    }
    detail.replaceChildren(element("h3", memory.title), dl, element("p", memory.content));
  }

  function render(focusId) {
    const terms = input.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const matches = memories.filter(memory => {
      const source = [memory.title, memory.summary, memory.tags, memory.content, memory.agent, memory.branch, memory.category].join(" ").toLowerCase();
      return terms.every(term => source.includes(term));
    });
    if (!matches.some(memory => memory.id === selected)) selected = matches[0]?.id ?? null;
    resultCount.textContent = matches.length + (matches.length === 1 ? " memory" : " memories");
    list.replaceChildren();
    if (!matches.length) list.append(element("p", "No sample memories match this search.", "empty-state"));
    for (const memory of matches) {
      const isSelected = memory.id === selected;
      const button = element("button", undefined, "memory-row" + (isSelected ? " selected" : ""));
      button.type = "button";
      button.dataset.memory = memory.id;
      button.setAttribute("aria-pressed", String(isSelected));
      button.append(element("strong", memory.title), element("span", memory.summary), element("small", memory.tags));
      button.addEventListener("click", () => { selected = memory.id; render(memory.id); });
      list.append(button);
      if (focusId === memory.id) button.focus();
    }
    renderDetail(matches.find(memory => memory.id === selected));
  }

  input.addEventListener("input", () => render());
  document.getElementById("clear-search").addEventListener("click", () => { input.value = ""; render(); input.focus(); });
  const panelButtons = [...document.querySelectorAll("[data-panel]")];
  panelButtons.forEach(button => button.addEventListener("click", () => {
    panelButtons.forEach(item => {
      const active = item === button;
      item.setAttribute("aria-pressed", String(active));
      document.getElementById(item.dataset.panel + "-panel").hidden = !active;
    });
  }));
  document.getElementById("resume-demo").addEventListener("click", event => {
    document.getElementById("resume-state").hidden = false;
    event.currentTarget.textContent = "Resume again →";
  });
  render();
}

function initNavigation() {
  const button = document.getElementById("menu-toggle");
  const nav = document.getElementById("site-nav");
  function close() { nav.classList.remove("open"); button.setAttribute("aria-expanded", "false"); button.setAttribute("aria-label", "Open navigation"); }
  button.addEventListener("click", () => {
    if (button.getAttribute("aria-expanded") === "true") close();
    else { nav.classList.add("open"); button.setAttribute("aria-expanded", "true"); button.setAttribute("aria-label", "Close navigation"); }
  });
  nav.addEventListener("click", event => { if (event.target.closest("a")) close(); });
  document.addEventListener("keydown", event => { if (event.key === "Escape" && nav.classList.contains("open")) { close(); button.focus(); } });
  const desktop = window.matchMedia("(min-width: 851px)");
  desktop.addEventListener("change", event => { if (event.matches) close(); });
}

function initCopy() {
  document.querySelectorAll("[data-copy]").forEach(button => {
    button.addEventListener("click", async () => {
      const value = document.getElementById(button.dataset.copy).textContent.trim();
      try {
        if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
        await navigator.clipboard.writeText(value);
        button.textContent = "Copied";
      } catch {
        const range = document.createRange();
        range.selectNodeContents(document.getElementById(button.dataset.copy));
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        button.textContent = "Select & copy";
      }
      clearTimeout(button._resetTimer);
      button._resetTimer = setTimeout(() => { button.textContent = "Copy"; }, 2500);
    });
  });
}

initStudio();
initNavigation();
initCopy();
