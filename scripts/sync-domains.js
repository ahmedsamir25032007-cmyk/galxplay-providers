#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const URLS_PATH = path.join(ROOT, "urls.json");
const REPO_PATH = path.join(ROOT, "repo.json");

function normalizeBaseUrl(raw) {
  const cleaned = String(raw || "").trim().replace(/\/+$/, "");
  let parsed;
  try {
    parsed = new URL(cleaned);
  } catch {
    throw new Error(`Invalid URL: ${raw}`);
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error(`Unsupported protocol in URL: ${raw}`);
  }
  return cleaned;
}

function bumpPatch(versionStr) {
  const parts = String(versionStr || "1.0.0").trim().split(".");
  if (parts.length !== 3 || parts.some((p) => !/^\d+$/.test(p))) {
    return versionStr;
  }
  return `${parts[0]}.${parts[1]}.${Number(parts[2]) + 1}`;
}

function syntaxCheck(filePath) {
  execFileSync(process.execPath, ["--check", filePath], { stdio: "pipe" });
}

function main() {
  const args = process.argv.slice(2);
  const urlsMap = JSON.parse(fs.readFileSync(URLS_PATH, "utf8"));

  // Optional 1-line CLI shortcut: node scripts/sync-domains.js --set moviesdrive https://new7.moviesdrive.cyou
  const setIdx = args.indexOf("--set");
  if (setIdx !== -1) {
    const id = args[setIdx + 1];
    const newUrl = args[setIdx + 2];
    if (!id || !newUrl) {
      console.error("Usage: node scripts/sync-domains.js --set <providerId> <newUrl>");
      process.exit(1);
    }
    if (!urlsMap[id]) {
      console.error(`Unknown provider id in urls.json: ${id}`);
      process.exit(1);
    }
    const normalized = normalizeBaseUrl(newUrl);
    const oldUrl = urlsMap[id].url;
    urlsMap[id].url = normalized;
    fs.writeFileSync(URLS_PATH, JSON.stringify(urlsMap, null, 2) + "\n", "utf8");
    console.log(`Updated urls.json [${id}]: ${oldUrl} -> ${normalized}`);
  }

  const changed = [];

  for (const [id, cfg] of Object.entries(urlsMap)) {
    const relFile = cfg.file || `providers/${id}.js`;
    const filePath = path.join(ROOT, relFile);
    if (!fs.existsSync(filePath)) {
      console.warn(`SKIP [${id}]: file not found (${relFile})`);
      continue;
    }

    const targetUrl = normalizeBaseUrl(cfg.url);
    const original = fs.readFileSync(filePath, "utf8");
    const baseRe = /(const\s+DEFAULT_BASE_URL\s*=\s*")([^"]+)(")/;
    const match = original.match(baseRe);

    if (!match) {
      console.warn(`SKIP [${id}]: DEFAULT_BASE_URL not found in ${relFile}`);
      continue;
    }

    const currentUrl = match[2].replace(/\/+$/, "");
    if (currentUrl === targetUrl) {
      continue;
    }

    let updated = original.replace(baseRe, `$1${targetUrl}$3`);

    // Bump provider meta.version patch number so GalxPlay auto-sync picks up the change cleanly
    const verRe = /(version:\s*")(\d+\.\d+\.\d+)("[\s\S]{0,140}?baseUrl:\s*DEFAULT_BASE_URL)/;
    let newVer = "";
    const verMatch = updated.match(verRe);
    if (verMatch) {
      newVer = bumpPatch(verMatch[2]);
      updated = updated.replace(verRe, `$1${newVer}$3`);
    }

    fs.writeFileSync(filePath, updated, "utf8");
    try {
      syntaxCheck(filePath);
    } catch (err) {
      fs.writeFileSync(filePath, original, "utf8");
      throw new Error(`Syntax check failed for ${relFile} — rolled back!\n${err.stderr || err.message}`);
    }

    changed.push({ id, file: relFile, from: currentUrl, to: targetUrl, version: newVer || "unchanged" });
    console.log(`SYNCED [${id}]: ${currentUrl} -> ${targetUrl} (v${newVer || "same"})`);
  }

  if (changed.length > 0 && fs.existsSync(REPO_PATH)) {
    const repo = JSON.parse(fs.readFileSync(REPO_PATH, "utf8"));
    const oldRepoVer = repo.version || "1.7.2";
    repo.version = bumpPatch(oldRepoVer);
    fs.writeFileSync(REPO_PATH, JSON.stringify(repo, null, 2) + "\n", "utf8");
    console.log(`Bumped repo.json version: ${oldRepoVer} -> ${repo.version}`);
  } else {
    console.log("All 14 providers are already in sync with urls.json.");
  }
}

main();
