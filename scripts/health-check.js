#!/usr/bin/env node
/**
 * GalxPlay Deep Provider Health Monitor (All SFW + NSFW Video, Anime & Manga)
 * Verifies real Home -> Details -> Live Stream / Manga Image Page in a QuickJS-like sandbox.
 */

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");
const REPO_PATH = path.join(ROOT, "repo.json");
const DEFAULT_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

// Known upstream blockers that require native app changes (tracked transparently without triggering death alerts)
const KNOWN_ISSUES = {
  anidream: "Upstream added ECDH P-256 encryption (needs native crypto bridge in GalxPlay)",
  "4khdhub": "Upstream HubCloud servers mostly return ZIP/401/403 links on new posts (skipped by user)"
};

// Providers verified OK on mobile/residential networks that block GitHub Actions datacenter (Azure) IPs.
// Only downgraded to CI_BLOCKED when running in CI (--ci / GITHUB_ACTIONS=true); local phone runs remain strict.
const CI_IP_BLOCKED_PROVIDERS = new Set([
  "pvrplay",
  "movieboxwatch",
  "bingr",
  "flamecomics",
  "weebcentral",
  "atsumaru",
  "mangadot",
  "moviesdrive",
  "missav",
  "123av",
  "watchanimeworld",
  "animesky",
  "hentaihaven",
  "xhamster",
  "eporner",
  "imhentai"
]);

let IS_CI_ENV = process.env.GITHUB_ACTIONS === "true";

function parseArgs(argv) {
  const opts = {
    concurrency: 5,
    sfwOnly: false,
    filter: null,
    jsonOut: "",
    ci: process.env.GITHUB_ACTIONS === "true"
  };
  for (const arg of argv) {
    if (arg === "--sfw-only") opts.sfwOnly = true;
    else if (arg === "--ci") opts.ci = true;
    else if (arg.startsWith("--concurrency=")) opts.concurrency = Math.max(1, parseInt(arg.split("=")[1], 10) || 5);
    else if (arg.startsWith("--filter=")) {
      opts.filter = new Set(arg.split("=")[1].split(",").map((s) => s.trim().toLowerCase()).filter(Boolean));
    } else if (arg.startsWith("--json=")) {
      opts.jsonOut = arg.slice("--json=".length).trim();
    }
  }
  return opts;
}

function mergeHeaders(base, extra) {
  const out = {};
  const seen = {};
  for (const src of [base, extra]) {
    if (!src || typeof src !== "object") continue;
    for (const [k, v] of Object.entries(src)) {
      if (v === undefined || v === null || v === "") continue;
      const low = k.toLowerCase();
      if (seen[low]) delete out[seen[low]];
      seen[low] = k;
      out[k] = String(v);
    }
  }
  if (!seen["user-agent"]) out["User-Agent"] = DEFAULT_UA;
  return out;
}

async function httpRequest(method, url, body, headersJson) {
  let extra = {};
  if (typeof headersJson === "string" && headersJson.trim()) {
    try { extra = JSON.parse(headersJson); } catch {}
  } else if (headersJson && typeof headersJson === "object") {
    extra = headersJson;
  }
  const headers = mergeHeaders({}, extra);
  try {
    const res = await fetch(String(url), {
      method,
      headers,
      body: method === "POST" ? (body !== undefined && body !== null ? String(body) : "") : undefined,
      redirect: "follow",
      signal: AbortSignal.timeout(15000)
    });
    const text = await res.text();
    return JSON.stringify({
      status: res.status,
      ok: res.ok,
      url: res.url,
      body: text,
      headers: Object.fromEntries(res.headers.entries())
    });
  } catch (e) {
    return JSON.stringify({
      status: 0,
      ok: false,
      url: String(url),
      body: "",
      headers: {},
      error: String(e && e.message ? e.message : e)
    });
  }
}

function resolveUrlImpl(base, rel) {
  if (!rel) return String(base || "");
  try {
    return new URL(String(rel), String(base || "https://example.com")).toString();
  } catch {
    return String(rel);
  }
}

function loadProvider(filePath) {
  const code = fs.readFileSync(filePath, "utf8");
  const mod = { exports: {} };
  const sandbox = {
    console: { log: () => {}, warn: () => {}, error: () => {} },
    URL,
    URLSearchParams,
    Uint8Array,
    atob,
    btoa,
    Buffer,
    TextEncoder,
    TextDecoder,
    setTimeout,
    clearTimeout,
    module: mod,
    exports: mod.exports,
    host: {
      httpGet: (u, h) => httpRequest("GET", u, null, h),
      httpPost: (u, b, h) => httpRequest("POST", u, b, h),
      httpGetWithHeaders: (u, h) => httpRequest("GET", u, null, h),
      resolveUrl: resolveUrlImpl,
      log: () => {}
    }
  };
  vm.createContext(sandbox);
  return vm.runInContext(
    code + "\n;(typeof provider !== 'undefined' ? provider : module.exports);",
    sandbox,
    { filename: filePath }
  );
}

function collectHomeItems(homeRes) {
  const items = [];
  const seen = new Set();
  const push = (it) => {
    if (!it || !it.url || seen.has(it.url)) return;
    seen.add(it.url);
    items.push(it);
  };
  if (homeRes && Array.isArray(homeRes.sections)) {
    for (const sec of homeRes.sections) {
      if (Array.isArray(sec && sec.items)) {
        for (const it of sec.items) push(it);
      }
    }
  } else if (homeRes && Array.isArray(homeRes.items)) {
    for (const it of homeRes.items) push(it);
  }
  return items;
}

async function probeStream(stream) {
  const url = String((stream && stream.url) || "").trim();
  if (!url || !/^https?:\/\//i.test(url)) return { ok: false, info: "Invalid URL" };

  const headers = mergeHeaders({}, stream.headers);
  const isHls = Boolean(stream.isHls) || /\.m3u8(\?|$)/i.test(url);

  try {
    if (isHls) {
      const r = await fetch(url, { headers, redirect: "follow", signal: AbortSignal.timeout(12000) });
      const txt = await r.text();
      if ((r.status === 200 || r.status === 206) && txt.includes("#EXTM3U")) {
        return { ok: true, info: `HLS ${r.status}` };
      }
      return { ok: false, info: `HLS HTTP ${r.status}` };
    }

    const r = await fetch(url, {
      headers: mergeHeaders(headers, { Range: "bytes=0-2047" }),
      redirect: "follow",
      signal: AbortSignal.timeout(12000)
    });
    const ct = (r.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    await r.body?.cancel();
    if ((r.status === 200 || r.status === 206) && !ct.includes("text/html")) {
      return { ok: true, info: `Direct ${r.status} (${ct || "bin"})` };
    }
    return { ok: false, info: `Direct HTTP ${r.status}${ct ? ` (${ct})` : ""}` };
  } catch (e) {
    return { ok: false, info: `NetErr: ${String(e.message || e).slice(0, 32)}` };
  }
}

async function probeMangaImage(pageEntry, fallbackHeaders) {
  const url =
    typeof pageEntry === "string"
      ? pageEntry.trim()
      : String((pageEntry && (pageEntry.url || pageEntry.imageUrl || pageEntry.src)) || "").trim();
  if (!url || !/^https?:\/\//i.test(url)) return { ok: false, info: "Invalid page URL" };

  const pageHdrs = pageEntry && typeof pageEntry === "object" ? pageEntry.headers : null;
  const headers = mergeHeaders(mergeHeaders(fallbackHeaders, pageHdrs), { Range: "bytes=0-2047" });

  try {
    const r = await fetch(url, { headers, redirect: "follow", signal: AbortSignal.timeout(12000) });
    const ct = (r.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    await r.body?.cancel();
    if ((r.status === 200 || r.status === 206) && !ct.includes("text/html")) {
      return { ok: true, info: `Image ${r.status} (${ct || "img"})` };
    }
    return { ok: false, info: `Image HTTP ${r.status}${ct ? ` (${ct})` : ""}` };
  } catch (e) {
    return { ok: false, info: `NetErr: ${String(e.message || e).slice(0, 32)}` };
  }
}

async function checkSingleProviderCore(entry) {
  const started = Date.now();
  const filePath = path.join(ROOT, entry.url);
  const isManga = String(entry.contentType || "").toLowerCase() === "manga";
  const category = isManga ? "Manga" : "Video";
  const tier = entry.nsfw ? "NSFW" : "SFW";

  const makeResult = (status, detail) => ({
    id: entry.id,
    name: entry.name || entry.id,
    tier,
    category,
    status,
    detail: String(detail || "").replace(/\s+/g, " ").trim().slice(0, 120),
    ms: Date.now() - started
  });

  if (!fs.existsSync(filePath)) {
    return makeResult("DEAD", `Missing file ${entry.url}`);
  }

  let p;
  try {
    p = loadProvider(filePath);
  } catch (e) {
    return makeResult("DEAD", `Load error: ${e.message || e}`);
  }

  // Step 1: Home
  let homeRes;
  try {
    homeRes = await p.getHome(1);
  } catch (e) {
    return makeResult("DEAD", `getHome failed: ${e.message || e}`);
  }
  const items = collectHomeItems(homeRes);
  if (!items.length) {
    return makeResult("DEAD", "getHome returned 0 items");
  }

  // Step 2 + 3: Try up to 2 home items to avoid false positives from a single broken post
  let lastReason = "Unknown playback failure";
  const sampleItems = items.slice(0, 4);

  for (const item of sampleItems) {
    let det;
    try {
      det = await p.getDetails(item.url);
    } catch (e) {
      lastReason = `getDetails failed: ${e.message || e}`;
      continue;
    }
    if (!det) {
      lastReason = "getDetails returned empty";
      continue;
    }

    if (isManga || typeof p.getPages === "function") {
      const chList = Array.isArray(det.chapters) && det.chapters.length
        ? det.chapters
        : (Array.isArray(det.episodes) && det.episodes.length ? det.episodes : []);
      const targetUrl = chList.length ? chList[0].url : ((det.item && det.item.url) || item.url);
      if (!targetUrl) {
        lastReason = "No chapter URL found";
        continue;
      }

      let pagesRes;
      try {
        pagesRes = await p.getPages(targetUrl);
      } catch (e) {
        lastReason = `getPages failed: ${e.message || e}`;
        continue;
      }
      const pages = Array.isArray(pagesRes) ? pagesRes : (Array.isArray(pagesRes && pagesRes.pages) ? pagesRes.pages : []);
      if (!pages.length) {
        lastReason = `0 pages for "${String(item.title || "").slice(0, 24)}"`;
        continue;
      }

      const fallbackHdrs = (pagesRes && pagesRes.headers) || {};
      for (const pg of pages.slice(0, 2)) {
        const pr = await probeMangaImage(pg, fallbackHdrs);
        if (pr.ok) {
          return makeResult("OK", `${items.length} home | ${pages.length} pages | ${pr.info}`);
        }
        lastReason = pr.info;
      }
    } else {
      const epList = Array.isArray(det.episodes) && det.episodes.length ? det.episodes : [];
      const targetUrls = epList.length
        ? epList.slice(0, 2).map((e) => e.url).filter(Boolean)
        : [((det.item && det.item.url) || item.url)].filter(Boolean);

      if (!targetUrls.length) {
        lastReason = "No playable episode/movie URL";
        continue;
      }

      for (const tUrl of targetUrls) {
        let stRes;
        try {
          stRes = await p.getStreams(tUrl);
        } catch (e) {
          lastReason = `getStreams failed: ${e.message || e}`;
          continue;
        }
        const streams = Array.isArray(stRes && stRes.streams) ? stRes.streams : [];
        if (!streams.length) {
          lastReason = `0 streams for "${String(item.title || "").slice(0, 24)}"`;
          continue;
        }

        for (const s of streams.slice(0, 3)) {
          const pr = await probeStream(s);
          if (pr.ok) {
            return makeResult("OK", `${items.length} home | ${streams.length} streams | ${pr.info}`);
          }
          lastReason = pr.info;
        }
      }
    }
  }

  return makeResult("DEAD", lastReason);
}

async function checkProviderWithTimeout(entry) {
  const timeoutMs = 45000;
  let timer;
  const result = await Promise.race([
    checkSingleProviderCore(entry),
    new Promise((resolve) => {
      timer = setTimeout(() => {
        resolve({
          id: entry.id,
          name: entry.name || entry.id,
          tier: entry.nsfw ? "NSFW" : "SFW",
          category: String(entry.contentType || "").toLowerCase() === "manga" ? "Manga" : "Video",
          status: "DEAD",
          detail: "Timed out after 45s",
          ms: timeoutMs
        });
      }, timeoutMs);
    })
  ]);
  clearTimeout(timer);

  if (result.status === "DEAD" && KNOWN_ISSUES[entry.id]) {
    result.status = "KNOWN";
    result.detail = KNOWN_ISSUES[entry.id];
  } else if (result.status === "DEAD" && IS_CI_ENV && CI_IP_BLOCKED_PROVIDERS.has(entry.id)) {
    result.status = "CI_BLOCKED";
    result.detail = `CI IP blocked (OK on phone): ${result.detail}`;
  }
  return result;
}

async function runPool(items, concurrency, worker) {
  const results = new Array(items.length);
  let nextIdx = 0;
  async function runner() {
    while (true) {
      const i = nextIdx++;
      if (i >= items.length) break;
      results[i] = await worker(items[i], i);
    }
  }
  const workers = [];
  for (let w = 0; w < Math.min(concurrency, items.length); w++) {
    workers.push(runner());
  }
  await Promise.all(workers);
  return results;
}

(async () => {
  const opts = parseArgs(process.argv.slice(2));
  IS_CI_ENV = Boolean(opts.ci);
  const repo = JSON.parse(fs.readFileSync(REPO_PATH, "utf8"));
  let providers = Array.isArray(repo.providers) ? repo.providers : [];
  if (opts.sfwOnly) providers = providers.filter((p) => !p.nsfw);
  if (opts.filter) providers = providers.filter((p) => opts.filter.has(String(p.id).toLowerCase()));

  const startedAt = new Date().toISOString();
  console.log(`GalxPlay Deep Health Check — ${providers.length} providers (concurrency=${opts.concurrency})\n`);

  const results = await runPool(providers, opts.concurrency, checkProviderWithTimeout);

  const okList = results.filter((r) => r.status === "OK");
  const deadList = results.filter((r) => r.status === "DEAD");
  const ciBlockedList = results.filter((r) => r.status === "CI_BLOCKED");
  const knownList = results.filter((r) => r.status === "KNOWN");

  for (const r of results) {
    const icon =
      r.status === "OK"
        ? "OK   "
        : r.status === "KNOWN"
          ? "KNOWN"
          : r.status === "CI_BLOCKED"
            ? "CI-BK"
            : "DEAD ";
    console.log(
      `[${icon}] ${r.id.padEnd(15)} | ${r.tier.padEnd(4)} | ${r.category.padEnd(5)} | ${String(r.ms + "ms").padStart(6)} | ${r.detail}`
    );
  }

  console.log(`\nSummary: OK=${okList.length} | DEAD=${deadList.length} | CI_BLOCKED=${ciBlockedList.length} | KNOWN=${knownList.length} | TOTAL=${results.length}`);

  const report = {
    checkedAt: startedAt,
    repoVersion: repo.version || "",
    summary: {
      total: results.length,
      ok: okList.length,
      dead: deadList.length,
      ciBlocked: ciBlockedList.length,
      known: knownList.length
    },
    dead: deadList,
    ciBlocked: ciBlockedList,
    known: knownList,
    results
  };

  if (opts.jsonOut) {
    fs.writeFileSync(opts.jsonOut, JSON.stringify(report, null, 2) + "\n", "utf8");
    console.log(`Report written to ${opts.jsonOut}`);
  }
})().catch((e) => {
  console.error("FATAL HEALTH CHECK ERROR:", e && e.stack ? e.stack : e);
  process.exit(1);
});
