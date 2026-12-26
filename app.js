(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const API_KEY = "jarvis.apiBase";
  const TOKEN_KEY = "jarvis.token";
  const MUTE_KEY = "jarvis.mute";
  const VOICE_KEY = "jarvis.voiceURI";
  const SIR_KEY = "jarvis.sir";
  const GLANCE_KEY = "jarvis.glance";

  const state = {
    mute: localStorage.getItem(MUTE_KEY) === "1",
    mode: "idle",
    recognizing: false,
    speechPrimed: false,
    busy: false,
    replyFadeTimer: 0,
    sir: localStorage.getItem(SIR_KEY) !== "0",
    voiceURI: localStorage.getItem(VOICE_KEY) || "",
    glance: localStorage.getItem(GLANCE_KEY) === "1",
    glanceTimer: 0
  };

  const orb = {
    reduce: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    intensity: 1,
    lastFrame: 0,
    raf: 0,
    visible: true
  };

  function lagosNow() {
    return new Date(new Date().toLocaleString("en-US", { timeZone: "Africa/Lagos" }));
  }
  function updateClock() {
    const d = lagosNow();
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    $("topDate").textContent = days[d.getDay()] + "  " + d.getDate() + "  " + months[d.getMonth()];
    let h = d.getHours();
    const m = String(d.getMinutes()).padStart(2, "0");
    const ampm = h >= 12 ? "PM" : "AM";
    h = h % 12 || 12;
    $("topTime").textContent = h + ":" + m + "  " + ampm;
  }

  function timeGreeting() {
    const h = lagosNow().getHours();
    const base = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
    return state.sir ? base + ", sir." : base + ".";
  }

  function setOrb(mode) {
    state.mode = mode || "idle";
    $("orbSystem").dataset.state = state.mode;
    orb.intensity =
      state.mode === "idle" ? 1 :
      state.mode === "listening" ? 1.2 :
      state.mode === "thinking" ? 1.35 : 1.5;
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
    const size = Math.max(c.clientWidth || 0, c.clientHeight || 0, 160) || 240;
    if (c.width !== size * dpr) {
      c.width = size * dpr;
      c.height = size * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    const w = size, cx = w / 2, cy = w / 2;
    const t = ts * 0.001;
    ctx.clearRect(0, 0, w, w);
    const breath = 1 + Math.sin(t * (2 * Math.PI / 3.5)) * 0.04 * orb.intensity;
    const listenTight = state.mode === "listening" ? 0.92 : 1;

    const haze = ctx.createRadialGradient(cx, cy, w * 0.06, cx, cy, w * 0.48);
    haze.addColorStop(0, "rgba(244,243,239," + (0.14 * orb.intensity) + ")");
    haze.addColorStop(0.5, "rgba(244,243,239," + (0.04 * orb.intensity) + ")");
    haze.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = haze;
    ctx.beginPath();
    ctx.arc(cx, cy, w * 0.48, 0, Math.PI * 2);
    ctx.fill();

    const rings = [
      { r: 0.38, a: 0.55, gap: 0.22, spin: 0.35 },
      { r: 0.28, a: 0.35, gap: 0.18, spin: -0.22 },
      { r: 0.18, a: 0.28, gap: 0.14, spin: 0.15 }
    ];
    rings.forEach((ring, i) => {
      const radius = w * ring.r * breath * listenTight;
      let start = orb.reduce ? -Math.PI * 0.15 : t * ring.spin - Math.PI * 0.15;
      if (state.mode === "thinking" && i === 0) start = t * 1.8;
      const end = start + Math.PI * 2 * (1 - ring.gap);
      ctx.beginPath();
      ctx.strokeStyle = "rgba(244,243,239," + (ring.a * orb.intensity) + ")";
      ctx.lineWidth = 1 + (2 - i) * 0.4;
      ctx.lineCap = "round";
      ctx.arc(cx, cy, radius, start, end);
      ctx.stroke();
    });

    if (state.mode === "speaking") {
      const amp = 0.5 + Math.sin(t * 10) * 0.5;
      ctx.beginPath();
      ctx.strokeStyle = "rgba(244,243,239," + (0.18 * amp) + ")";
      ctx.lineWidth = 1;
      ctx.arc(cx, cy, w * 0.42 * breath * (1 + amp * 0.04), 0, Math.PI * 2);
      ctx.stroke();
    }

    const coreR = w * 0.028 * breath;
    ctx.beginPath();
    ctx.fillStyle = "rgba(244,243,239," + (0.95 * orb.intensity) + ")";
    ctx.shadowColor = "rgba(244,243,239,0.5)";
    ctx.shadowBlur = 12 * orb.intensity;
    ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    if (!orb.reduce && orb.visible) orb.raf = requestAnimationFrame(drawOrb);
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

  function normalizeForSpeech(text) {
    let s = String(text);
    s = s.replace(/₦\s*([\d,]+(?:\.\d+)?)/g, (_, n) => {
      const num = parseFloat(n.replace(/,/g, ""));
      return numberToWords(num) + " naira";
    });
    s = s.replace(/\b(\d+(?:\.\d+)?)\s*k\b/gi, (_, n) => numberToWords(parseFloat(n) * 1000));
    s = s.replace(/[*_`#]/g, "");
    s = s.replace(/\s+/g, " ").trim();
    return s;
  }

  function numberToWords(n) {
    if (!isFinite(n)) return String(n);
    n = Math.round(n);
    if (n === 0) return "zero";
    const ones = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
      "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
    const tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
    function under1000(x) {
      if (x < 20) return ones[x];
      if (x < 100) return tens[Math.floor(x / 10)] + (x % 10 ? "-" + ones[x % 10] : "");
      return ones[Math.floor(x / 100)] + " hundred" + (x % 100 ? " and " + under1000(x % 100) : "");
    }
    if (n < 0) return "minus " + numberToWords(-n);
    if (n < 1000) return under1000(n);
    if (n < 1000000) {
      const th = Math.floor(n / 1000);
      const rest = n % 1000;
      return under1000(th) + " thousand" + (rest ? (rest < 100 ? " and " : " ") + under1000(rest) : "");
    }
    return String(n);
  }

  function primeSpeech() {
    if (state.speechPrimed || !window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(" ");
    u.volume = 0;
    window.speechSynthesis.speak(u);
    state.speechPrimed = true;
  }

  function pickVoice() {
    const voices = window.speechSynthesis ? window.speechSynthesis.getVoices() : [];
    if (!voices.length) return null;
    if (state.voiceURI) {
      const found = voices.find((v) => v.voiceURI === state.voiceURI);
      if (found) return found;
    }
    const rank = (v) => {
      let s = 0;
      const n = (v.name + " " + v.lang).toLowerCase();
      if (/en-?gb|british|uk/.test(n)) s += 5;
      if (/en/.test(v.lang)) s += 2;
      if (/male|daniel|arthur|rishi|oliver|thomas|george/.test(n)) s += 3;
      if (/enhanced|premium|neural|siri/.test(n)) s += 4;
      if (v.localService) s += 1;
      return s;
    };
    return voices.slice().sort((a, b) => rank(b) - rank(a))[0] || null;
  }

  function speak(text) {
    if (state.mute || !text || !window.speechSynthesis) {
      setOrb("idle");
      return;
    }
    window.speechSynthesis.cancel();
    const spoken = normalizeForSpeech(text);
    const parts = spoken.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [spoken];
    let i = 0;
    const next = () => {
      if (i >= parts.length) {
        setOrb("idle");
        scheduleReplyFade();
        return;
      }
      const chunk = parts[i++].trim();
      if (!chunk) { next(); return; }
      const u = new SpeechSynthesisUtterance(chunk);
      const voice = pickVoice();
      if (voice) { u.voice = voice; u.lang = voice.lang; }
      else u.lang = "en-GB";
      u.rate = 0.92;
      u.pitch = 0.95;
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
        sendChat(text);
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
          ({ 401: "Token rejected.", 404: "Not found.", 503: "Server waking — retry." }[res.status]) ||
          ("Error " + res.status);
        throw new Error(msg);
      }
      return data;
    } catch (e) {
      if (e.name === "AbortError") throw new Error("Timed out — cold start?");
      if (e instanceof TypeError) throw new Error("Network error.");
      throw e;
    } finally { clearTimeout(t); }
  }

  function showReply(text) {
    const el = $("reply");
    el.classList.remove("fade-out");
    el.hidden = false;
    el.textContent = text;
    $("greeting").hidden = true;
  }

  function scheduleReplyFade() {
    const el = $("reply");
    if (!el) return;
    el.classList.remove("fade-out");
    if (state.replyFadeTimer) clearTimeout(state.replyFadeTimer);
    state.replyFadeTimer = setTimeout(() => {
      el.classList.add("fade-out");
      setTimeout(() => {
        if (el.classList.contains("fade-out")) {
          el.hidden = true;
          el.classList.remove("fade-out");
          el.textContent = "";
        }
      }, 1300);
    }, 12000);
  }

  async function loadBrief() {
    if (!localStorage.getItem(API_KEY) || !localStorage.getItem(TOKEN_KEY)) {
      openSheet("Brief", briefNode("Set API URL and token in Settings.", ""));
      return;
    }
    setOrb("thinking");
    try {
      const data = await request("/jarvis?address=" + encodeURIComponent(state.sir ? "sir" : "none"));
      const spoken = data && typeof data.spoken === "string" ? data.spoken.trim() : "";
      const text = data && typeof data.text === "string" ? data.text.trim() : spoken;
      const head = spoken ? spoken.split(/[.!?]/)[0].trim() + "." : "Brief";
      openSheet("Brief", briefNode(head, text || "Nothing scheduled."));
      setOrb("idle");
    } catch (e) {
      openSheet("Brief", briefNode("Unavailable", e.message || "Could not load briefing."));
      setOrb("idle");
    }
  }

  function briefNode(headline, body, opts) {
    const wrap = document.createElement("div");
    const h = document.createElement("div");
    h.className = "headline";
    h.textContent = headline;
    const b = document.createElement("div");
    b.className = "body-text";
    b.textContent = body;
    wrap.append(h, b);
    if (opts && opts.tapToHear && body) {
      const btn = el("button", "tap-to-hear", "Tap to hear");
      btn.type = "button";
      btn.onclick = () => {
        primeSpeech();
        speak(body);
      };
      wrap.append(btn);
    }
    return wrap;
  }

  async function sendChat(message) {
    const text = (message || "").trim();
    if (!text || state.busy) return;
    state.busy = true;
    primeSpeech();
    setOrb("thinking");
    showReply("…");
    try {
      const data = await request("/jarvis/chat", {
        method: "POST",
        body: {
          message: text,
          address: state.sir ? "sir" : "none"
        }
      });
      const reply = (data && typeof data.reply === "string" && data.reply.trim())
        ? data.reply.trim()
        : "I only know what you've told me.";
      showReply(reply);
      speak(reply);
      if (data && data.saved && state.glance) scheduleGlanceRefresh();
    } catch (e) {
      showReply(e.message || "Something went wrong.");
      setOrb("idle");
      scheduleReplyFade();
    } finally {
      state.busy = false;
    }
  }

  function openSheet(title, node) {
    $("sheetTitle").textContent = title;
    const body = $("sheetBody");
    body.replaceChildren();
    if (typeof node === "string") body.textContent = node;
    else if (node) body.append(node);
    const sheet = $("sheet");
    const backdrop = $("sheetBackdrop");
    if (sheet) {
      sheet.style.transform = "";
      sheet.hidden = false;
      sheet.classList.add("is-open");
    }
    if (backdrop) {
      backdrop.hidden = false;
      backdrop.classList.add("is-open");
      backdrop.setAttribute("aria-hidden", "false");
    }
  }
  function closeSheet(e) {
    if (e) {
      try { e.preventDefault(); e.stopPropagation(); } catch (_) {}
    }
    const sheet = $("sheet");
    const backdrop = $("sheetBackdrop");
    if (sheet) {
      sheet.classList.remove("is-open");
      sheet.hidden = true;
      sheet.style.transform = "";
    }
    if (backdrop) {
      backdrop.classList.remove("is-open");
      backdrop.hidden = true;
      backdrop.setAttribute("aria-hidden", "true");
    }
  }

  function setupSheetGestures() {
    const sheet = $("sheet");
    const backdrop = $("sheetBackdrop");
    const closeBtn = $("sheetClose");
    if (closeBtn) {
      closeBtn.onclick = closeSheet;
      closeBtn.addEventListener("touchend", closeSheet, { passive: false });
    }
    if (backdrop) {
      backdrop.addEventListener("click", closeSheet);
      backdrop.addEventListener("touchend", closeSheet, { passive: false });
    }
    if (!sheet) return;
    let startY = 0, currentY = 0, dragging = false;
    sheet.addEventListener("touchstart", (e) => {
      const t = e.touches && e.touches[0];
      if (!t) return;
      if (!e.target.closest(".sheet-handle") && !e.target.closest(".sheet-head")) return;
      startY = t.clientY; currentY = startY; dragging = true;
    }, { passive: true });
    sheet.addEventListener("touchmove", (e) => {
      if (!dragging) return;
      const t = e.touches && e.touches[0];
      if (!t) return;
      currentY = t.clientY;
      const dy = Math.max(0, currentY - startY);
      sheet.style.transform = "translateY(" + dy + "px)";
      sheet.style.transition = "none";
    }, { passive: true });
    sheet.addEventListener("touchend", () => {
      if (!dragging) return;
      dragging = false;
      sheet.style.transition = "";
      if (currentY - startY > 70) closeSheet();
      else sheet.style.transform = "";
    });
  }

  function hideGlance() {
    const el = $("glance");
    if (!el) return;
    if (state.glanceTimer) clearTimeout(state.glanceTimer);
    el.classList.add("fade-out");
    setTimeout(() => {
      el.hidden = true;
      el.classList.remove("fade-out");
      el.textContent = "";
    }, 850);
  }

  function showGlance(lines) {
    const el = $("glance");
    if (!el || !lines || !lines.length) return;
    if (state.glanceTimer) clearTimeout(state.glanceTimer);
    el.classList.remove("fade-out");
    el.replaceChildren();
    lines.forEach((t) => {
      const s = document.createElement("span");
      s.className = "g-line";
      s.textContent = t;
      el.append(s);
    });
    el.hidden = false;
    state.glanceTimer = setTimeout(hideGlance, 6000);
  }

  let lastGlanceAt = 0;
  function scheduleGlanceRefresh() {
    const now = Date.now();
    if (now - lastGlanceAt < 60000) return;
    setTimeout(() => { loadGlance(); }, 400);
  }

  function truncateTitle(t, max) {
    t = String(t || "").trim();
    if (t.length <= max) return t;
    return t.slice(0, max - 1).trim() + "…";
  }

  async function loadGlance() {
    if (!state.glance) return;
    if (!localStorage.getItem(API_KEY) || !localStorage.getItem(TOKEN_KEY)) return;
    const now = Date.now();
    if (now - lastGlanceAt < 60000 && lastGlanceAt > 0) return;
    try {
      const data = await request("/jarvis/glance");
      lastGlanceAt = Date.now();
      const lines = [];
      const next = data && (data.next || data.next_task);
      if (next && typeof next.title === "string" && next.title.trim()) {
        lines.push("Next: " + truncateTitle(next.title, 42));
      }
      const spent = data && data.spent_today_ngn;
      if (spent != null && typeof spent === "number" && isFinite(spent) && spent > 0) {
        const amt = spent % 1 ? spent.toFixed(2) : String(Math.round(spent));
        lines.push("Spent today ₦" + Number(amt).toLocaleString("en-NG"));
      }
      if (lines.length) showGlance(lines);
      else hideGlance();
    } catch (_) {}
  }

  function urlBase64ToUint8Array(value) {
    const padding = "=".repeat((4 - value.length % 4) % 4);
    const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
    const raw = atob(base64);
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  async function enableNotifications() {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      throw new Error("Push not supported in this browser.");
    }
    if (!window.matchMedia("(display-mode: standalone)").matches &&
        !window.navigator.standalone) {
      throw new Error("Add Jarvis to your Home Screen first, then enable notifications.");
    }
    const perm = await Notification.requestPermission();
    if (perm !== "granted") throw new Error("Permission denied.");
    const reg = await navigator.serviceWorker.ready;
    let config;
    try {
      config = await request("/jarvis/push/config");
    } catch (e) {
      throw new Error("Push is not available on the server yet.");
    }
    const key = config && (config.publicKey || config.vapidPublicKey);
    if (!key) throw new Error("No VAPID public key from server.");
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(key)
      });
    }
    await request("/jarvis/push/subscribe", {
      method: "POST",
      body: { subscription: sub.toJSON() }
    });
    localStorage.setItem("jarvis.push", "1");
    return true;
  }

  async function disableNotifications() {
    if (!("serviceWorker" in navigator)) return;
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      try {
        await request("/jarvis/push/unsubscribe", {
          method: "POST",
          body: { endpoint: sub.endpoint }
        });
      } catch (_) {}
      try { await sub.unsubscribe(); } catch (_) {}
    }
    localStorage.setItem("jarvis.push", "0");
  }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function showSettings() {
    const wrap = el("div");
    wrap.append(el("label", "", "Voice"));
    const voiceSelect = document.createElement("select");
    const voices = window.speechSynthesis ? window.speechSynthesis.getVoices() : [];
    const eng = voices.filter((v) => /^en/i.test(v.lang));
    const list = eng.length ? eng : voices;
    const opt0 = document.createElement("option");
    opt0.value = "";
    opt0.textContent = "Auto (best available)";
    voiceSelect.append(opt0);
    list.forEach((v) => {
      const o = document.createElement("option");
      o.value = v.voiceURI;
      o.textContent = v.name + " · " + v.lang;
      if (v.voiceURI === state.voiceURI) o.selected = true;
      voiceSelect.append(o);
    });
    wrap.append(voiceSelect);

    const previewRow = el("div", "row");
    const previewBtn = el("button", "btn", "Preview");
    previewBtn.type = "button";
    previewBtn.onclick = () => {
      state.voiceURI = voiceSelect.value;
      if (state.voiceURI) localStorage.setItem(VOICE_KEY, state.voiceURI);
      else localStorage.removeItem(VOICE_KEY);
      const wasMuted = state.mute;
      state.mute = false;
      speak("Good evening. Noted. Two thousand naira, today.");
      state.mute = wasMuted;
    };
    previewRow.append(previewBtn);
    wrap.append(previewRow);

    const glanceRow = el("div", "toggle-row");
    glanceRow.append(el("span", "label", "Glance (read-only)"));
    const glanceToggle = el("button", "toggle" + (state.glance ? " on" : ""));
    glanceToggle.type = "button";
    glanceToggle.setAttribute("aria-pressed", state.glance ? "true" : "false");
    glanceToggle.onclick = () => {
      state.glance = !state.glance;
      localStorage.setItem(GLANCE_KEY, state.glance ? "1" : "0");
      glanceToggle.classList.toggle("on", state.glance);
      glanceToggle.setAttribute("aria-pressed", state.glance ? "true" : "false");
      if (state.glance) { lastGlanceAt = 0; loadGlance(); }
      else hideGlance();
    };
    glanceRow.append(glanceToggle);
    wrap.append(glanceRow);

    const pushRow = el("div", "toggle-row");
    pushRow.append(el("span", "label", "Notifications"));
    const pushOn = localStorage.getItem("jarvis.push") === "1";
    const pushToggle = el("button", "toggle" + (pushOn ? " on" : ""));
    pushToggle.type = "button";
    pushToggle.setAttribute("aria-pressed", pushOn ? "true" : "false");
    pushToggle.onclick = async () => {
      try {
        if (localStorage.getItem("jarvis.push") === "1") {
          await disableNotifications();
          pushToggle.classList.remove("on");
          pushToggle.setAttribute("aria-pressed", "false");
          openSheet("Settings", el("div", "body-text", "Notifications off."));
        } else {
          await enableNotifications();
          pushToggle.classList.add("on");
          pushToggle.setAttribute("aria-pressed", "true");
          openSheet("Settings", el("div", "body-text", "Notifications on."));
        }
      } catch (e) {
        openSheet("Settings", el("div", "body-text", e.message || "Could not change notifications."));
      }
    };
    pushRow.append(pushToggle);
    wrap.append(pushRow);

    const sirRow = el("div", "toggle-row");
    sirRow.append(el("span", "label", "Address as sir"));
    const sirToggle = el("button", "toggle" + (state.sir ? " on" : ""));
    sirToggle.type = "button";
    sirToggle.setAttribute("aria-pressed", state.sir ? "true" : "false");
    sirToggle.onclick = () => {
      state.sir = !state.sir;
      localStorage.setItem(SIR_KEY, state.sir ? "1" : "0");
      sirToggle.classList.toggle("on", state.sir);
      sirToggle.setAttribute("aria-pressed", state.sir ? "true" : "false");
      const g = $("greeting");
      if (g && !g.hidden) g.textContent = timeGreeting();
    };
    sirRow.append(sirToggle);
    wrap.append(sirRow);

    wrap.append(el("label", "", "API base URL"));
    const base = document.createElement("input");
    base.value = localStorage.getItem(API_KEY) || "";
    base.placeholder = "https://jarvis-api-0zb8.onrender.com";
    wrap.append(base);

    wrap.append(el("label", "", "X-Jarvis-Token"));
    const tok = document.createElement("input");
    tok.type = "password";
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
        state.voiceURI = voiceSelect.value;
        if (state.voiceURI) localStorage.setItem(VOICE_KEY, state.voiceURI);
        else localStorage.removeItem(VOICE_KEY);
        openSheet("Settings", el("div", "body-text", "Saved on this device."));
      } catch (e) {
        openSheet("Settings", el("div", "body-text", e.message || "Invalid."));
      }
    };
    row.append(save);
    wrap.append(row);
    openSheet("Settings", wrap);
  }

  document.addEventListener("DOMContentLoaded", () => {
    recognition = setupMic();
    updateClock();
    setInterval(updateClock, 15000);
    setupSheetGestures();

    $("btnBrief").onclick = () => { primeSpeech(); loadBrief(); };
    $("btnSettings").onclick = () => {
      if (window.speechSynthesis) window.speechSynthesis.onvoiceschanged = showSettings;
      showSettings();
    };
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
        showReply("Mic not supported here — type instead.");
        return;
      }
      if (state.recognizing) {
        try { recognition.stop(); } catch {}
        return;
      }
      try { recognition.start(); } catch (e) {
        showReply("Could not start mic. Type instead.");
      }
    };

    $("commandForm").onsubmit = (e) => {
      e.preventDefault();
      primeSpeech();
      const text = $("cmdInput").value.trim();
      if (!text) return;
      $("cmdInput").value = "";
      sendChat(text);
    };

    $("cmdInput").addEventListener("focus", () => {
      if (!state.recognizing && !state.busy) setOrb("listening");
    });
    $("cmdInput").addEventListener("blur", () => {
      if (state.mode === "listening" && !state.recognizing) setOrb("idle");
    });

    document.body.addEventListener("touchstart", primeSpeech, { once: true, passive: true });
    document.body.addEventListener("click", primeSpeech, { once: true });

    const glanceEl = $("glance");
    if (glanceEl) glanceEl.addEventListener("click", hideGlance);
    startOrbLoop();
    setOrb("idle");
    if (state.glance) setTimeout(loadGlance, 800);
    try {
      const q = new URLSearchParams(location.search);
      if (q.get("brief") === "1" || q.get("open") === "brief") {
        setTimeout(() => {
          loadBrief().then(() => {
            const body = $("sheetBody");
            if (body && body.querySelector(".body-text")) {
              const text = body.querySelector(".body-text").textContent;
              const head = body.querySelector(".headline")
                ? body.querySelector(".headline").textContent
                : "Brief";
              body.replaceChildren();
              body.append(briefNode(head, text, { tapToHear: true }));
            }
          });
        }, 300);
      }
    } catch (_) {}
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }

    const g = $("greeting");
    g.textContent = timeGreeting();
    g.hidden = false;

    if (window.speechSynthesis) {
      window.speechSynthesis.getVoices();
      window.speechSynthesis.onvoiceschanged = () => {};
    }
  });
})();
