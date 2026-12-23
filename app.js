(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const API_KEY = "jarvis.apiBase";
  const TOKEN_KEY = "jarvis.token";
  const MUTE_KEY = "jarvis.mute";
  const state = { mute: localStorage.getItem(MUTE_KEY) === "1", busy: false, proposal: null, items: null };

  function setOrb(mode) {
    $("orbSystem").dataset.state = mode || "idle";
    const labels = { idle: "Standing by", listening: "Listening", thinking: "Thinking", speaking: "Speaking" };
    $("stateLabel").textContent = labels[mode] || "Standing by";
  }

  function speak(text) {
    if (state.mute || !text || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(String(text).slice(0, 400));
    u.rate = 1.02;
    u.onstart = () => setOrb("speaking");
    u.onend = () => setOrb("idle");
    window.speechSynthesis.speak(u);
  }

  function config() {
    const base = localStorage.getItem(API_KEY) || "";
    const token = localStorage.getItem(TOKEN_KEY) || "";
    if (!base || !token) throw new Error("Set API URL and token in Settings.");
    const url = new URL(base);
    if (url.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(url.hostname)) {
      throw new Error("Use HTTPS API URL.");
    }
    return { base: url.href.replace(/\/+$/, ""), token };
  }

  async function request(path, options = {}) {
    const cfg = config();
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 130000);
    try {
      const res = await fetch(cfg.base + path, {
        method: options.method || "GET",
        headers: {
          "X-Jarvis-Token": cfg.token,
          ...(options.body ? { "Content-Type": "application/json" } : {})
        },
        body: options.body ? JSON.stringify(options.body) : undefined,
        cache: "no-store",
        signal: ctrl.signal
      });
      const raw = await res.text();
      let data = {};
      try { data = raw ? JSON.parse(raw) : {}; } catch {}
      if (!res.ok) {
        const map = { 401: "Token rejected.", 404: "Not found.", 409: "Already answered.", 503: "Server waking — retry shortly." };
        throw new Error(map[res.status] || ("Error " + res.status));
      }
      return data;
    } catch (e) {
      if (e.name === "AbortError") throw new Error("Timed out — server may be cold-starting.");
      if (e instanceof TypeError) throw new Error("Network/CORS error.");
      throw e;
    } finally { clearTimeout(t); }
  }

  function openPanel(title, htmlOrNode) {
    $("panelTitle").textContent = title;
    const body = $("panelBody");
    body.replaceChildren();
    if (typeof htmlOrNode === "string") body.textContent = htmlOrNode;
    else if (htmlOrNode) body.append(htmlOrNode);
    $("panel").hidden = false;
  }
  function closePanel() { $("panel").hidden = true; }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  async function showBrief() {
    setOrb("thinking");
    openPanel("Brief", "Loading…");
    try {
      const d = await request("/jarvis");
      const wrap = el("div");
      wrap.append(el("div", "", d.spoken || "No spoken brief."));
      if (d.yesterday) {
        wrap.append(el("div", "item"));
        const i = wrap.lastChild;
        i.append(el("div", "", "Yesterday"));
        i.append(el("div", "meta", d.yesterday));
      }
      openPanel("Brief", wrap);
      speak(d.spoken || "Brief ready.");
    } catch (e) {
      openPanel("Brief", e.message);
      setOrb("idle");
    }
  }

  async function showToday() {
    setOrb("thinking");
    openPanel("Today", "Loading…");
    try {
      const d = await request("/jarvis/items");
      state.items = d;
      const wrap = el("div");
      const sections = [
        ["Today", d.today || []],
        ["Upcoming", d.upcoming || []],
        ["Unscheduled", d.unscheduled || []]
      ];
      let any = false;
      sections.forEach(([label, list]) => {
        if (!list.length) {
          const empty = el("div", "item");
          empty.append(el("div", "", label));
          empty.append(el("div", "meta", "None"));
          wrap.append(empty);
          return;
        }
        any = true;
        list.forEach((item) => {
          const row = el("div", "item");
          row.append(el("div", "", item.title || "Untitled"));
          const meta = [label, item.area, item.due_at ? new Date(item.due_at).toLocaleString() : null, item.amount_ngn != null ? "₦" + item.amount_ngn : null]
            .filter(Boolean).join(" · ");
          row.append(el("div", "meta", meta));
          wrap.append(row);
        });
      });
      if (!any) wrap.append(el("div", "empty", "No items yet. Use Capture."));
      openPanel("Today", wrap);
      setOrb("idle");
    } catch (e) {
      openPanel("Today", e.message + " — retry via Today button.");
      setOrb("idle");
    }
  }

  function showCapture() {
    const wrap = el("div");
    const ta = document.createElement("textarea");
    ta.id = "capText";
    ta.placeholder = "Tell Jarvis a commitment, expense, or note…";
    ta.maxLength = 2000;
    wrap.append(ta);
    const row = el("div", "row");
    const go = el("button", "btn primary", "Review");
    go.type = "button";
    go.onclick = () => startCapture(ta, wrap);
    row.append(go);
    wrap.append(row);
    const hint = el("div", "meta", "Nothing is saved until you confirm.");
    hint.id = "capHint";
    wrap.append(hint);
    openPanel("Capture", wrap);
  }

  async function startCapture(ta, wrap) {
    const text = (ta.value || "").trim();
    if (!text) return;
    setOrb("thinking");
    $("capHint").textContent = "Parsing…";
    try {
      const data = await request("/jarvis/capture", { method: "POST", body: { text } });
      const p = data.proposal || data;
      if (!p || !p.title) throw new Error("No proposal returned.");
      state.proposal = p;
      renderProposal(wrap, p);
      setOrb("idle");
    } catch (e) {
      $("capHint").textContent = e.message;
      setOrb("idle");
    }
  }

  function renderProposal(wrap, p) {
    wrap.replaceChildren();
    wrap.append(el("div", "meta", "Review before saving"));
    function field(label, id, value, type) {
      wrap.append(el("label", "", label));
      let input;
      if (type === "select-kind") {
        input = document.createElement("select");
        ["task","event","expense","goal","shopping","fact"].forEach((k) => {
          const o = document.createElement("option"); o.value = k; o.textContent = k; if (k === value) o.selected = true; input.append(o);
        });
      } else if (type === "select-area") {
        input = document.createElement("select");
        ["study","football","relationships","finance","shopping","meals","routines","general"].forEach((k) => {
          const o = document.createElement("option"); o.value = k; o.textContent = k; if (k === value) o.selected = true; input.append(o);
        });
      } else if (type === "ta") {
        input = document.createElement("textarea"); input.value = value || "";
      } else {
        input = document.createElement("input"); input.value = value || "";
      }
      input.id = id;
      wrap.append(input);
    }
    field("Title", "pTitle", p.title);
    field("Kind", "pKind", p.kind || "task", "select-kind");
    field("Area", "pArea", p.area || "general", "select-area");
    field("Notes", "pNotes", p.notes || "", "ta");
    field("Due (ISO)", "pDue", p.due_at || "");
    field("Amount ₦", "pAmt", p.amount_ngn != null ? String(p.amount_ngn) : "");
    const row = el("div", "row");
    const cancel = el("button", "btn", "Cancel");
    cancel.type = "button";
    cancel.onclick = () => { state.proposal = null; showCapture(); };
    const ok = el("button", "btn primary", "Confirm & save");
    ok.type = "button";
    ok.onclick = () => confirmItem(ok);
    row.append(cancel, ok);
    wrap.append(row);
    wrap.append(el("div", "meta", "Confirm writes via POST /jarvis/items."));
  }

  async function confirmItem(btn) {
    btn.disabled = true;
    setOrb("thinking");
    try {
      const amountRaw = $("pAmt").value.trim();
      let amount = null;
      if (amountRaw) {
        amount = Number(amountRaw);
        if (Number.isNaN(amount)) throw new Error("Amount must be a number.");
      }
      const body = {
        confirmed: true,
        title: $("pTitle").value.trim(),
        kind: $("pKind").value,
        area: $("pArea").value,
        notes: $("pNotes").value.trim() || null,
        due_at: $("pDue").value.trim() || null,
        amount_ngn: amount
      };
      if (!body.title) throw new Error("Title required.");
      await request("/jarvis/items", { method: "POST", body });
      state.proposal = null;
      openPanel("Saved", "Item stored. Open Today to see it.");
      speak("Saved.");
      setOrb("idle");
    } catch (e) {
      openPanel("Capture", e.message + " — nothing stored.");
      setOrb("idle");
    }
  }

  function showSettings() {
    const wrap = el("div");
    wrap.append(el("label", "", "API base URL"));
    const base = document.createElement("input");
    base.id = "setBase"; base.value = localStorage.getItem(API_KEY) || "";
    base.placeholder = "https://jarvis-api-0zb8.onrender.com";
    wrap.append(base);
    wrap.append(el("label", "", "X-Jarvis-Token"));
    const tok = document.createElement("input");
    tok.id = "setTok"; tok.type = "password"; tok.placeholder = "token";
    wrap.append(tok);
    const row = el("div", "row");
    const save = el("button", "btn primary", "Save");
    save.type = "button";
    save.onclick = () => {
      try {
        const u = new URL(base.value.trim());
        if (!tok.value.trim()) throw new Error("Token required");
        localStorage.setItem(API_KEY, u.href.replace(/\/+$/, ""));
        localStorage.setItem(TOKEN_KEY, tok.value.trim());
        openPanel("Settings", "Saved on this device.");
      } catch (e) {
        openPanel("Settings", e.message || "Invalid settings.");
      }
    };
    row.append(save);
    wrap.append(row);
    wrap.append(el("div", "meta", "Token stays in localStorage only."));
    openPanel("Settings", wrap);
  }

  function drawCanvas() {
    const c = $("orbCanvas");
    if (!c || !c.getContext) return;
    const ctx = c.getContext("2d");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame;
    const paint = (t) => {
      const w = c.width, h = c.height, cx = w/2, cy = h/2;
      ctx.clearRect(0, 0, w, h);
      const pulse = 1 + Math.sin(t / 900) * 0.02;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.strokeStyle = `rgba(255,154,46,${0.12 - i * 0.03})`;
        ctx.lineWidth = 1;
        const r = (Math.min(w,h) * 0.38 * pulse) * (1 + i * 0.08);
        ctx.ellipse(cx, cy, r, r * 0.55, t/4000 + i, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (!reduce) frame = requestAnimationFrame(paint);
    };
    frame = requestAnimationFrame(paint);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) cancelAnimationFrame(frame);
      else if (!reduce) frame = requestAnimationFrame(paint);
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    $("panelClose").onclick = closePanel;
    $("btnBrief").onclick = showBrief;
    $("btnToday").onclick = showToday;
    $("btnCapture").onclick = showCapture;
    $("btnSettings").onclick = showSettings;
    $("btnMute").onclick = () => {
      state.mute = !state.mute;
      localStorage.setItem(MUTE_KEY, state.mute ? "1" : "0");
      $("btnMute").setAttribute("aria-pressed", state.mute ? "true" : "false");
      $("btnMute").textContent = state.mute ? "Unmute" : "Mute";
      if (state.mute) window.speechSynthesis && window.speechSynthesis.cancel();
    };
    if (state.mute) {
      $("btnMute").textContent = "Unmute";
      $("btnMute").setAttribute("aria-pressed", "true");
    }
    $("commandForm").onsubmit = (e) => {
      e.preventDefault();
      const text = $("cmdInput").value.trim();
      if (!text) return;
      $("cmdInput").value = "";
      showCapture();
      setTimeout(() => {
        const ta = $("capText");
        if (ta) { ta.value = text; startCapture(ta, $("panelBody")); }
      }, 50);
    };
    $("cmdInput").addEventListener("focus", () => setOrb("listening"));
    $("cmdInput").addEventListener("blur", () => {
      if ($("orbSystem").dataset.state === "listening") setOrb("idle");
    });
    drawCanvas();
    setOrb("idle");
  });
})();
