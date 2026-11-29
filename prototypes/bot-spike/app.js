import { Maia3 } from "maia3-js/web";
import FENS from "../bench_fens.json";

const $ = (s) => document.querySelector(s);
const log = (msg) => { const el = $("#log"); el.textContent += msg + "\n"; };
const fmt = (ms) => ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(2)} s`;
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const results = {};

function setRow(key, value, note) {
  results[key] = value;
  const row = document.querySelector(`[data-k="${key}"]`);
  if (row) { row.querySelector(".v").textContent = value; if (note) row.querySelector(".n").textContent = note; }
}

async function fetchWithProgress(url, onProgress) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const total = +res.headers.get("content-length") || 0;
  const reader = res.body.getReader(); const chunks = []; let got = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); got += value.length; onProgress(got, total); }
  const out = new Uint8Array(got); let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

function stockfish() {
  const w = new Worker("sf/stockfish-19-lite-single.js");
  const listeners = new Set();
  w.onmessage = (e) => { const line = typeof e.data === "string" ? e.data : ""; for (const l of [...listeners]) l(line); };
  const send = (c) => w.postMessage(c);
  const until = (pred) => new Promise((res) => { const l = (line) => { if (pred(line)) { listeners.delete(l); res(line); } }; listeners.add(l); });
  return { w, send, until, listeners };
}

async function runSf(sf, fen, cmd) {
  let lastInfo = "";
  const l = (line) => { if (line.startsWith("info depth")) lastInfo = line; };
  sf.listeners.add(l);
  const t = performance.now();
  sf.send(`position fen ${fen}`); sf.send(cmd);
  const best = await sf.until((x) => x.startsWith("bestmove"));
  sf.listeners.delete(l);
  const depth = +(lastInfo.match(/ depth (\d+)/) || [])[1] || 0;
  const nps = +(lastInfo.match(/ nps (\d+)/) || [])[1] || 0;
  return { ms: performance.now() - t, depth, nps, best };
}

async function run() {
  $("#go").disabled = true; $("#log").textContent = "";
  const variant = $("#variant").value;
  const provider = $("#provider").value;
  const ua = navigator.userAgent;
  setRow("device", `${navigator.hardwareConcurrency || "?"} cores, ${navigator.deviceMemory ? navigator.deviceMemory + " GB" : "memory n/a"}`, ua.slice(0, 120));
  setRow("webgpu", "gpu" in navigator ? "available" : "not available");
  try {
    // 1. download
    const t0 = performance.now();
    const bytes = await fetchWithProgress(`models/maia3_5m_${variant}.onnx.wasm`, (g, t) => setRow("download", `${(g / 1e6).toFixed(1)} MB${t ? " / " + (t / 1e6).toFixed(1) + " MB" : ""}`));
    const tDl = performance.now() - t0;
    setRow("download", `${(bytes.length / 1e6).toFixed(1)} MB in ${fmt(tDl)}`, "Network time; cached after first load in the real app");
    // 2. session create
    const t1 = performance.now();
    const maia = new Maia3({ modelBytes: bytes.buffer, wasmPaths: new URL("ort/", location.href).href, numThreads: 1, executionProviders: provider === "webgpu" ? ["webgpu", "wasm"] : ["wasm"], topK: 0 });
    await maia.load();
    const tLoad = performance.now() - t1;
    setRow("init", fmt(tLoad), "Runtime + model start-up (once per app launch)");
    // 3. first prediction (warm up)
    const t2 = performance.now();
    await maia.predict({ fen: FENS[0], selfElo: 1100, topK: 0, temperature: 1 });
    setRow("first", fmt(performance.now() - t2));
    // 4. timed predictions
    const times = [];
    for (let i = 0; i < FENS.length; i++) {
      const s = performance.now();
      await maia.predict({ fen: FENS[i], selfElo: 600 + (i % 8) * 200, topK: 0, temperature: 1 });
      times.push(performance.now() - s);
      setRow("move", `${i + 1}/${FENS.length}…`);
    }
    setRow("move", `${fmt(median(times))} median`, `slowest 5%: ${fmt(pct(times, 0.95))}`);
    // Resample cost (bot may need up to ~3 Maia calls per move when Stockfish vetoes)
    log(`Maia3 ${variant}/${provider}: init ${fmt(tLoad)}, median ${median(times).toFixed(1)} ms, p95 ${pct(times, 0.95).toFixed(1)} ms`);
    // 5. Stockfish
    const sf = stockfish();
    const tS = performance.now();
    sf.send("uci"); await sf.until((x) => x === "uciok");
    sf.send("isready"); await sf.until((x) => x === "readyok");
    setRow("sfinit", fmt(performance.now() - tS));
    const fixed = []; const depths = []; const npss = [];
    for (let i = 0; i < 12; i++) {
      sf.send("ucinewgame");
      const r2 = await runSf(sf, FENS[i * 3], "go depth 10");
      fixed.push(r2.ms);
      sf.send("ucinewgame");
      const r = await runSf(sf, FENS[i * 3 + 1], "go movetime 200");
      depths.push(r.depth); npss.push(r.nps);
      setRow("sf200", `${i + 1}/12…`);
    }
    setRow("sf200", `depth ${median(depths)} reached`, `${Math.round(median(npss) / 1000)}k positions/s`);
    setRow("sfd10", `${fmt(median(fixed))} median`, `slowest: ${fmt(Math.max(...fixed))}`);
    const total = median(times) + 200;
    setRow("verdict", total < 600 ? "Comfortable" : total < 1500 ? "OK, hidden by think time" : "Too slow", `≈${fmt(total)} of compute per bot move, vs 0.5 to 6 s planned think time`);
    log(JSON.stringify(results, null, 1));
    sf.w.terminate(); await maia.close();
  } catch (e) {
    log("ERROR: " + (e && e.stack || e)); setRow("verdict", "Failed", String(e).slice(0, 120));
  }
  $("#go").disabled = false;
  $("#copy").hidden = false;
}
$("#go").addEventListener("click", run);
$("#copy").addEventListener("click", async () => { try { await navigator.clipboard.writeText(JSON.stringify({ ua: navigator.userAgent, ...results })); $("#copy").textContent = "Copied"; } catch { $("#copy").textContent = "Copy failed, screenshot instead"; } });
window.__runBench = run; window.__results = results;
