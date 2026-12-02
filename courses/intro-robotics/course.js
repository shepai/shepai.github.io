/*
 * Intro to Robotics - course page logic.
 * Renders modules/tasks from tasks.js, runs learners' code against the robot
 * simulator in worker.js (Pyodide + robosim.py), plays runs back in 3D with
 * viewer.js, saves progress in a cookie, and builds the completion certificate.
 */
(function () {
  "use strict";

  const COURSE = window.ROBO_COURSE;
  const COOKIE = "irb";
  const BASE = new URL(".", document.currentScript ? document.currentScript.src : location.href).href;
  const RUN_TIMEOUT_MS = 30000;
  const SOLUTION_AFTER_FAILS = 3;

  const MODULES = COURSE.modules;
  const TASKS = MODULES.flatMap((m) => m.tasks.map((t) => Object.assign({ module: m.id }, t)));
  const TASK_BY_ID = Object.fromEntries(TASKS.map((t) => [t.id, t]));

  // ------------------------------------------------------------ utilities
  const $ = (sel, root) => (root || document).querySelector(sel);
  const el = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === "class") n.className = v;
      else if (k === "html") n.innerHTML = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) n.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return n;
  };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // Feedback messages may contain `code` spans.
  const richMsg = (s) => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>");
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage unavailable */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
  };

  // ------------------------------------------------------------ progress (cookie)
  // Format: 1~started~finished~total~name~id:fails:hint:solution:done|id:...
  // Times are unix seconds in base 36. Only characters that are valid in a cookie value are used.
  const blankProgress = () => ({ started: 0, finished: 0, name: "", tasks: {} });
  let progress = loadProgress();

  function loadProgress() {
    const raw = document.cookie.split("; ").find((c) => c.startsWith(COOKIE + "="));
    const p = blankProgress();
    if (!raw) return p;
    try {
      const parts = raw.slice(COOKIE.length + 1).split("~");
      if (parts[0] !== "1") return p;
      p.started = parseInt(parts[1] || "0", 36) || 0;
      p.finished = parseInt(parts[2] || "0", 36) || 0;
      p.name = decodeURIComponent(parts[4] || "");
      for (const entry of (parts[5] || "").split("|")) {
        if (!entry) continue;
        const [id, f, h, s, d] = entry.split(":");
        if (TASK_BY_ID[id]) p.tasks[id] = { f: +f || 0, h: +h || 0, s: +s || 0, d: +d || 0 };
      }
    } catch (e) { /* corrupt cookie: start again */ }
    return p;
  }

  function saveProgress() {
    const entries = Object.entries(progress.tasks)
      .map(([id, t]) => [id, Math.min(t.f, 99), t.h, t.s, t.d].join(":")).join("|");
    const value = ["1", progress.started.toString(36), progress.finished.toString(36), TASKS.length,
      encodeURIComponent(progress.name).replace(/[~|]/g, ""), entries].join("~");
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = COOKIE + "=" + value + "; Max-Age=" + 60 * 60 * 24 * 400 + "; Path=/; SameSite=Lax" + secure;
  }

  const tstate = (id) => progress.tasks[id] || (progress.tasks[id] = { f: 0, h: 0, s: 0, d: 0 });
  const isDone = (id) => !!(progress.tasks[id] && progress.tasks[id].d);
  const moduleDone = (m) => m.tasks.every((t) => isDone(t.id));
  const doneCount = () => TASKS.filter((t) => isDone(t.id)).length;
  const allDone = () => doneCount() === TASKS.length;
  function moduleUnlocked(idx) {
    for (let i = 0; i < idx; i++) if (!moduleDone(MODULES[i])) return false;
    return true;
  }

  function taskScore(id) {
    const t = progress.tasks[id];
    if (!t || !t.d) return 0;
    let s = 100 - 10 * Math.min(t.f, 4) - 10 * t.h;
    s = Math.max(s, 50);
    if (t.s) s = Math.min(s, 40);
    return s;
  }
  function summary() {
    const scores = TASKS.map((t) => taskScore(t.id));
    const overall = Math.round(scores.reduce((a, b) => a + b, 0) / TASKS.length);
    const firstTry = TASKS.filter((t) => { const s = progress.tasks[t.id]; return s && s.d && !s.f && !s.h && !s.s; }).length;
    const hints = TASKS.filter((t) => progress.tasks[t.id] && progress.tasks[t.id].h).length;
    const solutions = TASKS.filter((t) => progress.tasks[t.id] && progress.tasks[t.id].s).length;
    const attempts = TASKS.reduce((a, t) => a + (progress.tasks[t.id] ? progress.tasks[t.id].f + (progress.tasks[t.id].d ? 1 : 0) : 0), 0);
    const modules = MODULES.map((m) => ({
      title: m.title,
      score: Math.round(m.tasks.reduce((a, t) => a + taskScore(t.id), 0) / m.tasks.length),
    }));
    const grade = overall >= 90 ? "Distinction" : overall >= 75 ? "Merit" : "Pass";
    return { overall, firstTry, hints, solutions, attempts, modules, grade };
  }

  // ------------------------------------------------------------ Python engine
  const engine = {
    worker: null, state: "idle", pending: new Map(), nextId: 1, timer: null, current: null,
    listeners: new Set(),
    start() {
      this.state = "loading";
      this.emit("Starting Python…");
      this.worker = new Worker(BASE + "worker.js");
      this.worker.onmessage = (ev) => this.onMessage(ev.data);
      this.worker.onerror = (ev) => { this.state = "error"; this.emit("Python failed to start: " + (ev.message || "worker error")); };
      this.worker.postMessage({ type: "init", base: BASE });
    },
    emit(text) { for (const fn of this.listeners) fn(this.state, text); },
    onMessage(m) {
      if (m.type === "status") this.emit(m.text);
      else if (m.type === "status-clear") this.emit(this.state === "ready" ? "Python ready" : "");
      else if (m.type === "ready") { this.state = "ready"; this.emit("Python ready"); }
      else if (m.type === "init-error") {
        this.state = "error";
        this.emit("Couldn't load Python (" + m.error + "). Check your internet connection and reload the page.");
        for (const [, p] of this.pending) p.reject(new Error("Python isn't available."));
        this.pending.clear();
      } else if (m.type === "started") {
        const p = this.pending.get(m.id);
        if (p) { p.onStart && p.onStart(); this.armTimeout(m.id); }
      } else if (m.type === "result" || m.type === "run-error") {
        clearTimeout(this.timer);
        const p = this.pending.get(m.id);
        this.pending.delete(m.id);
        this.current = null;
        if (this.state === "ready") this.emit("Python ready");
        if (p) m.type === "result" ? p.resolve(m.result) : p.reject(new Error(m.error));
      }
    },
    armTimeout(id) {
      clearTimeout(this.timer);
      this.current = id;
      this.timer = setTimeout(() => this.stop("Your code took longer than " + RUN_TIMEOUT_MS / 1000 + " seconds, so it was stopped. Is there a loop that never ends?"), RUN_TIMEOUT_MS);
    },
    run(code, check, mode, onStart, world) {
      if (!this.worker) this.start();
      if (this.state === "error") return Promise.reject(new Error("Python isn't available - reload the page to try again."));
      const id = this.nextId++;
      return new Promise((resolve, reject) => {
        this.pending.set(id, { resolve, reject, onStart });
        this.worker.postMessage({ type: "run", id, code, check, mode, world });
      });
    },
    preload(packages) { if (this.worker && this.state !== "error") this.worker.postMessage({ type: "preload", packages }); },
    stop(reason) {
      clearTimeout(this.timer);
      if (this.worker) this.worker.terminate();
      this.worker = null;
      const err = new Error(reason || "Stopped.");
      err.stopped = true;
      for (const [, p] of this.pending) p.reject(err);
      this.pending.clear();
      this.current = null;
      this.start();
    },
  };

  // ------------------------------------------------------------ code editor
  // A textarea layered over a syntax-highlighted <pre>. Tab/Shift+Tab indent,
  // Enter keeps indentation, Ctrl/Cmd+Enter runs, Ctrl/Cmd+Shift+Enter checks,
  // Esc leaves the editor so Tab can move focus on.
  const KW = "False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield".split(" ");
  const BI = "print len range sum min max abs round type int float str bool list dict tuple set enumerate zip sorted input open isinstance".split(" ");
  const TOKEN_RE = new RegExp([
    "(#[^\\n]*)",
    "((?:[rRbBuUfF]{0,2})(?:\"\"\"[\\s\\S]*?(?:\"\"\"|$)|'''[\\s\\S]*?(?:'''|$)|\"(?:\\\\.|[^\"\\\\\\n])*\"?|'(?:\\\\.|[^'\\\\\\n])*'?))",
    "\\b(\\d+\\.?\\d*(?:[eE][-+]?\\d+)?)\\b",
    "\\b(" + KW.join("|") + ")\\b",
    "\\b(" + BI.join("|") + ")(?=\\s*\\()",
    "(\\bdef|\\bclass)",
  ].join("|"), "g");

  function highlight(src) {
    let out = "", last = 0, m;
    TOKEN_RE.lastIndex = 0;
    while ((m = TOKEN_RE.exec(src))) {
      if (m[0] === "") { TOKEN_RE.lastIndex++; continue; }
      out += esc(src.slice(last, m.index));
      const cls = m[1] ? "c" : m[2] ? "s" : m[3] ? "n" : m[4] ? "k" : m[5] ? "b" : "k";
      out += '<span class="tok-' + cls + '">' + esc(m[0]) + "</span>";
      last = m.index + m[0].length;
    }
    return out + esc(src.slice(last));
  }

  class Editor {
    constructor(code, opts) {
      this.opts = opts || {};
      this.ta = el("textarea", {
        class: "ed-input", spellcheck: "false", autocapitalize: "off", autocomplete: "off",
        autocorrect: "off", wrap: "off", "aria-label": this.opts.label || "Python code editor",
      });
      this.hl = el("pre", { class: "ed-hl", "aria-hidden": "true" });
      this.gutter = el("div", { class: "ed-gutter", "aria-hidden": "true" });
      this.root = el("div", { class: "ed" + (this.opts.compact ? " ed-compact" : "") }, this.gutter, this.hl, this.ta);
      this.ta.value = code;
      this.ta.addEventListener("input", () => { this.refresh(); this.opts.onChange && this.opts.onChange(this.ta.value); });
      this.ta.addEventListener("scroll", () => {
        this.hl.scrollLeft = this.ta.scrollLeft;
        this.hl.scrollTop = this.gutter.scrollTop = this.ta.scrollTop;
      });
      this.ta.addEventListener("keydown", (e) => this.onKey(e));
      this.refresh();
    }
    get value() { return this.ta.value; }
    set value(v) { this.ta.value = v; this.refresh(); this.opts.onChange && this.opts.onChange(v); }
    refresh() {
      const v = this.ta.value;
      this.hl.innerHTML = highlight(v) + "\n ";
      const n = v.split("\n").length;
      this.gutter.textContent = Array.from({ length: n }, (_, i) => i + 1).join("\n");
      const minLines = this.opts.compact ? 3 : 6;
      this.root.style.setProperty("--lines", Math.max(n, minLines));
    }
    insert(text) {
      this.ta.focus();
      // execCommand keeps the browser's undo history; fall back if unsupported.
      const ok = document.execCommand && (text === ""
        ? document.execCommand("delete", false)
        : document.execCommand("insertText", false, text));
      if (!ok) {
        this.ta.setRangeText(text, this.ta.selectionStart, this.ta.selectionEnd, "end");
        this.ta.dispatchEvent(new Event("input"));
      }
    }
    lineStart(pos) { return this.ta.value.lastIndexOf("\n", pos - 1) + 1; }
    onKey(e) {
      const ta = this.ta, v = ta.value, s = ta.selectionStart, en = ta.selectionEnd;
      const mod = e.ctrlKey || e.metaKey;
      if (e.key === "Enter" && mod) {
        e.preventDefault();
        (e.shiftKey ? this.opts.onCheck : this.opts.onRun) && (e.shiftKey ? this.opts.onCheck() : this.opts.onRun());
        return;
      }
      if (e.key === "Escape") { ta.blur(); return; }
      if (e.key === "Tab") {
        e.preventDefault();
        const ls = this.lineStart(s);
        if (s !== en || e.shiftKey) {
          // indent / dedent every selected line
          const block = v.slice(ls, en);
          const lines = block.split("\n");
          const changed = e.shiftKey
            ? lines.map((l) => l.replace(/^ {1,4}/, ""))
            : lines.map((l) => "    " + l);
          ta.setSelectionRange(ls, en);
          this.insert(changed.join("\n"));
          ta.setSelectionRange(ls, ls + changed.join("\n").length);
        } else {
          this.insert("    ");
        }
        return;
      }
      if (e.key === "Enter" && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        const ls = this.lineStart(s);
        const line = v.slice(ls, s);
        let indent = (line.match(/^\s*/) || [""])[0];
        if (/:\s*(#.*)?$/.test(line)) indent += "    ";
        this.insert("\n" + indent);
        return;
      }
      if (e.key === "Backspace" && s === en && s > 0) {
        const ls = this.lineStart(s);
        const before = v.slice(ls, s);
        if (before.length > 0 && /^ +$/.test(before)) {
          e.preventDefault();
          const remove = before.length % 4 || 4;
          ta.setSelectionRange(s - remove, s);
          this.insert("");
        }
      }
    }
  }

  // ------------------------------------------------------------ the robot stage
  // Each task (and lesson example) has a "stage": a 2D map of its arena until it
  // is run, then the shared 3D player moves in to play the run back.
  let player = null;
  let playerStage = null;

  function previewMap(stage, world) {
    const canvas = el("canvas", { class: "stage-map", role: "img", "aria-label": "Top-down map of the arena" });
    const caption = el("div", { class: "stage-caption" }, "The arena, from above. Run your code to watch your robot in 3D.");
    stage.innerHTML = "";
    stage.append(canvas, caption);
    const draw = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth || 600, h = canvas.clientHeight || 260;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      window.RoboViewer.drawMap(canvas, world);
    };
    requestAnimationFrame(draw);
  }

  function showRun(stage, world, result) {
    if (!player) player = new window.RoboViewer.Player();
    if (playerStage && playerStage !== stage) previewMap(playerStage, playerStage._world);
    playerStage = stage;
    stage.innerHTML = "";
    stage.append(player.root);
    player.load(result.runs, result.show);
  }

  function makeStage(world) {
    const stage = el("div", { class: "stage" });
    stage._world = world;
    previewMap(stage, world);
    return stage;
  }

  function renderOutput(box, result) {
    box.innerHTML = "";
    box.hidden = true;
    if (result.error) {
      box.hidden = false;
      box.append(el("pre", { class: "out-error" }, result.error));
      if (result.hint) box.append(el("div", { class: "out-hint" }, el("b", {}, "Tip: "), result.hint));
    }
  }

  function busy(box, text) {
    box.hidden = false;
    box.innerHTML = "";
    box.append(el("div", { class: "out-busy" }, el("span", { class: "spinner" }), text));
  }

  async function execute(editor, { check, mode, outBox, runBtn, onDone, world, stage }) {
    const label = runBtn.textContent;
    if (engine.state !== "ready") busy(outBox, "Waiting for Python to load (first time takes a few seconds)…");
    else busy(outBox, mode === "check" ? "Testing your robot…" : "Simulating…");
    runBtn.textContent = "Stop";
    runBtn.classList.add("is-stop");
    const stopper = (e) => { e.stopImmediatePropagation(); e.preventDefault(); engine.stop("Stopped."); };
    runBtn.addEventListener("click", stopper, { once: true, capture: true });
    runBtn.dataset.busy = "1";
    try {
      const result = await engine.run(editor.value, check || "", mode,
        () => busy(outBox, mode === "check" ? "Testing your robot…" : "Simulating…"), world);
      renderOutput(outBox, result);
      if (result.runs && result.runs.length) showRun(stage, world, result);
      onDone && onDone(result);
    } catch (err) {
      outBox.hidden = false;
      outBox.innerHTML = "";
      outBox.append(el("pre", { class: "out-error" }, err.stopped ? err.message :
        err.message + " (if your code has a loop, make sure it calls wait(), or a bot sensor or motor command, each time round - the robot's clock only moves when you do)"));
    } finally {
      runBtn.removeEventListener("click", stopper, { capture: true });
      delete runBtn.dataset.busy;
      runBtn.textContent = label;
      runBtn.classList.remove("is-stop");
    }
  }

  // ------------------------------------------------------------ page structure
  const app = $("#gtgp-app");
  const nav = $("#gtgp-nav");
  const statusEl = $("#gtgp-engine");
  const bar = $("#gtgp-progress-bar");
  const barText = $("#gtgp-progress-text");

  engine.listeners.add((state, text) => {
    statusEl.textContent = text || "";
    statusEl.dataset.state = state;
  });

  function updateProgressUI() {
    const n = doneCount();
    bar.style.width = (100 * n / TASKS.length).toFixed(1) + "%";
    bar.parentElement.setAttribute("aria-valuenow", n);
    barText.textContent = n + " of " + TASKS.length + " tasks complete";
    renderNav();
  }

  function renderNav() {
    nav.innerHTML = "";
    const current = (location.hash || "#m1").slice(1);
    const list = el("ol", { class: "nav-list" });
    MODULES.forEach((m, i) => {
      const unlocked = moduleUnlocked(i);
      const done = m.tasks.filter((t) => isDone(t.id)).length;
      const state = done === m.tasks.length ? "done" : unlocked ? "open" : "locked";
      const a = el("a", { href: "#" + m.id, class: "nav-item nav-" + state + (current === m.id ? " is-current" : ""), "aria-current": current === m.id ? "page" : null },
        el("span", { class: "nav-num" }, state === "done" ? "✓" : state === "locked" ? "" : String(i + 1)),
        el("span", { class: "nav-title" }, m.title),
        el("span", { class: "nav-count" }, done + "/" + m.tasks.length));
      if (state === "locked") a.append(el("span", { class: "sr-only" }, " (locked)"));
      list.append(el("li", {}, a));
    });
    const certState = allDone() ? "done" : "locked";
    list.append(el("li", {}, el("a", { href: "#certificate", class: "nav-item nav-cert nav-" + certState + (current === "certificate" ? " is-current" : "") },
      el("span", { class: "nav-num" }, "★"), el("span", { class: "nav-title" }, "Certificate"))));
    nav.append(list);
  }

  function route() {
    const id = (location.hash || "#m1").slice(1);
    if (id === "certificate") renderCertificate();
    else {
      const idx = Math.max(0, MODULES.findIndex((m) => m.id === id));
      renderModule(idx);
    }
    renderNav();
    if (route.first) app.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
    route.first = true;
  }

  // ------------------------------------------------------------ module view
  function renderModule(idx) {
    const m = MODULES[idx];
    app.innerHTML = "";
    const head = el("header", { class: "mod-head" },
      el("p", { class: "mod-kicker" }, "Module " + (idx + 1) + " of " + MODULES.length),
      el("h2", { class: "mod-title" }, m.title),
      el("p", { class: "mod-blurb" }, m.blurb));
    app.append(head);

    if (!moduleUnlocked(idx)) {
      const prev = MODULES.findIndex((mm, i) => i < idx && !moduleDone(mm));
      app.append(el("div", { class: "locked-box" },
        el("p", {}, "🔒 This module unlocks once you've passed every task in the modules before it."),
        el("a", { class: "btn btn-primary", href: "#" + MODULES[prev].id }, "Go to " + MODULES[prev].title)));
      return;
    }

    const lesson = el("section", { class: "lesson", "aria-label": "Lesson" });
    for (const block of m.lesson) {
      if (block.html) lesson.append(el("div", { class: "lesson-text", html: block.html }));
      if (block.example) lesson.append(exampleBlock(block.example, block.world || {}));
    }
    app.append(lesson);

    const tasksWrap = el("section", { class: "tasks", "aria-label": "Tasks" }, el("h3", { class: "tasks-head" }, "Tasks"));
    for (const t of m.tasks) tasksWrap.append(taskCard(TASK_BY_ID[t.id]));
    app.append(tasksWrap);

    const next = MODULES[idx + 1];
    const footer = el("div", { class: "mod-foot" });
    if (idx > 0) footer.append(el("a", { class: "btn", href: "#" + MODULES[idx - 1].id }, "← " + MODULES[idx - 1].title));
    footer.append(el("span", { class: "spacer" }));
    if (next) footer.append(el("a", { class: "btn btn-primary" + (moduleDone(m) ? "" : " is-disabled"), href: "#" + next.id, id: "next-link" }, next.title + " →"));
    else footer.append(el("a", { class: "btn btn-primary" + (allDone() ? "" : " is-disabled"), href: "#certificate", id: "next-link" }, "Get your certificate →"));
    app.append(footer);
  }

  function exampleBlock(code, world) {
    const out = el("div", { class: "output", hidden: true, "aria-live": "polite" });
    const stage = makeStage(world);
    const runBtn = el("button", { type: "button", class: "btn btn-small" }, "▶ Run example");
    const editor = new Editor(code, { compact: true, label: "Example code (editable)", onRun: () => doRun() });
    const doRun = () => { if (!runBtn.dataset.busy) execute(editor, { mode: "run", outBox: out, runBtn, world, stage }); };
    runBtn.addEventListener("click", doRun);
    const reset = el("button", { type: "button", class: "btn btn-small btn-ghost", onclick: () => { editor.value = code; out.hidden = true; } }, "Reset");
    return el("div", { class: "example" }, el("div", { class: "example-label" }, "Example - edit and run it"), editor.root,
      el("div", { class: "toolbar" }, runBtn, reset), out, stage);
  }

  function taskCard(t) {
    const st = tstate(t.id);
    const draftKey = "irb-draft-" + t.id;
    const saved = store.get(draftKey);
    const card = el("article", { class: "task" + (st.d ? " is-done" : ""), id: "task-" + t.id });
    const badge = el("span", { class: "task-badge" });
    const setBadge = () => {
      card.classList.toggle("is-done", !!st.d);
      badge.textContent = st.d ? "✓ Passed" : st.f ? st.f + " attempt" + (st.f > 1 ? "s" : "") : "Not attempted";
      badge.className = "task-badge" + (st.d ? " badge-done" : st.f ? " badge-tried" : "");
    };
    setBadge();
    card.append(el("header", { class: "task-head" },
      el("h4", {}, el("span", { class: "task-num" }, t.id), " ", t.title), badge));
    card.append(el("div", { class: "task-prompt", html: t.prompt }));

    const out = el("div", { class: "output", hidden: true, "aria-live": "polite" });
    const feedback = el("div", { class: "feedback", hidden: true, role: "status" });
    const stage = makeStage(t.world);
    const editor = new Editor(saved !== null ? saved : t.starter, {
      label: "Code for task " + t.id,
      onChange: (v) => (v === t.starter ? store.del(draftKey) : store.set(draftKey, v)),
      onRun: () => doRun(), onCheck: () => doCheck(),
    });
    const runBtn = el("button", { type: "button", class: "btn" }, "▶ Run");
    const checkBtn = el("button", { type: "button", class: "btn btn-primary" }, "✓ Check");
    const hintBtn = el("button", { type: "button", class: "btn btn-ghost" }, st.h ? "Hint" : "Hint (−10)");
    const solBtn = el("button", { type: "button", class: "btn btn-ghost", hidden: !(st.f >= SOLUTION_AFTER_FAILS || st.s) }, "Show solution");
    const resetBtn = el("button", { type: "button", class: "btn btn-ghost" }, "Reset code");
    const hintBox = el("div", { class: "hint-box", hidden: !st.h }, el("b", {}, "Hint: "), t.hint);
    const solBox = el("div", { class: "solution-box", hidden: true });

    let errorTries = 0;
    const doRun = () => { if (!runBtn.dataset.busy && !checkBtn.dataset.busy) execute(editor, { mode: "run", outBox: out, runBtn, world: t.world, stage }); };
    const doCheck = () => {
      if (runBtn.dataset.busy || checkBtn.dataset.busy) return;
      feedback.hidden = true;
      execute(editor, {
        check: t.check, mode: "check", outBox: out, runBtn: checkBtn, world: t.world, stage,
        onDone: (r) => {
          if (!progress.started) progress.started = Math.floor(Date.now() / 1000);
          const wasDone = st.d;
          if (r.passed) {
            st.d = 1;
            if (!progress.finished && allDone()) progress.finished = Math.floor(Date.now() / 1000);
          } else if (!st.d) {
            // Crashing code is reported but not penalised; wrong answers are.
            if (r.error) errorTries += 1; else st.f += 1;
          }
          saveProgress();
          feedback.hidden = false;
          feedback.className = "feedback " + (r.passed ? "fb-pass" : "fb-fail");
          feedback.innerHTML = (r.passed ? "<b>✓ Correct!</b> " : "<b>Not yet.</b> ") + richMsg(r.message || "");
          if (r.passed && !wasDone) {
            const mod = MODULES.find((mm) => mm.id === t.module);
            if (moduleDone(mod)) {
              const nl = $("#next-link");
              if (nl) nl.classList.remove("is-disabled");
              feedback.innerHTML += allDone()
                ? ' <br><b>🎓 That\'s every task - <a href="#certificate">claim your certificate</a>!</b>'
                : " <br><b>Module complete!</b> The next module is unlocked.";
            }
          }
          if (st.f + errorTries >= SOLUTION_AFTER_FAILS) solBtn.hidden = false;
          setBadge();
          updateProgressUI();
        },
      });
    };
    runBtn.addEventListener("click", doRun);
    checkBtn.addEventListener("click", doCheck);
    hintBtn.addEventListener("click", () => {
      if (!st.h && !st.d) { st.h = 1; saveProgress(); }
      hintBtn.textContent = "Hint";
      hintBox.hidden = !hintBox.hidden;
    });
    solBtn.addEventListener("click", () => {
      if (!st.s && !st.d) {
        if (!window.confirm("Viewing the solution caps this task's score at 40%. You'll still need to run it and pass the check. Show it?")) return;
        st.s = 1; saveProgress();
      }
      solBox.innerHTML = "";
      const use = el("button", { type: "button", class: "btn btn-small", onclick: () => { editor.value = t.solution; } }, "Copy into editor");
      solBox.append(el("pre", { class: "solution-code", html: highlight(t.solution) }), use);
      solBox.hidden = !solBox.hidden;
    });
    resetBtn.addEventListener("click", () => { editor.value = t.starter; out.hidden = true; feedback.hidden = true; });

    card.append(editor.root,
      el("div", { class: "toolbar" }, runBtn, checkBtn, el("span", { class: "spacer" }), hintBtn, solBtn, resetBtn),
      el("p", { class: "kbd-tip" }, "Ctrl/⌘ + Enter runs, Ctrl/⌘ + Shift + Enter checks, Esc leaves the editor."),
      hintBox, solBox, feedback, out, stage);
    return card;
  }

  // ------------------------------------------------------------ certificate
  function fnv(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).toUpperCase().padStart(8, "0");
  }
  function certId() {
    const sig = TASKS.map((t) => { const s = progress.tasks[t.id] || {}; return [s.f, s.h, s.s].join(""); }).join("");
    const h = fnv(progress.name + "|" + progress.finished + "|" + sig) + fnv(sig + "|" + progress.started);
    return "IRB-" + h.slice(0, 4) + "-" + h.slice(4, 8) + "-" + h.slice(8, 12);
  }
  const fmtDate = (secs) => new Date((secs || Date.now() / 1000) * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

  function renderCertificate() {
    app.innerHTML = "";
    app.append(el("header", { class: "mod-head" },
      el("p", { class: "mod-kicker" }, "Course completion"), el("h2", { class: "mod-title" }, "Your certificate")));
    if (!allDone()) {
      const left = TASKS.length - doneCount();
      const firstOpen = MODULES.find((m) => !moduleDone(m));
      app.append(el("div", { class: "locked-box" },
        el("p", {}, "🔒 Complete every task to unlock your certificate - " + left + " to go."),
        el("a", { class: "btn btn-primary", href: "#" + firstOpen.id }, "Continue with " + firstOpen.title)));
      return;
    }
    const s = summary();
    const stats = el("div", { class: "cert-stats" },
      stat(s.overall + "%", "Overall score"), stat(s.grade, "Grade"),
      stat(s.firstTry + " / " + TASKS.length, "Passed first time"), stat(String(s.hints), "Hints used"),
      stat(String(s.solutions), "Solutions viewed"));
    const modTable = el("table", { class: "cert-table" },
      el("thead", {}, el("tr", {}, el("th", {}, "Module"), el("th", {}, "Score"))),
      el("tbody", {}, s.modules.map((m) => el("tr", {}, el("td", {}, m.title), el("td", {}, m.score + "%")))));
    const nameInput = el("input", { type: "text", id: "cert-name", maxlength: "60", value: progress.name, placeholder: "e.g. Ada Lovelace", autocomplete: "name" });
    const canvas = el("canvas", { class: "cert-canvas", width: 2000, height: 1414, role: "img", "aria-label": "Certificate preview" });
    const pdfBtn = el("button", { type: "button", class: "btn btn-primary" }, "Download PDF");
    const imgBtn = el("button", { type: "button", class: "btn" }, "Download PNG");
    const draw = () => { progress.name = nameInput.value.trim(); saveProgress(); drawCertificate(canvas, s); };
    nameInput.addEventListener("input", draw);
    pdfBtn.addEventListener("click", () => { draw(); downloadPdf(canvas); });
    imgBtn.addEventListener("click", () => { draw(); canvas.toBlob((b) => saveBlob(b, fileName("png")), "image/png"); });

    app.append(el("p", { class: "lesson-text" }, "Congratulations - you've completed every task in " + COURSE.title + ". Here's how you did:"),
      stats, modTable,
      el("div", { class: "cert-form" }, el("label", { for: "cert-name" }, "Name for the certificate"), nameInput),
      el("div", { class: "cert-preview" }, canvas),
      el("div", { class: "toolbar" }, pdfBtn, imgBtn),
      el("p", { class: "fine-print" }, "Scores: each task starts at 100%, loses 10% per wrong answer submitted with Check (up to 4) and 10% if the hint was used, with a minimum of 50%; viewing a solution caps the task at 40%. Distinction ≥ 90%, Merit ≥ 75%."),
      el("div", { class: "next-steps lesson-text", html:
        "<h3>Where next?</h3><p>You can now drive motors precisely, read and filter sensors, build reactive and feedback controllers, and combine them into state machines that carry out tasks. Build a real one with the <a href=\"../../tutorials/openEduBot.html\">OpenEduBot tutorial</a>, or try evolving controllers instead of writing them in the <a href=\"../../tutorials/GARobotTutorial.html\">GA self-learning robot tutorial</a>.</p>" }));
    const go = () => draw();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(go); else go();
  }
  const stat = (big, small) => el("div", { class: "stat" }, el("div", { class: "stat-big" }, big), el("div", { class: "stat-small" }, small));
  const fileName = (ext) => "intro-to-robotics-certificate" + (progress.name ? "-" + progress.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") : "") + "." + ext;

  function drawCertificate(canvas, s) {
    const c = canvas.getContext("2d");
    const W = canvas.width, H = canvas.height;
    const INK = "#0f0f0f", ACCENT = "#910000", MUTED = "#5b6470", RULE = "#d9dde3";
    const serif = "Georgia, 'Times New Roman', serif", sans = "Arial, Helvetica, sans-serif";
    c.save();
    c.fillStyle = "#fff"; c.fillRect(0, 0, W, H);
    // borders
    c.strokeStyle = INK; c.lineWidth = 10; c.strokeRect(45, 45, W - 90, H - 90);
    c.strokeStyle = ACCENT; c.lineWidth = 3; c.strokeRect(70, 70, W - 140, H - 140);
    // corner marks
    c.fillStyle = ACCENT;
    for (const [x, y] of [[70, 70], [W - 70, 70], [70, H - 70], [W - 70, H - 70]]) c.fillRect(x - 9, y - 9, 18, 18);

    const center = (text, y, font, color, spacing) => {
      c.font = font; c.fillStyle = color; c.textAlign = "center"; c.textBaseline = "alphabetic";
      if (spacing && "letterSpacing" in c) c.letterSpacing = spacing + "px";
      c.fillText(text, W / 2, y);
      if ("letterSpacing" in c) c.letterSpacing = "0px";
    };
    center("SHEP AI  ·  SHEPAI.GITHUB.IO", 175, "600 26px " + sans, MUTED, 6);
    center("Certificate of Completion", 290, "bold 96px " + serif, INK);
    center("This certifies that", 385, "italic 36px " + serif, MUTED);
    let name = progress.name || "Your Name";
    let size = 92;
    c.font = "bold " + size + "px " + serif;
    while (c.measureText(name).width > W - 500 && size > 40) { size -= 4; c.font = "bold " + size + "px " + serif; }
    center(name, 500, "bold " + size + "px " + serif, progress.name ? ACCENT : "#c9b8b8");
    c.fillStyle = RULE; c.fillRect(W / 2 - 520, 535, 1040, 3);
    center("has successfully completed the online course", 605, "34px " + serif, INK);
    center(COURSE.title, 700, "bold 70px " + serif, INK);
    center(COURSE.subtitle, 760, "30px " + sans, MUTED);

    // performance boxes
    const boxes = [
      [s.overall + "%", "Overall score"], [s.grade, "Grade"],
      [s.firstTry + " / " + TASKS.length, "Passed first time"], [s.hints + " · " + s.solutions, "Hints · solutions"],
    ];
    const bw = 330, bh = 140, gap = 40, bx0 = (W - (boxes.length * bw + (boxes.length - 1) * gap)) / 2, by = 820;
    boxes.forEach(([big, small], i) => {
      const x = bx0 + i * (bw + gap);
      c.fillStyle = "#f6f6f4"; c.fillRect(x, by, bw, bh);
      c.fillStyle = i === 1 ? ACCENT : INK; c.fillRect(x, by, bw, 6);
      c.textAlign = "center";
      c.font = "bold 50px " + serif; c.fillStyle = i === 1 ? ACCENT : INK; c.fillText(big, x + bw / 2, by + 78);
      c.font = "24px " + sans; c.fillStyle = MUTED; c.fillText(small, x + bw / 2, by + 118);
    });

    // module breakdown
    const mx0 = 260, mw = W - 520, my = 1010, colW = mw / s.modules.length;
    s.modules.forEach((m, i) => {
      const x = mx0 + i * colW + 14, w = colW - 28;
      c.fillStyle = RULE; c.fillRect(x, my + 30, w, 12);
      c.fillStyle = m.score >= 90 ? INK : ACCENT; c.fillRect(x, my + 30, w * m.score / 100, 12);
      c.textAlign = "left"; c.font = "bold 22px " + sans; c.fillStyle = INK;
      c.fillText(m.score + "%", x, my + 20);
      c.font = "19px " + sans; c.fillStyle = MUTED;
      wrapText(c, m.title, x, my + 72, w, 24, 2);
    });

    // footer: date, id, signature
    const fy = 1250;
    c.textAlign = "left"; c.fillStyle = INK; c.font = "30px " + serif; c.fillText(fmtDate(progress.finished), 200, fy);
    c.fillStyle = RULE; c.fillRect(200, fy + 18, 420, 2);
    c.fillStyle = MUTED; c.font = "22px " + sans; c.fillText("Date completed", 200, fy + 52);

    c.textAlign = "center"; c.fillStyle = INK; c.font = "26px 'Courier New', monospace"; c.fillText(certId(), W / 2, fy);
    c.fillStyle = MUTED; c.font = "22px " + sans; c.fillText("Certificate ID", W / 2, fy + 52);

    c.textAlign = "right"; c.fillStyle = INK; c.font = "italic 46px 'Brush Script MT', 'Segoe Script', 'Lucida Handwriting', cursive, " + serif;
    c.fillText(COURSE.author, W - 200, fy - 4);
    c.fillStyle = RULE; c.fillRect(W - 620, fy + 18, 420, 2);
    c.fillStyle = MUTED; c.font = "22px " + sans; c.fillText(COURSE.author + ", course author", W - 200, fy + 52);
    c.restore();
  }

  function wrapText(c, text, x, y, maxW, lh, maxLines) {
    const words = text.split(" ");
    let line = "", lines = 0;
    for (let i = 0; i < words.length; i++) {
      const test = line ? line + " " + words[i] : words[i];
      if (c.measureText(test).width > maxW && line) {
        c.fillText(line, x, y + lines * lh);
        lines++; line = words[i];
        if (lines === maxLines - 1) { line = words.slice(i).join(" "); break; }
      } else line = test;
    }
    while (c.measureText(line).width > maxW && line.length > 1) line = line.slice(0, -2) + "…";
    c.fillText(line, x, y + lines * lh);
  }

  function saveBlob(blob, name) {
    const a = el("a", { href: URL.createObjectURL(blob), download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  // Minimal one-page PDF (A4 landscape) wrapping the certificate as a JPEG - no library needed.
  function downloadPdf(canvas) {
    const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
    const bin = atob(dataUrl.split(",")[1]);
    const jpg = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) jpg[i] = bin.charCodeAt(i);
    const enc = new TextEncoder();
    const parts = [], offsets = [];
    let len = 0;
    const push = (x) => { const b = typeof x === "string" ? enc.encode(x) : x; parts.push(b); len += b.length; };
    const obj = (n, body) => { offsets[n] = len; push(n + " 0 obj\n"); body(); push("\nendobj\n"); };
    const PW = 842, PH = 595;
    const content = "q " + PW + " 0 0 " + PH + " 0 0 cm /Im0 Do Q";
    const title = (COURSE.title + " - certificate").replace(/[()\\]/g, "");
    push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
    obj(1, () => push("<< /Type /Catalog /Pages 2 0 R >>"));
    obj(2, () => push("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"));
    obj(3, () => push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + PW + " " + PH + "] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>"));
    obj(4, () => {
      push("<< /Type /XObject /Subtype /Image /Width " + canvas.width + " /Height " + canvas.height +
        " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + jpg.length + " >>\nstream\n");
      push(jpg); push("\nendstream");
    });
    obj(5, () => push("<< /Length " + content.length + " >>\nstream\n" + content + "\nendstream"));
    obj(6, () => push("<< /Title (" + title + ") /Author (" + COURSE.author + ") /Creator (shepai.github.io) >>"));
    const xref = len;
    let x = "xref\n0 7\n0000000000 65535 f \n";
    for (let n = 1; n <= 6; n++) x += String(offsets[n]).padStart(10, "0") + " 00000 n \n";
    push(x + "trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n" + xref + "\n%%EOF\n");
    saveBlob(new Blob(parts, { type: "application/pdf" }), fileName("pdf"));
  }

  // ------------------------------------------------------------ start up
  $("#gtgp-reset").addEventListener("click", () => {
    if (!window.confirm("Reset all your progress for this course? Your saved code will be cleared too.")) return;
    progress = blankProgress();
    saveProgress();
    TASKS.forEach((t) => store.del("irb-draft-" + t.id));
    location.hash = "#m1";
    route();
    updateProgressUI();
  });
  window.addEventListener("hashchange", route);
  if (!location.hash) {
    // Resume where the learner left off.
    const firstOpen = MODULES.find((m) => !moduleDone(m));
    history.replaceState(null, "", "#" + (firstOpen ? firstOpen.id : "certificate"));
  }
  engine.start();
  route();
  updateProgressUI();
})();
