#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const URLS_PATH = path.join(ROOT, "urls.json");
const APPLY_MODE = process.argv.includes("--apply");

const UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

const BLOCKED_HOST_PATTERNS = [
  /parking|sedo|bodis|hugedomains|dan\.com|afternic|godaddy/i,
  /jio\.com|airtel|vodafone|bsnl|actcorp|dot\.gov|blocked|notice/i,
  /localhost|127\.0\.0\.1|0\.0\.0\.0/i
];

function getOriginSafe(rawUrl) {
  try {
    return new URL(rawUrl).origin.replace(/\/+$/, "");
  } catch {
    return "";
  }
}

function isSafeRedirectOrigin(newOrigin, hostHint) {
  if (!newOrigin) return false;
  let hostname;
  try {
    hostname = new URL(newOrigin).hostname.toLowerCase();
  } catch {
    return false;
  }
  if (BLOCKED_HOST_PATTERNS.some((re) => re.test(hostname))) {
    return false;
  }
  if (hostHint && !hostname.includes(String(hostHint).toLowerCase())) {
    return false;
  }
  return true;
}

async function probeUrl(rawUrl) {
  const start = Date.now();
  try {
    const res = await fetch(rawUrl, {
      method: "GET",
      redirect: "follow",
      headers: {
        "User-Agent": UA,
        Accept: "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9"
      },
      signal: AbortSignal.timeout(12000)
    });

    const elapsedMs = Date.now() - start;
    const finalOrigin = getOriginSafe(res.url || rawUrl);
    const serverHdr = (res.headers.get("server") || "").toLowerCase();
    const cfRay = res.headers.get("cf-ray") || "";
    const textChunk = (await res.text().catch(() => "")).slice(0, 2000).toLowerCase();
    const isCfChallenge =
      (res.status === 403 || res.status === 503) &&
      (Boolean(cfRay) || serverHdr.includes("cloudflare") || textChunk.includes("just a moment") || textChunk.includes("cf-chl"));

    return {
      ok: res.status >= 200 && res.status < 400,
      cfProtected: isCfChallenge,
      status: res.status,
      finalOrigin,
      elapsedMs,
      error: ""
    };
  } catch (err) {
    return {
      ok: false,
      cfProtected: false,
      status: 0,
      finalOrigin: "",
      elapsedMs: Date.now() - start,
      error: err?.cause?.code || err?.name || err?.message || "ERR"
    };
  }
}

async function checkProvider(id, cfg) {
  const currentOrigin = getOriginSafe(cfg.url);
  const res = await probeUrl(cfg.url);

  if (res.ok || res.cfProtected) {
    const changedOrigin = res.finalOrigin && res.finalOrigin !== currentOrigin;
    if (changedOrigin && res.ok) {
      const safe = isSafeRedirectOrigin(res.finalOrigin, cfg.hostHint);
      if (safe && cfg.autoUpdate) {
        return {
          id,
          name: cfg.name,
          status: "REDIRECT_UPDATE",
          http: res.status,
          ms: res.elapsedMs,
          current: cfg.url,
          proposed: res.finalOrigin,
          note: `Safe redirect -> ${res.finalOrigin}`
        };
      }
      return {
        id,
        name: cfg.name,
        status: "REDIRECT_REVIEW",
        http: res.status,
        ms: res.elapsedMs,
        current: cfg.url,
        proposed: "",
        note: `Redirected to ${res.finalOrigin} (${cfg.autoUpdate ? "hostHint mismatch" : "autoUpdate off"})`
      };
    }

    return {
      id,
      name: cfg.name,
      status: res.cfProtected ? "OK_CF" : "OK",
      http: res.status,
      ms: res.elapsedMs,
      current: cfg.url,
      proposed: "",
      note: res.cfProtected ? "Reachable (Cloudflare)" : "Healthy"
    };
  }

  // Primary failed -> test configured fallbacks
  const fallbacks = Array.isArray(cfg.fallbacks) ? cfg.fallbacks : [];
  for (const fb of fallbacks) {
    const fbRes = await probeUrl(fb);
    if (fbRes.ok || fbRes.cfProtected) {
      const target = fbRes.finalOrigin || getOriginSafe(fb);
      if (isSafeRedirectOrigin(target, cfg.hostHint) && cfg.autoUpdate) {
        return {
          id,
          name: cfg.name,
          status: "FALLBACK_UPDATE",
          http: fbRes.status,
          ms: fbRes.elapsedMs,
          current: cfg.url,
          proposed: target,
          note: `Primary down (${res.status || res.error}); fallback healthy -> ${target}`
        };
      }
    }
  }

  return {
    id,
    name: cfg.name,
    status: "DOWN",
    http: res.status,
    ms: res.elapsedMs,
    current: cfg.url,
    proposed: "",
    note: res.status ? `HTTP ${res.status}` : res.error
  };
}

async function main() {
  const urlsMap = JSON.parse(fs.readFileSync(URLS_PATH, "utf8"));
  const entries = Object.entries(urlsMap);

  console.log(`Checking ${entries.length} provider domains (mode: ${APPLY_MODE ? "APPLY" : "DRY-RUN"})...\n`);
  const results = await Promise.all(entries.map(([id, cfg]) => checkProvider(id, cfg)));

  const icon = {
    OK: "OK  ",
    OK_CF: "CF  ",
    REDIRECT_UPDATE: "UPD ",
    FALLBACK_UPDATE: "FBK ",
    REDIRECT_REVIEW: "REV ",
    DOWN: "DOWN"
  };

  for (const r of results) {
    console.log(
      `[${icon[r.status] || r.status}] ${r.id.padEnd(14)} | HTTP ${String(r.http).padEnd(3)} | ${String(r.ms).padStart(4)}ms | ${r.note}`
    );
  }

  let updatesApplied = 0;
  if (APPLY_MODE) {
    for (const r of results) {
      if ((r.status === "REDIRECT_UPDATE" || r.status === "FALLBACK_UPDATE") && r.proposed) {
        urlsMap[r.id].url = r.proposed;
        updatesApplied++;
      }
    }
    if (updatesApplied > 0) {
      fs.writeFileSync(URLS_PATH, JSON.stringify(urlsMap, null, 2) + "\n", "utf8");
      console.log(`\nApplied ${updatesApplied} verified domain update(s) to urls.json. Running sync-domains.js...`);
      execFileSync(process.execPath, [path.join(__dirname, "sync-domains.js")], { stdio: "inherit" });
    } else {
      console.log("\nNo automatic domain updates needed.");
    }
  }

  if (process.env.GITHUB_STEP_SUMMARY) {
    const lines = [
      "## GalxPlay Provider Domain Health Report",
      "",
      "| Provider | Status | HTTP | Time | Current URL | Notes |",
      "| :--- | :--- | :---: | :---: | :--- | :--- |"
    ];
    for (const r of results) {
      lines.push(`| **${r.name}** (\`${r.id}\`) | \`${r.status}\` | ${r.http || "-"} | ${r.ms}ms | ${r.current} | ${r.note} |`);
    }
    lines.push("", `**Updates applied:** ${updatesApplied}`);
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n", "utf8");
  }
}

main().catch((err) => {
  console.error("URL check failed:", err);
  process.exit(1);
});
