(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const state = { brief: null, busy: new Set(), activeApproval: null };
  const API_KEY = "jarvis.apiBase";
  const TOKEN_KEY = "jarvis.token";

  function setStatus(text, mode = "") {
    $("statusText").textContent = text;
    $("dot").className = "orb-dot" + (mode ? " " + mode : "");
  }
  function message(target, text, kind = "empty") {
    const node = $(target);
    node.replaceChildren();
    node.className = kind;
    node.textContent = text;
  }
  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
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
        headers: { "X-Jarvis-Token": cfg.token, ...(options.body ? { "Content-Type": "application/json" } : {}) },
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
          503: "Jarvis is temporarily unavailable."
        };
        throw new Error(known[response.status] || ("Server returned " + response.status + "."));
      }
      return data;
    } catch (error) {
      if (error.name === "AbortError") throw new Error("The server took too long to respond. It may be waking from sleep — wait a minute and retry.");
      if (error instanceof TypeError) throw new Error("Could not reach the API. Check your connection, API URL and server CORS settings.");
      throw error;
    } finally { clearTimeout(timeout); }
  }
  function showError(target, error) {
    message(target, error.message || "Something went wrong. Try again.", "empty error");
    setStatus("Connection issue", "wait");
  }
  function addCard(parent, title, body, meta) {
    const card = element("article", "card");
    card.append(element("div", "t", title));
    if (meta) card.append(element("div", "s", meta));
    card.append(element("div", "", body || "Not available yet."));
    parent.append(card);
  }
  function renderHome(data) {
    const chat = $("chat");
    chat.replaceChildren();
    chat.className = "";
    addCard(chat, "TODAY'S BRIEF", data.spoken || "No briefing is available yet.", data.generated_at ? "Updated " + new Date(data.generated_at).toLocaleString() : "");
    if (data.yesterday) addCard(chat, "YESTERDAY", data.yesterday);
    const today = Array.isArray(data.today) ? data.today : [];
    if (today.length) {
      const list = element("article", "card");
      list.append(element("div", "t", "UP NEXT"));
      today.forEach(item => list.append(element("p", "", [item.time, item.title].filter(Boolean).join(" · ") || "Untitled item")));
      chat.append(list);
    } else addCard(chat, "TODAY", "No tasks or events are connected in v1.");
    const markets = Array.isArray(data.markets) ? data.markets : [];
    if (markets.length) addCard(chat, "MARKETS", markets.map(x => [x.symbol, x.price ?? "—", x.outlook].filter(Boolean).join(" · ")).join("\n"));
    const mail = Array.isArray(data.mail) ? data.mail : [];
    if (mail.length) addCard(chat, "MAIL", mail.map(x => [x.from, x.summary].filter(Boolean).join(": ")).join("\n"));
    const pending = Array.isArray(data.approvals) ? data.approvals.length : 0;
    $("phase").textContent = pending ? pending + " approval" + (pending === 1 ? "" : "s") + " waiting" : "Standing by";
  }
  function renderMemory(items) {
    const root = $("memoryList");
    root.replaceChildren();
    const composer = element("section", "memory-compose");
    const noteInput = document.createElement("textarea");
    noteInput.maxLength = 4000;
    noteInput.rows = 3;
    noteInput.placeholder = "Write a note to save to Jarvis memory…";
    noteInput.setAttribute("aria-label", "New memory note");
    const save = element("button", "btn-yes", "Save note");
    save.type = "button";
    save.addEventListener("click", async () => {
      const text = noteInput.value.trim();
      if (!text) { noteInput.focus(); return; }
      if (!window.confirm("Save this note to your Jarvis memory?")) return;
      save.disabled = true;
      try {
        await request("/jarvis/log", { method: "POST", body: { text } });
        noteInput.value = "";
        await loadBrief();
        $("connStatus").textContent = "Memory note saved.";
      } catch (error) {
        $("connStatus").textContent = error.message;
        save.disabled = false;
      }
    });
    composer.append(element("h3", "", "ADD A MEMORY"), noteInput, save);
    root.append(composer);
    if (!Array.isArray(items) || !items.length) {
      root.append(element("div", "empty", "No memory entries are available from the API yet."));
      return;
    }
    items.forEach(item => {
      const card = element("article", "memory-card");
      card.append(element("h3", "", item.date || "Memory"));
      card.append(element("p", "", item.text || ""));
      root.append(card);
    });
  }
  function renderApprovals(items) {
    const root = $("approvalList");
    root.replaceChildren();
    if (!Array.isArray(items) || !items.length) {
      message("approvalList", "No pending approvals.");
      return;
    }
    items.forEach(item => {
      const card = element("article", "approval-card");
      card.append(element("h3", "", item.action || "Approval request"));
      card.append(element("p", "", item.preview || "No preview supplied."));
      card.append(element("p", "s", "Record-only in v1. Approving does not send or execute anything."));
      const actions = element("div", "approval-actions");
      const reject = element("button", "btn-no", "Reject");
      const approve = element("button", "btn-yes", "Approve");
      [reject, approve].forEach(btn => {
        btn.type = "button";
        btn.addEventListener("click", () => answerApproval(item.id, btn === approve, actions));
      });
      actions.append(reject, approve);
      card.append(actions);
      root.append(card);
    });
  }
  async function loadBrief() {
    setStatus("Connecting", "busy");
    message("chat", "Loading your briefing…");
    try {
      const data = await request("/jarvis");
      state.brief = data;
      renderHome(data);
      renderMemory(data.memory);
      renderApprovals(data.approvals);
      setStatus("Connected");
      $("connStatus").textContent = "Connected. Latest briefing loaded.";
    } catch (error) {
      showError("chat", error);
      message("memoryList", "Memory could not be loaded. " + error.message, "empty error");
      message("approvalList", "Approvals could not be loaded. " + error.message, "empty error");
      $("connStatus").textContent = error.message;
    }
  }
  async function answerApproval(id, approve, actions) {
    if (!id || state.busy.has(id)) return;
    state.busy.add(id);
    [...actions.querySelectorAll("button")].forEach(b => b.disabled = true);
    try {
      const result = await request("/jarvis/approvals/" + encodeURIComponent(id), { method: "POST", body: { approve } });
      actions.replaceChildren(element("span", "s", result.status === "approved" ? "Approved (recorded only)." : "Rejected."));
      await loadBrief();
    } catch (error) {
      actions.append(element("span", "s", error.message));
      [...actions.querySelectorAll("button")].forEach(b => b.disabled = false);
    } finally { state.busy.delete(id); }
  }
  function saveSettings() {
    const base = $("apiBase").value.trim();
    const token = $("apiToken").value.trim();
    try {
      const url = new URL(base);
      if (!["https:", "http:"].includes(url.protocol) || (url.protocol === "http:" && !["localhost", "127.0.0.1"].includes(url.hostname))) throw new Error();
      if (!token) throw new Error("Enter your token.");
      localStorage.setItem(API_KEY, url.href.replace(/\/+$/, ""));
      localStorage.setItem(TOKEN_KEY, token);
      $("apiToken").value = "";
      $("connStatus").textContent = "Connection details saved on this device. Testing…";
      loadBrief();
    } catch (error) {
      $("connStatus").textContent = error.message || "Enter a valid HTTPS API URL.";
    }
  }
  function setupClock() {
    const tick = () => {
      const now = new Date();
      $("clock").textContent = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      $("date").textContent = now.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" });
    };
    tick();
    setInterval(tick, 30000);
  }
  function setupTabs() {
    document.querySelectorAll(".tab").forEach(tab => tab.addEventListener("click", () => {
      const name = tab.dataset.panel;
      document.querySelectorAll(".tab").forEach(x => x.classList.toggle("active", x === tab));
      document.querySelectorAll(".panel").forEach(x => x.classList.toggle("active", x.id === "panel-" + name));
      if (name === "home" && !state.brief) loadBrief();
    }));
  }
  function setupOrb() {
    const canvas = $("orb");
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext("2d");
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize, { passive: true });
    let frame;
    const draw = (time) => {
      const w = canvas.clientWidth, h = canvas.clientHeight, cx = w / 2, cy = h / 2;
      ctx.clearRect(0, 0, w, h);
      const pulse = 1 + Math.sin(time / 900) * 0.025;
      const radius = Math.min(w, h) * 0.31 * pulse;
      const glow = ctx.createRadialGradient(cx, cy, radius * .15, cx, cy, radius * 1.45);
      glow.addColorStop(0, "rgba(56,213,255,.22)");
      glow.addColorStop(.65, "rgba(56,213,255,.07)");
      glow.addColorStop(1, "rgba(56,213,255,0)");
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, radius * 1.45, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(56,213,255,.75)"; ctx.lineWidth = 1.2;
      for (let ring = 0; ring < 3; ring++) {
        ctx.beginPath(); ctx.ellipse(cx, cy, radius * (1 + ring * .13), radius * (.45 + ring * .12), time / 4500 + ring, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = "#b7f4ff"; ctx.shadowColor = "#38d5ff"; ctx.shadowBlur = 22;
      ctx.beginPath(); ctx.arc(cx, cy, 3.5, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) cancelAnimationFrame(frame);
      else if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) frame = requestAnimationFrame(draw);
    });
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("apiBase").value = localStorage.getItem(API_KEY) || "";
    $("saveSettings").addEventListener("click", saveSettings);
    document.querySelectorAll('[data-act="brief"], [data-act="refresh"]').forEach(btn => btn.addEventListener("click", loadBrief));
    setupTabs();
    setupClock();
    setupOrb();
    if (localStorage.getItem(API_KEY) && localStorage.getItem(TOKEN_KEY)) loadBrief();
    else {
      setStatus("Setup needed", "wait");
      message("chat", "Connect your remote Jarvis API in Settings to load your briefing.");
      $("phase").textContent = "Awaiting connection";
    }
    if ("serviceWorker" in navigator && location.protocol !== "file:") {
      navigator.serviceWorker.register("./sw.js").catch(error => console.warn("Service worker registration failed:", error));
    }
  });
})();