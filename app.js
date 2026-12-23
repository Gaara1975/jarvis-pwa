(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const API_KEY = "jarvis.apiBase";
  const TOKEN_KEY = "jarvis.token";
  const MUTE_KEY = "jarvis.mute";
  const state = {
    mute: localStorage.getItem(MUTE_KEY) === "1",
    mode: "idle",
    proposal: null,
    items: null,
    recognizing: false
  };

  const orb = {
    t: 0,
    reduce: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    intensity: 1
  };

  function setOrb(mode) {
    state.mode = mode || "idle";
    $("orbSystem").dataset.state = state.mode;
    const labels = {
      idle: "Standing by",
      listening: "Listening",
      thinking: "Thinking",
      speaking: "Speaking"
    };
    $("stateLabel").textContent = labels[state.mode] || "Standing by";
    orb.intensity = state.mode === "idle" ? 1 : state.mode === "listening" ? 1.25 : state.mode === "thinking" ? 1.45 : 1.6;
  }

  function drawOrb(ts) {
    const c = $("orbCanvas");
    if (!c) return;
    const ctx = c.getContext("2d");
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = c.clientWidth;
    if (c.width !== size * dpr) {
      c.width = size * dpr;
      c.height = size * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    const w = size, h = size, cx = w / 2, cy = h / 2;
    const t = (ts || 0) * 0.001;
    orb.t = t;
    ctx.clearRect(0, 0, w, h);

    const boost = orb.intensity;
    const pulse = 1 + Math.sin(t * (state.mode === "speaking" ? 6 : 2.2)) * 0.03 * boost;

    const haze = ctx.createRadialGradient(cx, cy, w * 0.08, cx, cy, w * 0.5);
    haze.addColorStop(0, `rgba(61,255,154,${0.18 * boost})`);
    haze.addColorStop(0.45, `rgba(61,255,154,${0.06 * boost})`);
    haze.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = haze;
    ctx.beginPath();
    ctx.arc(cx, cy, w * 0.5, 0, Math.PI * 2);
    ctx.fill();

    const rings = 14;
    for (let i = 0; i < rings; i++) {
      const p = i / rings;
      const baseR = w * (0.14 + p * 0.34) * pulse;
      const spin = t * (0.15 + p * 0.35) * (i % 2 ? -1 : 1) * (state.mode === "thinking" ? 2.4 : 1);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(spin);

      ctx.beginPath();
      ctx.strokeStyle = `rgba(61,255,154,${(0.55 - p * 0.35) * boost})`;
      ctx.lineWidth = 0.8 + (1 - p) * 1.2;
      ctx.setLineDash(i % 3 === 0 ? [4, 6, 2, 6] : i % 3 === 1 ? [1, 4] : []);
      ctx.ellipse(0, 0, baseR, baseR * (0.92 + (i % 5) * 0.02), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      if (i % 2 === 0) {
        const ticks = 18 + i * 2;
        for (let k = 0; k < ticks; k++) {
          const a = (k / ticks) * Math.PI * 2;
          const x1 = Math.cos(a) * (baseR - 2);
          const y1 = Math.sin(a) * (baseR - 2);
          const x2 = Math.cos(a) * (baseR + 3 + (k % 3));
          const y2 = Math.sin(a) * (baseR + 3 + (k % 3));
          ctx.beginPath();
          ctx.strokeStyle = `rgba(154,255,200,${0.25 * boost})`;
          ctx.lineWidth = 0.7;
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
      }

      if (i % 3 === 1) {
        ctx.beginPath();
        ctx.strokeStyle = `rgba(255,255,255,${0.12 * boost})`;
        ctx.lineWidth = 1.4;
        ctx.arc(0, 0, baseR * 1.02, spin, spin + 0.9);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * 0.08);
    for (let s = 0; s < 6; s++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.strokeStyle = `rgba(61,255,154,${0.12 * boost})`;
      ctx.lineWidth = 0.6;
      ctx.moveTo(w * 0.08, 0);
      ctx.lineTo(w * 0.42, 0);
      ctx.stroke();
    }
    ctx.restore();

    const coreR = w * 0.055 * pulse * (state.mode === "listening" ? 1.15 : 1);
    const coreGrad = ctx.createRadialGradient(cx - coreR * 0.3, cy - coreR * 0.3, 0, cx, cy, coreR * 2.2);
    coreGrad.addColorStop(0, "#ffffff");
    coreGrad.addColorStop(0.25, "#c8ffe0");
    coreGrad.addColorStop(0.55, "#3dff9a");
    coreGrad.addColorStop(1, "rgba(0,40,20,0)");
    ctx.beginPath();
    ctx.fillStyle = coreGrad;
    ctx.arc(cx, cy, coreR * 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.fillStyle = "#eafff4";
    ctx.shadowColor = "#3dff9a";
    ctx.shadowBlur = 22 * boost;
    ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    const pr = w * 0.1 * pulse;
    for (let i = 0; i < 12; i++) {
      const a = t * 1.8 + (i / 12) * Math.PI * 2;
      const px = cx + Math.cos(a) * pr;
      const py = cy + Math.sin(a) * pr * 0.7;
      ctx.beginPath();
      ctx.fillStyle = `rgba(154,255,200,${0.7 * boost})`;
      ctx.arc(px, py, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }

    if (!orb.reduce) requestAnimationFrame(drawOrb);
  }

  function speak(text) {
    if (state.mute || !text || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(String(text).slice(0, 500));
    u.rate = 1.02;
    u.onstart = () => setOrb("speaking");
    u.onend = () => setOrb("idle");
    u.onerror = () => setOrb("idle");
    window.speechSynthesis.speak(u);
  }

  let recognition = null;
  function setupMic() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return null;
    const r = new SR();
    r.lang = "en-US";
    r.interimResults = false;
    r.continuous = false;
    r.onstart = () => {
      state.recognizing = true;
      $("btnMic").setAttribute("aria-pressed", "true");
      setOrb("listening");
    };
    r.onend = () => {
      state.recognizing = false;
      $("btnMic").setAttribute("aria-pressed", "false");
      if (state.mode === "listening") setOrb("idle");
    };
    r.onerror = () => {
      state.recognizing = false;
      $("btnMic").setAttribute("aria-pressed", "false");
      setOrb("idle");
    };
    r.onresult = (ev) => {
      const text = (ev.results[0] && ev.results[0][0] && ev.results[0][0].transcript) || "";
      if (text) {
        $("cmdInput").value = text;
        handleCommand(text);
      }
    };
    return r;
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
        const map = { 401: "Token rejected.", 404: "Not found.", 409: "Already answered.", 503: "Server waking — retry." };
        throw new Error(map[res.status] || ("Error " + res.status));
      }
      return data;
    } catch (e) {
      if (e.name === "AbortError") throw new Error("Timed out — cold start?");
      if (e instanceof TypeError) throw new Error("Network/CORS error.");
      throw e;
    } finally { clearTimeout(t); }
  }

  function openPanel(title, nodeOrText) {
    $("panelTitle").textContent = title;
    const body = $("panelBody");
    body.replaceChildren();
    if (typeof nodeOrText === "string") body.textContent = nodeOrText;
    else if (nodeOrText) body.append(nodeOrText);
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
        const i = el("div", "item");
        i.append(el("div", "", "Yesterday"));
        i.append(el("div", "meta", d.yesterday));
        wrap.append(i);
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
          row.append(el("div", "meta", [label, item.area, item.due_at ? new Date(item.due_at).toLocaleString() : null].filter(Boolean).join(" · ")));
          wrap.append(row);
        });
      });
      if (!any) wrap.append(el("div", "empty", "No items yet."));
      openPanel("Today", wrap);
      setOrb("idle");
    } catch (e) {
      openPanel("Today", e.message);
      setOrb("idle");
    }
  }

  function showCapture(seed) {
    const wrap = el("div");
    const ta = document.createElement("textarea");
    ta.id = "capText";
    ta.placeholder = "Commitment, expense, or note…";
    ta.maxLength = 2000;
    if (seed) ta.value = seed;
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
      if (type === "kind") {
        input = document.createElement("select");
        ["task","event","expense","goal","shopping","fact"].forEach((k) => {
          const o = document.createElement("option"); o.value = k; o.textContent = k; if (k === value) o.selected = true; input.append(o);
        });
      } else if (type === "area") {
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
    field("Kind", "pKind", p.kind || "task", "kind");
    field("Area", "pArea", p.area || "general", "area");
    field("Notes", "pNotes", p.notes || "", "ta");
    field("Due (ISO)", "pDue", p.due_at || "");
    field("Amount ₦", "pAmt", p.amount_ngn != null ? String(p.amount_ngn) : "");
    const row = el("div", "row");
    const cancel = el("button", "btn", "Cancel");
    cancel.type = "button";
    cancel.onclick = () => showCapture();
    const ok = el("button", "btn primary", "Confirm & save");
    ok.type = "button";
    ok.onclick = () => confirmItem(ok);
    row.append(cancel, ok);
    wrap.append(row);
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
      openPanel("Saved", "Item stored.");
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
    base.value = localStorage.getItem(API_KEY) || "";
    base.placeholder = "https://your-jarvis-api.onrender.com";
    wrap.append(base);
    wrap.append(el("label", "", "X-Jarvis-Token"));
    const tok = document.createElement("input");
    tok.type = "password";
    tok.autocomplete = "new-password";
    tok.placeholder = localStorage.getItem(TOKEN_KEY) ? "Saved token (enter again to replace)" : "Paste your private token";
    wrap.append(tok);

    const status = el("div", "meta", "Connection not tested.");
    status.style.marginTop = "10px";
    const row = el("div", "row");
    const save = el("button", "btn primary", "Save & test");
    save.type = "button";
    save.onclick = async () => {
      save.disabled = true;
      status.textContent = "Checking API connection…";
      try {
        const u = new URL(base.value.trim());
        if (u.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(u.hostname)) {
          throw new Error("Use an HTTPS API URL.");
        }
        const token = tok.value.trim() || localStorage.getItem(TOKEN_KEY) || "";
        if (!token) throw new Error("Enter your private API token.");
        localStorage.setItem(API_KEY, u.href.replace(/\\/+$/, ""));
        localStorage.setItem(TOKEN_KEY, token);
        const result = await request("/jarvis/items");
        const todayCount = Array.isArray(result.today) ? result.today.length : 0;
        const upcomingCount = Array.isArray(result.upcoming) ? result.upcoming.length : 0;
        const unscheduledCount = Array.isArray(result.unscheduled) ? result.unscheduled.length : 0;
        status.textContent = "Connected. " + (todayCount + upcomingCount + unscheduledCount) + " open items received.";
        openPanel("Settings", wrap);
      } catch (e) {
        status.textContent = "Connection failed: " + e.message;
      } finally {
        save.disabled = false;
      }
    };
    row.append(save);
    wrap.append(row, status);
    openPanel("Settings", wrap);
  }

  function handleCommand(text) {
    showCapture(text);
    setTimeout(() => {
      const ta = $("capText");
      if (ta) startCapture(ta, $("panelBody"));
    }, 40);
  }

  document.addEventListener("DOMContentLoaded", () => {
    recognition = setupMic();
    $("panelClose").onclick = closePanel;
    $("btnBrief").onclick = showBrief;
    $("btnToday").onclick = showToday;
    $("btnCapture").onclick = () => showCapture();
    $("btnSettings").onclick = showSettings;
    $("btnMute").onclick = () => {
      state.mute = !state.mute;
      localStorage.setItem(MUTE_KEY, state.mute ? "1" : "0");
      $("btnMute").setAttribute("aria-pressed", state.mute ? "true" : "false");
      $("btnMute").textContent = state.mute ? "Unmute" : "Mute";
      if (state.mute && window.speechSynthesis) window.speechSynthesis.cancel();
    };
    if (state.mute) {
      $("btnMute").textContent = "Unmute";
      $("btnMute").setAttribute("aria-pressed", "true");
    }
    $("btnMic").onclick = () => {
      if (!recognition) {
        openPanel("Mic", "Speech recognition not supported in this browser. Type instead.");
        return;
      }
      if (state.recognizing) {
        try { recognition.stop(); } catch {}
        return;
      }
      try { recognition.start(); } catch (e) {
        openPanel("Mic", "Could not start microphone: " + (e.message || "error"));
      }
    };
    $("commandForm").onsubmit = (e) => {
      e.preventDefault();
      const text = $("cmdInput").value.trim();
      if (!text) return;
      $("cmdInput").value = "";
      handleCommand(text);
    };
    $("cmdInput").addEventListener("focus", () => { if (!state.recognizing) setOrb("listening"); });
    $("cmdInput").addEventListener("blur", () => {
      if (state.mode === "listening" && !state.recognizing) setOrb("idle");
    });
    requestAnimationFrame(drawOrb);
    setOrb("idle");
  });
})();
