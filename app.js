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
    recognizing: false,
    speechPrimed: false
  };

  const orb = {
    reduce: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    intensity: 1,
    lastFrame: 0,
    raf: 0,
    visible: true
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
    orb.intensity =
      state.mode === "idle" ? 1 :
      state.mode === "listening" ? 1.25 :
      state.mode === "thinking" ? 1.45 : 1.6;
    if (orb.reduce) drawOrb(performance.now(), true);
  }

  function drawOrb(ts, force) {
    if (!orb.visible && !force) return;
    if (!force && ts - orb.lastFrame < 33) {
      orb.raf = requestAnimationFrame(drawOrb);
      return;
    }
    orb.lastFrame = ts;

    const c = $("orbCanvas");
    if (!c) return;
    const ctx = c.getContext("2d");
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = c.clientWidth || 320;
    if (c.width !== size * dpr) {
      c.width = size * dpr;
      c.height = size * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    const w = size, cx = w / 2, cy = w / 2;
    const t = ts * 0.001;
    ctx.clearRect(0, 0, w, w);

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

    const rings = 12;
    for (let i = 0; i < rings; i++) {
      const p = i / rings;
      const baseR = w * (0.14 + p * 0.34) * pulse;
      const spin = orb.reduce ? 0 : t * (0.15 + p * 0.35) * (i % 2 ? -1 : 1) * (state.mode === "thinking" ? 2.4 : 1);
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
        const ticks = 12 + i;
        for (let k = 0; k < ticks; k++) {
          const a = (k / ticks) * Math.PI * 2;
          ctx.beginPath();
          ctx.strokeStyle = `rgba(154,255,200,${0.22 * boost})`;
          ctx.lineWidth = 0.7;
          ctx.moveTo(Math.cos(a) * (baseR - 2), Math.sin(a) * (baseR - 2));
          ctx.lineTo(Math.cos(a) * (baseR + 3), Math.sin(a) * (baseR + 3));
          ctx.stroke();
        }
      }
      ctx.restore();
    }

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

    if (!orb.reduce && orb.visible) {
      orb.raf = requestAnimationFrame(drawOrb);
    }
  }

  function startOrbLoop() {
    cancelAnimationFrame(orb.raf);
    orb.raf = requestAnimationFrame(drawOrb);
  }

  document.addEventListener("visibilitychange", () => {
    orb.visible = !document.hidden;
    if (orb.visible && !orb.reduce) startOrbLoop();
    else cancelAnimationFrame(orb.raf);
  });

  function primeSpeech() {
    if (state.speechPrimed || !window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(" ");
    u.volume = 0;
    window.speechSynthesis.speak(u);
    state.speechPrimed = true;
  }

  function speak(text) {
    if (state.mute || !text || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const parts = String(text).match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [String(text)];
    let i = 0;
    const next = () => {
      if (i >= parts.length) {
        setOrb("idle");
        return;
      }
      const chunk = parts[i++].trim();
      if (!chunk) { next(); return; }
      const u = new SpeechSynthesisUtterance(chunk);
      u.rate = 1.02;
      u.onstart = () => setOrb("speaking");
      u.onend = next;
      u.onerror = next;
      window.speechSynthesis.speak(u);
    };
    next();
  }

  let recognition = null;
  function setupMic() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return null;
    const r = new SR();
    r.lang = "en-NG";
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
        const msg = (data && (data.error || data.message)) ||
          ({ 401: "Token rejected.", 404: "Not found.", 409: "Already answered.", 503: "Server waking — retry." }[res.status]) ||
          ("Error " + res.status);
        throw new Error(msg);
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
    primeSpeech();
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

  async function showToday(status = "open") {
    setOrb("thinking");
    openPanel("Today", "Loading…");
    try {
      const d = await request("/jarvis/items?status=" + encodeURIComponent(status));
      if (status === "open") state.items = d;
      const wrap = el("div");
      const tabs = el("div", "row item-tabs");
      [["open","Open"],["done","Done"],["archived","Archived"]].forEach(([value,label]) => {
        const tab = el("button", "btn small" + (status === value ? " primary" : ""), label);
        tab.type = "button";
        tab.setAttribute("aria-pressed", status === value ? "true" : "false");
        tab.onclick = () => showToday(value);
        tabs.append(tab);
      });
      wrap.append(tabs);

      if (status === "open") {
        const sections = [["Today", d.today || []],["Upcoming", d.upcoming || []],["Unscheduled", d.unscheduled || []]];
        let any = false;
        sections.forEach(([label,list]) => {
          if (!list.length) return;
          any = true;
          const heading = el("div", "section-label", label);
          wrap.append(heading);
          list.forEach(item => wrap.append(renderItemRow(item, true)));
        });
        if (!any) wrap.append(el("div", "empty", "No open items."));
      } else {
        const list = d.items || [];
        if (!list.length) wrap.append(el("div", "empty", status === "done" ? "No completed items." : "Archive is empty."));
        list.forEach(item => wrap.append(renderItemRow(item, false)));
      }
      openPanel(status === "open" ? "Today" : status === "done" ? "Completed" : "Archive", wrap);
      setOrb("idle");
    } catch (e) {
      openPanel("Today", e.message);
      setOrb("idle");
    }
  }

  function renderItemRow(item, active) {
    const row = el("div", "item");
    row.append(el("div", "", item.title || "Untitled"));
    const due = item.due_at ? new Date(item.due_at).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" }) : "No date";
    row.append(el("div", "meta", [item.area, due].filter(Boolean).join(" · ")));
    if (active) {
      const actions = el("div", "row item-actions");
      const edit = el("button", "btn small", "Edit");
      edit.type = "button";
      edit.onclick = () => showItemEditor(item);
      const done = el("button", "btn small", "Complete");
      done.type = "button";
      done.onclick = () => transitionItem(item.id, "complete", done);
      const archive = el("button", "btn small", "Archive");
      archive.type = "button";
      archive.onclick = () => transitionItem(item.id, "archive", archive);
      actions.append(edit, done, archive);
      row.append(actions);
    }
    return row;
  }

  function showItemEditor(item) {
    const wrap = el("div");
    wrap.append(el("div", "meta", "Edit item details. Save to apply changes."));
    const field = (label, id, value, type) => {
      wrap.append(el("label", "", label));
      let input;
      if (type === "kind" || type === "area") {
        input = document.createElement("select");
        const values = type === "kind"
          ? ["task","event","expense","goal","shopping","fact"]
          : ["study","football","relationships","finance","shopping","meals","routines","general"];
        values.forEach(value => {
          const option = el("option", "", value);
          option.value = value;
          option.selected = value === (item[type] || (type === "kind" ? "task" : "general"));
          input.append(option);
        });
      } else if (type === "notes") {
        input = document.createElement("textarea");
        input.value = value || "";
      } else if (type === "due") {
        input = document.createElement("input");
        input.type = "datetime-local";
        input.value = localFromISO(value);
      } else {
        input = document.createElement("input");
        input.value = value == null ? "" : String(value);
      }
      input.id = id;
      wrap.append(input);
    };
    field("Title", "eTitle", item.title, "text");
    field("Kind", "eKind", item.kind, "kind");
    field("Area", "eArea", item.area, "area");
    field("Notes", "eNotes", item.notes, "notes");
    field("Due (Lagos)", "eDue", item.due_at, "due");
    field("Amount ₦", "eAmount", item.amount_ngn, "text");
    const actions = el("div", "row");
    const cancel = el("button", "btn small", "Cancel");
    cancel.type = "button";
    cancel.onclick = () => showToday();
    const save = el("button", "btn primary small", "Save changes");
    save.type = "button";
    save.onclick = () => saveItemEdit(item.id, save);
    actions.append(cancel, save);
    wrap.append(actions);
    openPanel("Edit item", wrap);
  }

  async function saveItemEdit(id, button) {
    button.disabled = true;
    try {
      const amountRaw = $("eAmount").value.trim();
      const body = {
        confirmed: true,
        title: $("eTitle").value.trim(),
        kind: $("eKind").value,
        area: $("eArea").value,
        notes: $("eNotes").value.trim() || null,
        due_at: lagosISOFromLocal($("eDue").value),
        amount_ngn: amountRaw ? Number(amountRaw) : null
      };
      if (!body.title) throw new Error("Title required.");
      if (amountRaw && !Number.isFinite(body.amount_ngn)) throw new Error("Amount must be a valid number.");
      await request("/jarvis/items/" + encodeURIComponent(id), { method: "PATCH", body });
      await showToday();
    } catch (e) {
      openPanel("Edit item", e.message);
    } finally {
      button.disabled = false;
    }
  }

  async function transitionItem(id, action, button) {
    button.disabled = true;
    try {
      await request("/jarvis/items/" + encodeURIComponent(id) + "/" + action, {
        method: "POST", body: { confirmed: true }
      });
      await showToday();
    } catch (e) {
      openPanel("Today", e.message);
    } finally {
      button.disabled = false;
    }
  }

  function showCapture(seed) {
    const wrap = el("div");
    wrap.append(el("div", "meta", "Saves a note/commitment after you confirm — not a general question bot."));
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

  function lagosISOFromLocal(localVal) {
    if (!localVal) return null;
    return localVal.length === 16 ? localVal + ":00+01:00" : localVal + "+01:00";
  }

  function localFromISO(iso) {
    if (!iso) return "";
    try {
      const d = new Date(iso);
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Africa/Lagos",
        year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", hour12: false
      }).formatToParts(d);
      const get = (t) => (parts.find((p) => p.type === t) || {}).value || "";
      return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
    } catch {
      return "";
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
      } else if (type === "datetime") {
        input = document.createElement("input");
        input.type = "datetime-local";
        input.value = localFromISO(value);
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
    field("Due (Lagos)", "pDue", p.due_at || "", "datetime");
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
        due_at: lagosISOFromLocal($("pDue").value),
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
    base.placeholder = "https://…";
    wrap.append(base);
    wrap.append(el("label", "", "X-Jarvis-Token"));
    const tok = document.createElement("input");
    tok.type = "password";
    wrap.append(tok);
    const row = el("div", "row");
    const save = el("button", "btn primary", "Save & test");
    save.type = "button";
    save.onclick = async () => {
      try {
        const u = new URL(base.value.trim());
        if (!tok.value.trim()) throw new Error("Token required");
        localStorage.setItem(API_KEY, u.href.replace(/\/+$/, ""));
        localStorage.setItem(TOKEN_KEY, tok.value.trim());
        openPanel("Settings", "Saved. Testing reachability…");
        try {
          await request("/");
          openPanel("Settings", "Saved. API reachable.");
        } catch (e) {
          openPanel("Settings", "Saved on device. Reachability: " + e.message);
        }
      } catch (e) {
        openPanel("Settings", e.message || "Invalid.");
      }
    };
    row.append(save);
    wrap.append(row);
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
    $("btnBrief").onclick = () => { primeSpeech(); showBrief(); };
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
      primeSpeech();
      if (!recognition) {
        openPanel("Mic", "Speech recognition not supported here. Type or use keyboard dictation.");
        return;
      }
      if (state.recognizing) {
        try { recognition.stop(); } catch {}
        return;
      }
      try { recognition.start(); } catch (e) {
        openPanel("Mic", "Could not start mic: " + (e.message || "error") + ". Type instead.");
      }
    };
    $("commandForm").onsubmit = (e) => {
      e.preventDefault();
      primeSpeech();
      const text = $("cmdInput").value.trim();
      if (!text) return;
      $("cmdInput").value = "";
      handleCommand(text);
    };
    $("cmdInput").addEventListener("focus", () => { if (!state.recognizing) setOrb("listening"); });
    $("cmdInput").addEventListener("blur", () => {
      if (state.mode === "listening" && !state.recognizing) setOrb("idle");
    });
    document.body.addEventListener("touchstart", primeSpeech, { once: true, passive: true });
    document.body.addEventListener("click", primeSpeech, { once: true });
    startOrbLoop();
    setOrb("idle");
  });
})();
