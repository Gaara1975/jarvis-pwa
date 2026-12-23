(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const API_KEY = "jarvis.apiBase";
  const TOKEN_KEY = "jarvis.token";
  const MUTE_KEY = "jarvis.mute";
  const state = {
    mute: localStorage.getItem(MUTE_KEY) === "1",
    mode: "idle",
    recognizing: false,
    speechPrimed: false,
    busy: false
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

    for (let i = 0; i < 12; i++) {
      const p = i / 12;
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

  function primeSpeech() {
    if (state.speechPrimed || !window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(" ");
    u.volume = 0;
    window.speechSynthesis.speak(u);
    state.speechPrimed = true;
  }

  async function butlerVoice() {
    const synth = window.speechSynthesis;
    let voices = synth.getVoices();
    if (!voices.length) {
      await new Promise((resolve) => {
        let timer = 0;
        const finish = () => {
          window.clearTimeout(timer);
          synth.removeEventListener("voiceschanged", finish);
          resolve();
        };
        synth.addEventListener("voiceschanged", finish, { once: true });
        timer = window.setTimeout(finish, 1200);
      });
      voices = synth.getVoices();
    }
    const english = voices.filter((voice) => /^en(?:-|$)/i.test(voice.lang));
    const british = english.filter((voice) => /^en-GB/i.test(voice.lang));
    const maleNames = /daniel|arthur|oliver|george|thomas|james|alex|fred|lee|eddy|aaron|gordon/i;
    const femaleNames = /samantha|victoria|zira|hazel|susan|karen|moira|tessa|fiona|sonia|jenny|aria|ava|libby|maisie|serena|natasha|emily|olivia/i;
    return british.find((voice) => maleNames.test(voice.name)) ||
      british.find((voice) => !femaleNames.test(voice.name)) ||
      english.find((voice) => maleNames.test(voice.name)) ||
      english.find((voice) => !femaleNames.test(voice.name)) || null;
  }

  let typingTimer = 0;
  let speechRequest = 0;
  async function speak(text) {
    const requestId = ++speechRequest;
    if (typingTimer) clearInterval(typingTimer);
    if (state.mute || !text || !window.speechSynthesis) {
      showReply(text);
      setOrb("idle");
      return;
    }
    window.speechSynthesis.cancel();
    const fullText = String(text);
    const reply = $("reply");
    reply.hidden = false;
    reply.textContent = "";
    let shown = 0;
    let target = 0;
    let boundarySeen = false;
    const u = new SpeechSynthesisUtterance(fullText);
    const voice = await butlerVoice();
    if (requestId !== speechRequest || state.mute) return;
    if (voice) {
      u.voice = voice;
      u.lang = voice.lang;
    } else {
      u.lang = "en-GB";
    }
    u.rate = 0.90;
    u.pitch = 0.88;
    u.volume = 1;
    u.onstart = () => {
      setOrb("speaking");
      typingTimer = window.setInterval(() => {
        if (!boundarySeen) target = Math.min(fullText.length, target + 1);
        if (shown < target) {
          shown = Math.min(target, shown + 1);
          reply.textContent = fullText.slice(0, shown);
        }
      }, 70);
    };
    u.onboundary = (event) => {
      if (typeof event.charIndex === "number") {
        boundarySeen = true;
        target = Math.max(target, Math.min(fullText.length, event.charIndex + (event.charLength || 1)));
      }
    };
    const finish = () => {
      if (typingTimer) clearInterval(typingTimer);
      typingTimer = 0;
      reply.textContent = fullText;
      setOrb("idle");
    };
    u.onend = finish;
    u.onerror = finish;
    window.speechSynthesis.speak(u);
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
      if (e instanceof TypeError) throw new Error("Network/CORS error.");
      throw e;
    } finally { clearTimeout(t); }
  }

  function showReply(text) {
    const el = $("reply");
    el.hidden = false;
    el.textContent = text;
  }

  // Always fetch a fresh personal briefing when the PWA opens.
  async function loadMorningBriefing() {
    if (!localStorage.getItem(API_KEY) || !localStorage.getItem(TOKEN_KEY)) return;
    setOrb("thinking");
    try {
      const data = await request("/jarvis");
      if (state.busy) return;
      const brief = data && typeof data.spoken === "string" ? data.spoken.trim() : "";
      if (brief) {
        showReply(brief);
        speak(brief);
      } else {
        setOrb("idle");
      }
    } catch (e) {
      if (!state.busy) {
        showReply("I couldn't load your morning briefing. " + (e.message || "Please try again."));
        setOrb("idle");
      }
    }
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
        body: { message: text }
      });
      const reply = (data && typeof data.reply === "string" && data.reply.trim())
        ? data.reply.trim()
        : "I only know what you’ve told me.";
      showReply(reply);
      speak(reply);
    } catch (e) {
      const msg = e.message || "Something went wrong.";
      showReply(msg);
      setOrb("idle");
    } finally {
      state.busy = false;
    }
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


  function urlBase64ToUint8Array(value) {
    const padding = "=".repeat((4 - value.length % 4) % 4);
    const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
    const raw = atob(base64);
    return Uint8Array.from(raw, (char) => char.charCodeAt(0));
  }

  function showSettings() {
    const wrap = el("div");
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

    wrap.append(el("label", "", "Notifications"));
    const pushStatus = el("div", "", "Not enabled");
    pushStatus.style.color = "var(--muted)";
    pushStatus.style.fontSize = "12px";
    wrap.append(pushStatus);
    const pushRow = el("div", "row");
    const enablePush = el("button", "btn primary", "Enable notifications");
    enablePush.type = "button";
    const testPush = el("button", "btn", "Send test");
    testPush.type = "button";
    testPush.hidden = true;
    const standalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      enablePush.disabled = true;
      pushStatus.textContent = "Push notifications are not supported in this browser.";
    } else if (/iPhone|iPad|iPod/i.test(navigator.userAgent) && !standalone) {
      pushStatus.textContent = "Add Jarvis to your Home Screen first. Then enable notifications here.";
    } else if (Notification.permission === "denied") {
      enablePush.disabled = true;
      pushStatus.textContent = "Notifications are blocked. Allow them in iPhone Settings.";
    } else if (Notification.permission === "granted") {
      pushStatus.textContent = "Permission granted. Connect this device.";
    }
    if (Notification.permission === "granted") {
      navigator.serviceWorker.ready
        .then((registration) => registration.pushManager.getSubscription())
        .then((subscription) => {
          if (subscription) {
            pushStatus.textContent = "This device is connected.";
            enablePush.textContent = "Notifications enabled";
            enablePush.disabled = true;
            testPush.hidden = false;
          }
        })
        .catch(() => {});
    }
    enablePush.onclick = async () => {
      enablePush.disabled = true;
      pushStatus.textContent = "Connecting…";
      try {
        if (/iPhone|iPad|iPod/i.test(navigator.userAgent) &&
            !(window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true)) {
          throw new Error("Add Jarvis to your Home Screen before enabling notifications.");
        }
        const permission = await Notification.requestPermission();
        if (permission !== "granted") throw new Error("Notification permission was not granted.");
        const registration = await navigator.serviceWorker.register("./sw.js");
        await navigator.serviceWorker.ready;
        const pushConfig = await request("/jarvis/push/config");
        const subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(pushConfig.public_key)
        });
        await request("/jarvis/push/subscribe", {
          method: "POST", body: { subscription: subscription.toJSON() }
        });
        pushStatus.textContent = "This device is connected.";
        enablePush.textContent = "Notifications enabled";
        enablePush.disabled = true;
        testPush.hidden = false;
      } catch (e) {
        pushStatus.textContent = e.message || "Could not enable notifications.";
        enablePush.disabled = false;
      }
    };
    testPush.onclick = async () => {
      testPush.disabled = true;
      pushStatus.textContent = "Sending test…";
      try {
        const result = await request("/jarvis/push/test", { method: "POST", body: {} });
        pushStatus.textContent = result.delivered > 0 ? "Test notification sent." : "No device accepted the test.";
      } catch (e) {
        pushStatus.textContent = e.message || "Test failed.";
      } finally { testPush.disabled = false; }
    };
    pushRow.append(enablePush, testPush);
    wrap.append(pushRow);
    openPanel("Settings", wrap);
  }

  document.addEventListener("DOMContentLoaded", () => {
    recognition = setupMic();
    $("panelClose").onclick = closePanel;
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
    startOrbLoop();
    setOrb("idle");
    loadMorningBriefing();
  });
})();
