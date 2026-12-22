(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const state = { brief: null, busy: new Set() };
  const API_KEY = "jarvis.apiBase";
  const TOKEN_KEY = "jarvis.token";

  const AREAS = ["study", "football", "relationships", "finance", "shopping", "meals"];
  const ASCII_FRAMES = ["·", "··", "···", "····", "···", "··", "·", " "];

  function setStatus(text, mode = "") {
    $("statusText").textContent = text;
    $("dot").className = "orb-dot" + (mode ? " " + mode : "");
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function greeting() {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  }

  function config() {
    const base = localStorage.getItem(API_KEY) || "";
    const token = localStorage.getItem(TOKEN_KEY) || "";
    if (!base || !token) throw new Error("Add your API URL and token in Settings first.");
    let url;
    try { url = new URL(base); } catch { throw new Error("The API URL is invalid."); }
    if (url.protocol !== "https:" && url.hostname !== "localhost" && url.hostname !== "127.0.0.1") {
      throw new Error("Use an HTTPS API URL.");
    }
    return { base: url.href.replace(/\/+$/, ""), token };
  }

  async function request(path, options = {}) {
    const cfg = config();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 130000);
    try {
      const response = await fetch(cfg.base + path, {
        method: options.method || "GET",
        headers: {
          "X-Jarvis-Token": cfg.token,
          ...(options.body ? { "Content-Type": "application/json" } : {})
        },
        body: options.body ? JSON.stringify(options.body) : undefined,
        cache: "no-store",
        signal: controller.signal
      });
      const raw = await response.text();
      let data = {};
      try { data = raw ? JSON.parse(raw) : {}; } catch { data = {}; }
      if (!response.ok) {
        const known = {
          400: "The request was invalid.",
          401: "Token rejected. Check your X-Jarvis-Token in Settings.",
          404: "That item was not found.",
          409: "That approval has already been answered.",
          500: "The Jarvis server encountered an error.",
          503: "Jarvis is temporarily unavailable (cold start?)."
        };
        throw new Error(known[response.status] || ("Server returned " + response.status + "."));
      }
      return data;
    } catch (error) {
      if (error.name === "AbortError") {
        throw new Error("Server took too long — it may be waking. Wait a minute and retry.");
      }
      if (error instanceof TypeError) {
        throw new Error("Could not reach the API. Check connection, URL, and CORS.");
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  function setAscii(active) {
    const el = $("asciiLoader");
    if (!el) return;
    if (!active || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.textContent = active ? "…" : "·";
      if (el._timer) { clearInterval(el._timer); el._timer = null; }
      return;
    }
    let i = 0;
    el._timer && clearInterval(el._timer);
    el._timer = setInterval(() => {
      el.textContent = ASCII_FRAMES[i % ASCII_FRAMES.length];
      i += 1;
    }, 120);
  }

  function renderAreas(data) {
    AREAS.forEach((area) => {
      const el = $("meta-" + area);
      if (!el) return;
      el.textContent = "Not connected";
    });
    const today = Array.isArray(data && data.today) ? data.today : [];
    if (today.length) {
      const study = $("meta-study");
      if (study) study.textContent = today.length + " in brief";
    }
  }

  function renderToday(data) {
    const root = $("todayList");
    root.replaceChildren();
    const today = Array.isArray(data && data.today) ? data.today : [];
    if (!today.length) {
      root.append(element("div", "glass empty-card", "No events or tasks in the briefing yet. Capture a note or connect richer data sources later."));
      return;
    }
    today.forEach((item) => {
      const card = element("article", "glass item-card");
      card.append(element("div", "t", "TODAY"));
      const line = [item.time, item.title].filter(Boolean).join(" · ") || "Untitled";
      card.append(element("p", "", line));
      root.append(card);
    });
  }

  function renderBriefCards(data) {
    const root = $("briefCards");
    root.replaceChildren();
    if (!data) {
      root.append(element("div", "glass empty-card", "Briefing not loaded."));
      return;
    }
    if (data.yesterday) {
      const c = element("article", "glass brief-card");
      c.append(element("div", "t", "YESTERDAY"));
      c.append(element("p", "", data.yesterday));
      root.append(c);
    }
    const markets = Array.isArray(data.markets) ? data.markets : [];
    if (markets.length) {
      const c = element("article", "glass brief-card");
      c.append(element("div", "t", "MARKETS"));
      c.append(element("p", "", markets.map((x) => [x.symbol, x.price ?? "—", x.outlook].filter(Boolean).join(" · ")).join("\n")));
      root.append(c);
    } else {
      const c = element("article", "glass brief-card");
      c.append(element("div", "t", "MARKETS"));
      c.append(element("p", "s", "Not connected in v1."));
      root.append(c);
    }
    const mail = Array.isArray(data.mail) ? data.mail : [];
    if (mail.length) {
      const c = element("article", "glass brief-card");
      c.append(element("div", "t", "MAIL"));
      c.append(element("p", "", mail.map((x) => [x.from, x.summary].filter(Boolean).join(": ")).join("\n")));
      root.append(c);
    } else {
      const c = element("article", "glass brief-card");
      c.append(element("div", "t", "MAIL"));
      c.append(element("p", "s", "Inbox not connected — Jarvis will not invent unread counts."));
      root.append(c);
    }
  }

  function renderHome(data) {
    $("heroTitle").textContent = greeting();
    $("spokenBrief").textContent = (data && data.spoken) || "No spoken briefing available yet.";
    const pending = Array.isArray(data && data.approvals) ? data.approvals.length : 0;
    $("phase").textContent = pending
      ? pending + " approval" + (pending === 1 ? "" : "s") + " waiting"
      : (data && data.generated_at ? "Brief updated" : "Standing by");
    renderAreas(data);
    renderToday(data);
    renderBriefCards(data);
  }

  function renderMemory(items) {
    const root = $("memoryList");
    root.replaceChildren();
    if (!Array.isArray(items) || !items.length) {
      root.append(element("div", "glass empty-card", "No memory entries from the API yet. Use Capture on Today to save a note."));
      return;
    }
    items.forEach((item) => {
      const card = element("article", "glass memory-card");
      card.append(element("h3", "", item.date || "Memory"));
      card.append(element("p", "", item.text || ""));
      root.append(card);
    });
  }

  function renderApprovals(items) {
    const root = $("approvalList");
    root.replaceChildren();
    if (!Array.isArray(items) || !items.length) {
      root.append(element("div", "glass empty-card", "No pending approvals."));
      return;
    }
    items.forEach((item) => {
      const card = element("article", "glass approval-card");
      card.append(element("h3", "", item.action || "Approval request"));
      card.append(element("p", "", item.preview || "No preview supplied."));
      card.append(element("p", "s", "Record-only in v1 — does not execute external actions."));
      const actions = element("div", "approval-actions");
      const reject = element("button", "btn-no", "Reject");
      const approve = element("button", "btn-yes", "Approve");
      reject.type = "button";
      approve.type = "button";
      reject.addEventListener("click", () => answerApproval(item.id, false, actions));
      approve.addEventListener("click", () => answerApproval(item.id, true, actions));
      actions.append(reject, approve);
      card.append(actions);
      root.append(card);
    });
  }

  async function loadBrief() {
    setStatus("Connecting", "busy");
    setAscii(true);
    $("spokenBrief").textContent = "Loading briefing…";
    try {
      const data = await request("/jarvis");
      state.brief = data;
      renderHome(data);
      renderMemory(data.memory);
      renderApprovals(data.approvals);
      setStatus("Connected");
      $("connStatus").textContent = "Connected. Latest briefing loaded.";
    } catch (error) {
      setStatus("Connection issue", "wait");
      $("spokenBrief").textContent = error.message || "Could not load briefing.";
      $("phase").textContent = "Offline";
      $("memoryList").replaceChildren(element("div", "glass empty-card", "Memory could not be loaded. " + (error.message || "")));
      $("approvalList").replaceChildren(element("div", "glass empty-card", "Approvals could not be loaded. " + (error.message || "")));
      $("connStatus").textContent = error.message || "Error";
    } finally {
      setAscii(false);
    }
  }

  async function answerApproval(id, approve, actions) {
    if (!id || state.busy.has(id)) return;
    state.busy.add(id);
    [...actions.querySelectorAll("button")].forEach((b) => { b.disabled = true; });
    try {
      const result = await request("/jarvis/approvals/" + encodeURIComponent(id), {
        method: "POST",
        body: { approve }
      });
      actions.replaceChildren(element("span", "s", result.status === "approved" ? "Approved (recorded only)." : "Rejected."));
      await loadBrief();
    } catch (error) {
      actions.append(element("span", "s", error.message));
      [...actions.querySelectorAll("button")].forEach((b) => { b.disabled = false; });
    } finally {
      state.busy.delete(id);
    }
  }

  async function captureNote() {
    const input = $("captureInput");
    const text = (input.value || "").trim();
    if (!text) { input.focus(); return; }
    const btn = $("captureSubmit");
    btn.disabled = true;
    $("captureHint").textContent = "Saving…";
    try {
      await request("/jarvis/log", { method: "POST", body: { text } });
      input.value = "";
      $("captureHint").textContent = "Saved to memory via /jarvis/log. Structured capture/items will replace this when the API is ready.";
      await loadBrief();
    } catch (error) {
      $("captureHint").textContent = error.message || "Save failed.";
    } finally {
      btn.disabled = false;
    }
  }

  function saveSettings() {
    const base = $("apiBase").value.trim();
    const token = $("apiToken").value.trim();
    try {
      const url = new URL(base);
      if (!["https:", "http:"].includes(url.protocol) ||
          (url.protocol === "http:" && !["localhost", "127.0.0.1"].includes(url.hostname))) {
        throw new Error("Enter a valid HTTPS API URL.");
      }
      if (!token) throw new Error("Enter your token.");
      localStorage.setItem(API_KEY, url.href.replace(/\/+$/, ""));
      localStorage.setItem(TOKEN_KEY, token);
      $("apiToken").value = "";
      $("connStatus").textContent = "Saved on this device. Testing…";
      loadBrief();
    } catch (error) {
      $("connStatus").textContent = error.message || "Invalid settings.";
    }
  }

  function setupClock() {
    const tick = () => {
      const now = new Date();
      $("clock").textContent = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      $("date").textContent = now.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" });
      $("heroTitle").textContent = greeting();
    };
    tick();
    setInterval(tick, 30000);
  }

  function setupTabs() {
    document.querySelectorAll(".tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        const name = tab.dataset.panel;
        document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("active", x === tab));
        document.querySelectorAll(".panel").forEach((x) => x.classList.toggle("active", x.id === "panel-" + name));
        if (name === "home" && !state.brief) loadBrief();
      });
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    $("apiBase").value = localStorage.getItem(API_KEY) || "";
    $("saveSettings").addEventListener("click", saveSettings);
    $("refreshBrief").addEventListener("click", loadBrief);
    $("captureSubmit").addEventListener("click", captureNote);
    $("captureClear").addEventListener("click", () => { $("captureInput").value = ""; });
    document.querySelectorAll(".area-card").forEach((card) => {
      card.addEventListener("click", () => {
        $("captureInput").placeholder = "Add a note for " + (card.dataset.area || "this area") + "…";
        $("captureInput").focus();
      });
    });
    setupTabs();
    setupClock();
    if (localStorage.getItem(API_KEY) && localStorage.getItem(TOKEN_KEY)) {
      loadBrief();
    } else {
      setStatus("Setup needed", "wait");
      $("phase").textContent = "Awaiting connection";
    }
    if ("serviceWorker" in navigator && location.protocol !== "file:") {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
  });
})();
