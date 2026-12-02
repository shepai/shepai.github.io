/*
 * Intro to Robotics - Python engine.
 * Runs Pyodide (CPython compiled to WebAssembly) in a Web Worker, with the
 * robot simulator (robosim.py) loaded. Running in a worker means an endless
 * loop can be stopped without freezing the page.
 *
 * Messages in:  {type:"init", base}  {type:"run", id, code, check, mode, world}
 * Messages out: {type:"status", text}  {type:"ready"}  {type:"init-error", error}
 *               {type:"started", id}  {type:"result", id, result}  {type:"run-error", id, error}
 */

// Tried in order - if a CDN version ever disappears, the next one is used.
const PYODIDE_VERSIONS = ["0.27.7", "0.27.2", "0.26.4"];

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
  status("Building the robot…");
  const src = await (await fetch(base + "robosim.py", { cache: "no-cache" })).text();
  pyodide.FS.writeFile("robosim.py", src);
  await pyodide.runPythonAsync("import sys\nsys.path.insert(0, '.')\nimport robosim");
}

async function run(msg) {
  postMessage({ type: "started", id: msg.id });
  try {
    pyodide.globals.set("_payload", JSON.stringify({ code: msg.code, check: msg.check, mode: msg.mode, world: msg.world }));
    const out = await pyodide.runPythonAsync("robosim.run(_payload)");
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
  }
};
