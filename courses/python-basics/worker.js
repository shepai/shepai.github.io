/*
 * Getting to Grips with Python - Python engine.
 * Runs Pyodide (CPython compiled to WebAssembly) inside a Web Worker so that
 * long-running or infinite-looping code can be stopped without freezing the page.
 *
 * Messages in:  {type:"init", base}  {type:"run", id, code, check, mode}  {type:"preload", packages}
 * Messages out: {type:"status", text}  {type:"ready"}  {type:"init-error", error}
 *               {type:"started", id}  {type:"result", id, result}  {type:"run-error", id, error}
 */

// Tried in order - if a CDN version ever disappears, the next one is used.
const PYODIDE_VERSIONS = ["0.27.7", "0.27.2", "0.26.4"];
const DATA_FILES = ["plant_growth_data.csv", "plant_growth_sunlight_data.csv", "datalog.csv"];

let pyodide = null;
let queue = Promise.resolve();

function status(text) { postMessage({ type: "status", text }); }

function enqueue(job) {
  queue = queue.then(job, job);
  return queue;
}

async function init(base) {
  let lastErr = null;
  for (const v of PYODIDE_VERSIONS) {
    const url = "https://cdn.jsdelivr.net/pyodide/v" + v + "/full/";
    try {
      status("Downloading Python…");
      importScripts(url + "pyodide.js");
      pyodide = await loadPyodide({ indexURL: url });
      break;
    } catch (e) {
      lastErr = e;
      pyodide = null;
    }
  }
  if (!pyodide) throw lastErr || new Error("Could not load Pyodide");

  status("Preparing course files…");
  for (const f of DATA_FILES) {
    const r = await fetch(base + "data/" + f);
    if (r.ok) pyodide.FS.writeFile(f, await r.text());
  }
  const harness = await (await fetch(base + "harness.py", { cache: "no-cache" })).text();
  pyodide.FS.writeFile("harness.py", harness);
  await pyodide.runPythonAsync("import sys\nsys.path.insert(0, '.')\nimport harness");
}

async function ensurePackages(src) {
  const msg = (m) => { if (/Loading|Loaded/.test(m)) status(m.replace(/^Loading /, "Loading library: ")); };
  await pyodide.loadPackagesFromImports(src, { messageCallback: msg });
  // the harness imports matplotlib itself when the code uses plt.
  if (/matplotlib|plt\./.test(src)) await pyodide.loadPackage(["matplotlib"], { messageCallback: msg });
}

async function run(msg) {
  const src = (msg.code || "") + "\n" + (msg.check || "");
  try {
    await ensurePackages(src);
  } catch (e) {
    // Unknown imports are reported as a normal Python error when the code runs.
  }
  postMessage({ type: "started", id: msg.id });
  try {
    pyodide.globals.set("_payload", JSON.stringify({ code: msg.code, check: msg.check, mode: msg.mode }));
    const out = await pyodide.runPythonAsync("harness.run(_payload)");
    postMessage({ type: "result", id: msg.id, result: JSON.parse(out) });
  } catch (e) {
    postMessage({ type: "run-error", id: msg.id, error: String(e && e.message || e) });
  }
}

onmessage = (ev) => {
  const msg = ev.data || {};
  if (msg.type === "init") {
    enqueue(async () => {
      try {
        await init(msg.base);
        postMessage({ type: "ready" });
      } catch (e) {
        postMessage({ type: "init-error", error: String(e && e.message || e) });
      }
    });
  } else if (msg.type === "run") {
    enqueue(() => (pyodide ? run(msg) : postMessage({ type: "run-error", id: msg.id, error: "Python isn't loaded." })));
  } else if (msg.type === "preload") {
    enqueue(async () => {
      if (!pyodide) return;
      try {
        await pyodide.loadPackage(msg.packages || []);
        postMessage({ type: "status-clear" });
      } catch (e) { /* loaded on demand instead */ }
    });
  }
};
