const DEFAULT_BASE_URL = "https://4khdhub.lol";
const DEFAULT_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

function stripTrailingSlash(url) {
  return String(url || "").trim().replace(/\/+$/, "");
}

function getBaseUrl() {
  try {
    if (typeof BASE_URL_OVERRIDE === "string" && BASE_URL_OVERRIDE.trim()) {
      return stripTrailingSlash(BASE_URL_OVERRIDE);
    }
  } catch (e) {}
  try {
    if (provider && provider.meta && provider.meta.baseUrl) {
      return stripTrailingSlash(provider.meta.baseUrl);
    }
  } catch (e) {}
  return DEFAULT_BASE_URL;
}

function getOrigin(url) {
  const m = String(url || "").match(/^(https?:\/\/[^\/?#]+)/i);
  return m ? m[1] : "";
}

function buildQuery(params) {
  const parts = [];
  for (const k in params) {
    if (!Object.prototype.hasOwnProperty.call(params, k)) continue;
    const v = params[k];
    if (v === undefined || v === null || v === "") continue;
    parts.push(encodeURIComponent(k) + "=" + encodeURIComponent(String(v)));
  }
  return parts.join("&");
}

function getQueryParam(url, key) {
  const str = String(url || "");
  const qIdx = str.indexOf("?");
  if (qIdx === -1) return "";
  const hashIdx = str.indexOf("#", qIdx);
  const query = hashIdx === -1 ? str.slice(qIdx + 1) : str.slice(qIdx + 1, hashIdx);
  const parts = query.split("&");
  for (let i = 0; i < parts.length; i++) {
    const eq = parts[i].indexOf("=");
    const k = eq === -1 ? parts[i] : parts[i].slice(0, eq);
    if (decodeURIComponent(k || "") === key) {
      const rawVal = eq === -1 ? "" : parts[i].slice(eq + 1);
      try {
        return decodeURIComponent(rawVal.replace(/\+/g, " "));
      } catch (e) {
        return rawVal;
      }
    }
  }
  return "";
}

function decodeHtml(str) {
  return String(str || "")
    .replace(/&#(\d+);/g, function (_, n) {
      try { return String.fromCodePoint(parseInt(n, 10)); } catch (e) { return ""; }
    })
    .replace(/&#x([0-9a-fA-F]+);/g, function (_, h) {
      try { return String.fromCodePoint(parseInt(h, 16)); } catch (e) { return ""; }
    })
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&ndash;/g, "-")
    .replace(/&mdash;/g, "-")
    .replace(/&nbsp;/g, " ");
}

function stripTags(html) {
  return decodeHtml(String(html || "").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function b64Decode(input) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let clean = String(input || "")
    .replace(/[\r\n\s]/g, "")
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  while (clean.length % 4 !== 0) clean += "=";

  const bytes = [];
  for (let i = 0; i < clean.length; i += 4) {
    const c1 = alphabet.indexOf(clean.charAt(i));
    const c2 = alphabet.indexOf(clean.charAt(i + 1));
    const ch3 = clean.charAt(i + 2);
    const ch4 = clean.charAt(i + 3);
    const c3 = ch3 === "=" ? -1 : alphabet.indexOf(ch3);
    const c4 = ch4 === "=" ? -1 : alphabet.indexOf(ch4);
    if (c1 < 0 || c2 < 0) continue;

    bytes.push((c1 << 2) | (c2 >> 4));
    if (c3 >= 0) {
      bytes.push(((c2 & 15) << 4) | (c3 >> 2));
      if (c4 >= 0) {
        bytes.push(((c3 & 3) << 6) | c4);
      }
    }
  }

  let out = "";
  let i = 0;
  while (i < bytes.length) {
    const b1 = bytes[i++];
    if (b1 < 0x80) {
      out += String.fromCharCode(b1);
    } else if ((b1 & 0xe0) === 0xc0 && i < bytes.length) {
      const b2 = bytes[i++];
      out += String.fromCharCode(((b1 & 0x1f) << 6) | (b2 & 0x3f));
    } else if ((b1 & 0xf0) === 0xe0 && i + 1 < bytes.length) {
      const b2 = bytes[i++];
      const b3 = bytes[i++];
      out += String.fromCharCode(((b1 & 0x0f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f));
    } else if ((b1 & 0xf8) === 0xf0 && i + 2 < bytes.length) {
      const b2 = bytes[i++];
      const b3 = bytes[i++];
      const b4 = bytes[i++];
      const cp = ((b1 & 0x07) << 18) | ((b2 & 0x3f) << 12) | ((b3 & 0x3f) << 6) | (b4 & 0x3f);
      try { out += String.fromCodePoint(cp); } catch (e) {}
    }
  }
  return out;
}

function rot13(str) {
  return String(str || "").replace(/[a-zA-Z]/g, function (c) {
    const code = c.charCodeAt(0);
    const base = code >= 97 ? 97 : 65;
    return String.fromCharCode(((code - base + 13) % 26) + base);
  });
}

async function fetchHttp(url, referer, extraHeaders) {
  const headers = {
    "User-Agent": DEFAULT_UA,
    Accept: "text/html,application/json,*/*",
    "Accept-Language": "en-US,en;q=0.9"
  };
  if (referer) headers["Referer"] = referer;
  if (extraHeaders) {
    for (const k in extraHeaders) {
      if (Object.prototype.hasOwnProperty.call(extraHeaders, k)) {
        headers[k] = extraHeaders[k];
      }
    }
  }
  const raw = await host.httpGet(url, JSON.stringify(headers));
  try {
    return JSON.parse(raw);
  } catch (e) {
    return { status: 0, ok: false, url: url, body: "" };
  }
}

function extractYear(text) {
  const m = String(text || "").match(/\b((?:19|20)\d{2})\b/);
  return m ? m[1] : "";
}

function extractLanguages(text) {
  const s = String(text || "");
  const langs = [];
  const list = [
    ["Hindi", /\b(hindi|hin)\b/i],
    ["English", /\b(english|eng)\b/i],
    ["Tamil", /\b(tamil|tam)\b/i],
    ["Telugu", /\b(telugu|tel)\b/i],
    ["Bengali", /\b(bengali|bangla)\b/i],
    ["Malayalam", /\b(malayalam)\b/i],
    ["Kannada", /\b(kannada)\b/i],
    ["Korean", /\b(korean|kor)\b/i],
    ["Japanese", /\b(japanese|jap)\b/i],
    ["German", /\b(german)\b/i],
    ["Spanish", /\b(spanish)\b/i],
    ["Dual Audio", /\bdual[\s-]*(?:audio|language)\b/i]
  ];
  for (let i = 0; i < list.length; i++) {
    if (list[i][1].test(s) && langs.indexOf(list[i][0]) === -1) {
      langs.push(list[i][0]);
    }
  }
  return langs.slice(0, 6);
}

function extractQualityBadge(text, fallback) {
  const s = String(text || "").toLowerCase();
  if (s.indexOf("2160p") !== -1 || /\b4k\b/.test(s)) return "4K";
  if (s.indexOf("1080p") !== -1 || /\bfhd\b/.test(s)) return "1080p";
  if (s.indexOf("720p") !== -1) return "720p";
  if (s.indexOf("480p") !== -1) return "480p";
  return fallback || "HD";
}

function qualityScore(label) {
  const s = String(label || "").toLowerCase();
  let score = 150;
  if (s.indexOf("2160") !== -1 || /\b4k\b/.test(s)) score = 400;
  else if (s.indexOf("1080") !== -1) score = 300;
  else if (s.indexOf("720") !== -1) score = 200;
  else if (s.indexOf("480") !== -1) score = 100;

  if (/\bhdr\b|\bdv\b|dolby/.test(s)) score += 20;
  if (/h\.?264|x264/.test(s)) score += 10;
  return score;
}

function isArchiveText(text) {
  const s = String(text || "").toLowerCase();
  return /\.(zip|rar|7z|tar)(\b|$)/.test(s) || /\b(zip\s*pack|complete\s*pack|batch\s*zip)\b/.test(s);
}

function buildQualityLabel(headerText, fileTitle) {
  const combined = String(headerText || "") + " " + String(fileTitle || "");
  const q = extractQualityBadge(combined, "HD");
  const extras = [];
  if (/\bdv\b/i.test(combined)) extras.push("DV");
  if (/\bhdr10\+|\bhdr\b/i.test(combined)) extras.push("HDR");
  if (/h\.?265|x265|hevc/i.test(combined)) extras.push("HEVC");
  else if (/h\.?264|x264/i.test(combined)) extras.push("H264");
  else if (/\bav1\b/i.test(combined)) extras.push("AV1");

  const sizeMatch = combined.match(/\b(\d+(?:\.\d+)?\s*(?:GB|MB))\b/i);
  let out = q;
  if (extras.length) out += " " + extras.slice(0, 2).join(" ");
  if (sizeMatch) out += " (" + sizeMatch[1].replace(/\s+/g, " ") + ")";
  return out;
}

function parseMovieCards(html, baseUrl) {
  const items = [];
  const seen = {};
  const anchorRe = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let m;

  while ((m = anchorRe.exec(html || "")) !== null) {
    const attrs = m[1];
    if (attrs.indexOf("movie-card") === -1) continue;

    const hrefMatch = attrs.match(/\bhref=["']([^"']+)["']/i);
    if (!hrefMatch) continue;
    const rawHref = decodeHtml(hrefMatch[1]).trim();
    if (!rawHref || rawHref.indexOf("/watchlist") !== -1) continue;

    const fullUrl = host.resolveUrl(baseUrl + "/", rawHref);
    if (!fullUrl || seen[fullUrl]) continue;
    seen[fullUrl] = true;

    const inner = m[2];
    const titleMatch = inner.match(/class=["'][^"']*movie-card-title[^"']*["'][^>]*>([\s\S]*?)<\/[a-z0-9]+>/i);
    const altMatch = inner.match(/<img[^>]+alt=["']([^"']+)["']/i);
    const title = stripTags((titleMatch && titleMatch[1]) || (altMatch && altMatch[1]) || "");
    if (!title) continue;

    const imgMatch = inner.match(/<img[^>]+src=["']([^"']+)["']/i);
    const poster = imgMatch ? host.resolveUrl(baseUrl + "/", decodeHtml(imgMatch[1]).trim()) : "";

    const metaMatch = inner.match(/class=["'][^"']*movie-card-meta[^"']*["'][^>]*>([\s\S]*?)<\/[a-z0-9]+>/i);
    const metaText = stripTags(metaMatch ? metaMatch[1] : "");

    const badgeMatch = inner.match(/class=["'][^"']*quality-badge[^"']*["'][^>]*>([\s\S]*?)<\/[a-z0-9]+>/i);
    const badgeText = stripTags(badgeMatch ? badgeMatch[1] : "");

    const formatTexts = [];
    const fmtRe = /class=["'][^"']*movie-card-format[^"']*["'][^>]*>([\s\S]*?)<\/[a-z0-9]+>/gi;
    let fm;
    while ((fm = fmtRe.exec(inner)) !== null) {
      const ft = stripTags(fm[1]);
      if (ft) formatTexts.push(ft);
    }
    const fmtJoined = formatTexts.join(" ");

    const isSeries = /-series-\d+\/?$/i.test(fullUrl) || /\bseries\b/i.test(fmtJoined);

    items.push({
      id: fullUrl.replace(/^https?:\/\/[^\/]+/, "").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64),
      title: title,
      url: fullUrl,
      posterUrl: poster,
      backdropUrl: poster,
      type: isSeries ? "SERIES" : "MOVIE",
      year: extractYear(metaText) || extractYear(title),
      quality: extractQualityBadge(badgeText + " " + fmtJoined, badgeText || "HD"),
      languages: extractLanguages(fmtJoined + " " + metaText),
      genres: [],
      rating: "",
      synopsis: ""
    });
  }

  return items;
}

function splitByClassMarker(html, classToken) {
  const re = new RegExp('<div\\b[^>]*class=["\'][^"\']*\\b' + classToken + '\\b[^"\']*["\'][^>]*>', "gi");
  const indices = [];
  let m;
  while ((m = re.exec(html || "")) !== null) {
    indices.push(m.index);
  }
  const chunks = [];
  for (let i = 0; i < indices.length; i++) {
    const start = indices[i];
    const end = i + 1 < indices.length ? indices[i + 1] : Math.min(html.length, start + 12000);
    chunks.push(html.slice(start, end));
  }
  return chunks;
}

function extractHubCloudFromBlock(blockHtml) {
  const aRe = /<a\b[^>]*href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = aRe.exec(blockHtml || "")) !== null) {
    const href = decodeHtml(m[1]).trim();
    const txt = stripTags(m[2]).toLowerCase();
    if (txt.indexOf("hubcloud") !== -1 || href.toLowerCase().indexOf("hubcloud") !== -1) {
      return href;
    }
  }
  return "";
}

function parseSeriesEpisodeBlocks(html) {
  const chunks = splitByClassMarker(html, "episode-download-item");
  const entries = [];

  for (let i = 0; i < chunks.length; i++) {
    const blk = chunks[i];
    const ftMatch = blk.match(/class=["'][^"']*episode-file-title[^"']*["'][^>]*>([\s\S]*?)<\/[a-z0-9]+>/i);
    const fileTitle = stripTags(ftMatch ? ftMatch[1] : "");
    if (!fileTitle || isArchiveText(fileTitle)) continue;

    const seMatch = fileTitle.match(/\bS0*(\d+)\s*E0*(\d+)\b/i);
    if (!seMatch) continue;

    const season = parseInt(seMatch[1], 10);
    const epNum = parseInt(seMatch[2], 10);
    if (!season || !epNum) continue;

    const hcLink = extractHubCloudFromBlock(blk);
    if (!hcLink) continue;

    entries.push({
      season: season,
      number: epNum,
      fileTitle: fileTitle,
      qualityLabel: buildQualityLabel("", fileTitle),
      score: qualityScore(fileTitle),
      link: hcLink
    });
  }

  // Normalize absolute-numbered anime packs (e.g. S02E25..47 alongside S02E01..23, or S03E48..59 alongside S03E01..12)
  const bySeason = {};
  for (let i = 0; i < entries.length; i++) {
    const s = entries[i].season;
    if (!bySeason[s]) bySeason[s] = [];
    bySeason[s].push(entries[i]);
  }
  const seasons = Object.keys(bySeason).map(Number).sort(function (a, b) { return a - b; });
  let prevTotal = 0;
  for (let si = 0; si < seasons.length; si++) {
    const s = seasons[si];
    const list = bySeason[s];
    if (s > 1 && prevTotal >= 6) {
      // Partition into contiguous ascending runs (each release pack forms its own run)
      const runs = [];
      let curRun = [];
      for (let i = 0; i < list.length; i++) {
        const cur = list[i];
        if (curRun.length > 0) {
          const prev = curRun[curRun.length - 1];
          if (cur.number <= prev.number || cur.number > prev.number + 3) {
            runs.push(curRun);
            curRun = [];
          }
        }
        curRun.push(cur);
      }
      if (curRun.length) runs.push(curRun);

      for (let r = 0; r < runs.length; r++) {
        const run = runs[r];
        const runMin = run[0].number;
        if (runMin >= prevTotal + 1 && runMin <= prevTotal + 2) {
          for (let k = 0; k < run.length; k++) {
            const shifted = run[k].number - prevTotal;
            if (shifted >= 1) run[k].number = shifted;
          }
        }
      }
    }
    let maxEp = 0;
    for (let i = 0; i < list.length; i++) {
      if (list[i].number > maxEp) maxEp = list[i].number;
    }
    prevTotal += maxEp;
  }

  return entries;
}

function parseMovieDownloadBlocks(html) {
  const chunks = splitByClassMarker(html, "download-item");
  const entries = [];
  const seenLink = {};

  for (let i = 0; i < chunks.length; i++) {
    const blk = chunks[i];
    const hdrMatch = blk.match(/class=["'][^"']*download-header[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
    const ftMatch = blk.match(/class=["'][^"']*file-title[^"']*["'][^>]*>([\s\S]*?)<\/[a-z0-9]+>/i);
    const headerText = stripTags(hdrMatch ? hdrMatch[1] : "");
    const fileTitle = stripTags(ftMatch ? ftMatch[1] : "");

    if (isArchiveText(headerText) || isArchiveText(fileTitle)) continue;

    const hcLink = extractHubCloudFromBlock(blk);
    if (!hcLink || seenLink[hcLink]) continue;
    seenLink[hcLink] = true;

    const qLabel = buildQualityLabel(headerText, fileTitle);
    entries.push({
      headerText: headerText,
      fileTitle: fileTitle,
      qualityLabel: qLabel,
      score: qualityScore(headerText + " " + fileTitle),
      link: hcLink
    });
  }

  return entries;
}

function isPlayableDirectCandidate(url, label) {
  const rawUrl = String(url || "").trim();
  const lowUrl = rawUrl.toLowerCase();
  const lowLbl = String(label || "").toLowerCase();
  if (!lowUrl || lowUrl.indexOf("http") !== 0) return false;

  let decodedUrl = lowUrl;
  try {
    decodedUrl = decodeURIComponent(rawUrl).toLowerCase();
  } catch (e) {}

  const hostOnly = getOrigin(rawUrl).toLowerCase();
  const pathOnly = lowUrl.split("?")[0];

  if (/\.(png|jpg|jpeg|webp|gif|css|js|ico|zip|rar|7z|tar|gz|apk|exe|html?|php)$/.test(pathOnly)) {
    return false;
  }
  if (/\.(zip|rar|7z|tar|apk)(?:["'&\s?#;]|$)/.test(decodedUrl)) {
    return false;
  }

  const blockedLabels = [
    "tbox",
    "buzz",
    "pixel",
    "zip",
    "rar",
    "batch",
    "torrent",
    "magnet",
    "watch online",
    "tutorial",
    "telegram",
    "login",
    "vpn",
    "idm",
    "ida"
  ];
  for (let i = 0; i < blockedLabels.length; i++) {
    if (lowLbl.indexOf(blockedLabels[i]) !== -1) return false;
  }

  const blockedHosts = [
    "cloudserver-",
    "fuckingfast.",
    "pixeldrain.",
    "t.me",
    "telegram.",
    "maintenance-now.",
    "4khdhub",
    "hdhub4u",
    "greenmotors",
    "wordpress.org",
    "hubcloud.",
    "play4u.pages.dev",
    "one.one.one.one",
    "tinyurl.com",
    "snvhost.com",
    "google.com",
    "facebook.",
    "twitter."
  ];
  for (let i = 0; i < blockedHosts.length; i++) {
    if (hostOnly.indexOf(blockedHosts[i]) !== -1) return false;
  }

  if (hostOnly.indexOf("r2.cloudflarestorage.com") !== -1 || hostOnly.indexOf(".r2.dev") !== -1) {
    return true;
  }
  if (/\bfsl/i.test(lowLbl)) {
    return true;
  }
  if (/\.(mkv|mp4|m3u8|webm)(\?|$)/.test(lowUrl)) {
    return true;
  }
  return false;
}

async function resolveRedirectorToHubCloud(linkUrl, referer) {
  if (/hubcloud/i.test(linkUrl)) {
    return { url: linkUrl, referer: referer };
  }

  const res = await fetchHttp(linkUrl, referer);
  if (!res || !res.ok || !res.body) return null;

  const finalUrl = res.url || linkUrl;
  const html = res.body;

  if (/hubcloud/i.test(finalUrl)) {
    return { url: finalUrl, referer: referer };
  }

  const chunks = [];
  const re = /s\(\s*['"]o['"]\s*,\s*['"]([^'"]+)['"]/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    chunks.push(m[1]);
  }

  if (chunks.length) {
    try {
      const joined = chunks.join("");
      const d1 = b64Decode(joined);
      const d2 = b64Decode(d1);
      const d3 = rot13(d2);
      const d4 = b64Decode(d3);
      const payload = JSON.parse(d4);
      if (payload && payload.o) {
        const rawTarget = String(payload.o).trim();
        const realUrl = /^https?:\/\//i.test(rawTarget) ? rawTarget : b64Decode(rawTarget).trim();
        if (/^https?:\/\//i.test(realUrl)) {
          return { url: realUrl, referer: finalUrl };
        }
      }
    } catch (e) {}
  }

  const directHc = html.match(/https?:\/\/[^\s"'<>\\]*hubcloud\.[^\s"'<>\\]+/i);
  if (directHc) {
    return { url: decodeHtml(directHc[0]), referer: finalUrl };
  }

  return null;
}

async function resolveHubCloud(hcUrl, referer, qualityLabel, baseRank) {
  const step1 = await fetchHttp(hcUrl, referer);
  if (!step1 || !step1.ok || !step1.body) return [];

  const html1 = step1.body;
  const final1 = step1.url || hcUrl;

  const hcHeaders = html1.match(/<(?:title|h[1-5])[^>]*>[\s\S]*?<\/(?:title|h[1-5])>/gi);
  if (hcHeaders && /\.(zip|rar|7z)(\b|$)/i.test(stripTags(hcHeaders.slice(0, 4).join(" ")))) {
    return [];
  }

  let finalQualityLabel = qualityLabel;
  if (!/\b\d+(?:\.\d+)?\s*(?:GB|MB)\b/i.test(finalQualityLabel)) {
    const cleanHc = stripTags(html1);
    const sizeMatch = cleanHc.match(/(?:File\s*Size|Size)\s*[:\-]?\s*(\d+(?:\.\d+)?\s*(?:GB|MB))/i)
      || cleanHc.match(/\b(\d+(?:\.\d+)?\s*(?:GB|MB))\b/i);
    if (sizeMatch && sizeMatch[1]) {
      finalQualityLabel = finalQualityLabel + " (" + sizeMatch[1].replace(/\s+/g, " ") + ")";
    }
  }

  let step2Url = "";
  const directPhp = html1.match(/https?:\/\/[^\s"'<>\\]+(?:hubcloud\.php|gamerxyt\.com|carnewz\.site|cryptoinsights\.site)[^\s"'<>\\]*/i);
  if (directPhp) {
    step2Url = decodeHtml(directPhp[0]);
  } else {
    const dlAnchor = html1.match(/<a\b[^>]*id=["']download["'][^>]*href=["']([^"']+)["']/i)
      || html1.match(/<a\b[^>]*href=["']([^"']+)["'][^>]*id=["']download["']/i);
    if (dlAnchor) {
      step2Url = host.resolveUrl(final1, decodeHtml(dlAnchor[1]).trim());
    }
  }
  if (!step2Url) return [];

  const step2 = await fetchHttp(step2Url, final1);
  if (!step2 || !step2.ok || !step2.body) return [];

  const html2 = step2.body;
  const final2 = step2.url || step2Url;
  const results = [];
  const seen = {};

  const aRe = /<a\b[^>]*href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = aRe.exec(html2)) !== null) {
    const candUrl = decodeHtml(m[1]).trim();
    const candLabel = stripTags(m[2]);
    if (seen[candUrl] || !isPlayableDirectCandidate(candUrl, candLabel)) continue;
    seen[candUrl] = true;

    const isHls = /\.m3u8(\?|$)/i.test(candUrl);
    const serverTag = /fsl/i.test(candLabel) || candUrl.indexOf("r2.cloudflarestorage.com") !== -1
      ? (candLabel.replace(/^Download\s*/i, "").replace(/[\[\]]/g, "").trim() || "HubCloud FSL")
      : (candLabel.replace(/^Download\s*/i, "").replace(/[\[\]]/g, "").trim() || "HubCloud Direct");

    const lowCandUrl = candUrl.toLowerCase();
    const isWorkersHost = lowCandUrl.indexOf(".workers.dev") !== -1;
    const isQuotaFreeCdn =
      lowCandUrl.indexOf("r2.cloudflarestorage.com") !== -1 ||
      lowCandUrl.indexOf(".r2.dev") !== -1 ||
      (/\bfsl/i.test(candLabel) && !isWorkersHost);
    const serverBoost = isQuotaFreeCdn ? 300 : (isWorkersHost ? 0 : 120);

    results.push({
      _rank: baseRank + serverBoost,
      url: candUrl,
      quality: finalQualityLabel + " · " + serverTag,
      isHls: isHls,
      headers: {
        "User-Agent": DEFAULT_UA,
        Referer: final2
      },
      audioLanguages: [],
      subtitles: []
    });

    // Keep top 1 verified FSL/R2 server per quality block to avoid redundant duplicates
    if (results.length >= 3) break;
  }

  return results;
}

const CATEGORY_SLUGS = {
  latest: "",
  movies: "/category/movies/",
  "hindi-movies": "/category/hindi-movies/",
  hindi: "/category/hindi-movies/",
  "english-movies": "/category/english-movies/",
  english: "/category/english-movies/",
  series: "/category/series/",
  "korean-series": "/category/korean-series/",
  korean: "/category/korean-series/",
  "drama-series": "/category/drama-series/",
  "hindi-series": "/category/hindi-series/",
  "english-series": "/category/english-series/",
  netflix: "/category/netflix/",
  prime: "/category/amazon_prime_video/",
  "amazon_prime_video": "/category/amazon_prime_video/",
  jiohotstar: "/category/jiohotstar/",
  disney: "/category/disney/",
  apple_tv: "/category/apple_tv/",
  hbo_max: "/category/hbo_max/",
  hulu: "/category/hulu/",
  "4k-hdr": "/category/2160p-HDR/",
  "2160p-hdr": "/category/2160p-HDR/",
  imdb: "/category/imdb/"
};

const provider = {
  meta: {
    id: "4khdhub",
    name: "4KHDHub",
    version: "1.0.3",
    baseUrl: DEFAULT_BASE_URL
  },

  async getHome(page) {
    const baseUrl = getBaseUrl();
    const p = Math.max(1, Number(page) || 1);

    if (p > 1) {
      const res = await fetchHttp(baseUrl + "/page/" + p + "/", baseUrl + "/");
      const items = res && res.ok ? parseMovieCards(res.body, baseUrl) : [];
      return {
        sections: items.length
          ? [{ title: "Latest Releases — Page " + p, categoryId: "latest", items: items }]
          : []
      };
    }

    const targets = [
      { title: "Latest Releases", categoryId: "latest", path: "/" },
      { title: "Latest Movies", categoryId: "movies", path: "/category/movies/" },
      { title: "Latest Series", categoryId: "series", path: "/category/series/" },
      { title: "Hindi Movies", categoryId: "hindi-movies", path: "/category/hindi-movies/" },
      { title: "4K HDR", categoryId: "2160p-hdr", path: "/category/2160p-HDR/" },
      { title: "Top IMDb", categoryId: "imdb", path: "/category/imdb/" }
    ];

    const responses = await Promise.all(
      targets.map(function (t) {
        return fetchHttp(baseUrl + t.path, baseUrl + "/");
      })
    );

    const sections = [];
    for (let i = 0; i < targets.length; i++) {
      const res = responses[i];
      if (!res || !res.ok || !res.body) continue;
      const items = parseMovieCards(res.body, baseUrl);
      if (items.length) {
        sections.push({
          title: targets[i].title,
          categoryId: targets[i].categoryId,
          items: items.slice(0, 20)
        });
      }
    }

    if (!sections.length) {
      throw new Error("Failed to load 4KHDHub home sections");
    }

    return { sections: sections };
  },

  async getCategory(categoryId, page) {
    const baseUrl = getBaseUrl();
    const key = String(categoryId || "").trim().toLowerCase();
    const p = Math.max(1, Number(page) || 1);

    if (Object.prototype.hasOwnProperty.call(CATEGORY_SLUGS, key)) {
      const slug = CATEGORY_SLUGS[key];
      const url = slug
        ? (baseUrl + slug + (p > 1 ? "page/" + p + "/" : ""))
        : (baseUrl + (p > 1 ? "/page/" + p + "/" : "/"));
      const res = await fetchHttp(url, baseUrl + "/");
      const items = res && res.ok ? parseMovieCards(res.body, baseUrl) : [];
      return { items: items };
    }

    return await provider.search(categoryId, p);
  },

  async search(query, page) {
    const baseUrl = getBaseUrl();
    const q = String(query || "").trim();
    if (!q) return { items: [] };
    const p = Math.max(1, Number(page) || 1);

    const searchUrl = p > 1
      ? (baseUrl + "/page/" + p + "/?" + buildQuery({ s: q }))
      : (baseUrl + "/?" + buildQuery({ s: q }));

    const res = await fetchHttp(searchUrl, baseUrl + "/");
    if (!res || !res.ok || !res.body) return { items: [] };

    return { items: parseMovieCards(res.body, baseUrl) };
  },

  async getDetails(url) {
    const baseUrl = getBaseUrl();
    const targetUrl = host.resolveUrl(baseUrl + "/", url).split("?")[0];

    const res = await fetchHttp(targetUrl, baseUrl + "/");
    if (!res || !res.ok || !res.body) {
      throw new Error("Failed to load 4KHDHub page (HTTP " + (res ? res.status : 0) + ")");
    }

    const html = res.body;
    const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const titleTag = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const rawTitle = stripTags((h1Match && h1Match[1]) || (titleTag && titleTag[1]) || "Untitled")
      .replace(/\s*[-|–]\s*4KHDHub.*$/i, "")
      .trim();

    const ogImg = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)
      || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
    const firstImg = html.match(/<img[^>]+src=["'](https?:\/\/(?:image\.tmdb\.org|catimages\.org)[^"']+)["']/i);
    const poster = decodeHtml((ogImg && ogImg[1]) || (firstImg && firstImg[1]) || "").trim();

    const descMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);
    const synopsis = decodeHtml(descMatch ? descMatch[1] : "").trim();

    const cleanText = stripTags(html);
    const ratingMatch = cleanText.match(/\bIMDb\s*[:\-–]?\s*([0-9]+(?:\.[0-9]+)?)/i);
    const rating = ratingMatch ? ratingMatch[1] : "";

    const epBlocks = parseSeriesEpisodeBlocks(html);
    const epMap = {};
    const episodes = [];

    for (let i = 0; i < epBlocks.length; i++) {
      const e = epBlocks[i];
      const key = "s" + e.season + "e" + e.number;
      if (epMap[key]) continue;
      epMap[key] = true;
      episodes.push({
        id: key,
        season: e.season,
        number: e.number,
        title: "Season " + e.season + " Episode " + e.number,
        url: targetUrl + "?" + buildQuery({ hd_s: e.season, hd_e: e.number }),
        thumbnailUrl: poster
      });
    }

    episodes.sort(function (a, b) {
      if (a.season !== b.season) return a.season - b.season;
      return a.number - b.number;
    });

    const isSeries = episodes.length > 0 || /-series-\d+\/?$/i.test(targetUrl);

    return {
      item: {
        id: targetUrl.replace(/^https?:\/\/[^\/]+/, "").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64),
        title: rawTitle,
        url: targetUrl,
        posterUrl: poster,
        backdropUrl: poster,
        type: isSeries ? "SERIES" : "MOVIE",
        year: extractYear(rawTitle) || extractYear(synopsis),
        quality: extractQualityBadge(html.slice(0, 12000), "4K"),
        languages: extractLanguages(cleanText.slice(0, 6000)),
        genres: [],
        rating: rating,
        synopsis: synopsis
      },
      episodes: episodes
    };
  },

  async getStreams(url) {
    const baseUrl = getBaseUrl();
    const fullTarget = host.resolveUrl(baseUrl + "/", url);
    const detailUrl = fullTarget.split("?")[0];
    const targetSeason = parseInt(getQueryParam(fullTarget, "hd_s"), 10) || 0;
    const targetEp = parseInt(getQueryParam(fullTarget, "hd_e"), 10) || 0;

    const detailRes = await fetchHttp(detailUrl, baseUrl + "/");
    if (!detailRes || !detailRes.ok || !detailRes.body) {
      throw new Error("Failed to load 4KHDHub page for streams");
    }

    const html = detailRes.body;
    let candidates = [];

    if (targetSeason > 0 && targetEp > 0) {
      const epBlocks = parseSeriesEpisodeBlocks(html);
      for (let i = 0; i < epBlocks.length; i++) {
        if (epBlocks[i].season === targetSeason && epBlocks[i].number === targetEp) {
          candidates.push(epBlocks[i]);
        }
      }
    } else {
      candidates = parseMovieDownloadBlocks(html);
    }

    if (!candidates.length) {
      throw new Error("No HubCloud stream links found on this 4KHDHub page");
    }

    function langBoost(c) {
      const t = String((c && (c.fileTitle || c.qualityLabel)) || "");
      return /\b(?:hindi|multi|dual)\b/i.test(t) ? 1 : 0;
    }
    function isRemuxCand(c) {
      const t = String((c && (c.fileTitle || c.qualityLabel)) || "");
      return /\bremux\b/i.test(t);
    }
    function codecBucket(c) {
      const t = String((c && (c.fileTitle || c.qualityLabel)) || "");
      const res = extractQualityBadge(c.qualityLabel, "HD");
      let codec = "STD";
      if (/\b(?:hevc|x265|h\.?265|10bit)\b/i.test(t)) codec = "HEVC";
      else if (/\bav1\b/i.test(t)) codec = "AV1";
      else if (/\b(?:x264|h\.?264|avc)\b/i.test(t)) codec = "H264";
      return res + "-" + codec;
    }

    candidates.sort(function (a, b) {
      const lb = langBoost(b) - langBoost(a);
      if (lb !== 0) return lb;
      const rb = (isRemuxCand(a) ? 1 : 0) - (isRemuxCand(b) ? 1 : 0);
      if (rb !== 0) return rb;
      return b.score - a.score;
    });

    // Pick up to 9 diverse quality+codec candidates so quota-hit H264/REMUX files do not hide working HEVC/AV1/720p files
    const selected = [];
    const skipped = [];
    const bucketCount = {};
    for (let i = 0; i < candidates.length && selected.length < 9; i++) {
      const c = candidates[i];
      const bk = codecBucket(c);
      if ((bucketCount[bk] || 0) >= 2 && candidates.length > 9) {
        skipped.push(c);
        continue;
      }
      bucketCount[bk] = (bucketCount[bk] || 0) + 1;
      selected.push(c);
    }
    for (let i = 0; i < skipped.length && selected.length < 9; i++) {
      selected.push(skipped[i]);
    }

    // Resolve in rate-limit-safe batches of 3 to avoid HubCloud/redirector throttling
    const collected = [];
    const seen = {};
    let quotaFreeFound = 0;
    const batchSize = 3;

    for (let start = 0; start < selected.length; start += batchSize) {
      const batch = selected.slice(start, start + batchSize);
      const batchRes = await Promise.all(
        batch.map(async function (cand) {
          try {
            const resolved = await resolveRedirectorToHubCloud(cand.link, detailUrl);
            if (!resolved || !resolved.url) return [];
            const effectiveBase = cand.score - (isRemuxCand(cand) ? 80 : 0);
            return await resolveHubCloud(resolved.url, resolved.referer, cand.qualityLabel, effectiveBase);
          } catch (e) {
            return [];
          }
        })
      );

      for (let i = 0; i < batchRes.length; i++) {
        const list = batchRes[i];
        for (let j = 0; j < list.length; j++) {
          const s = list[j];
          if (!s || !s.url || seen[s.url]) continue;
          seen[s.url] = true;
          collected.push(s);
          if (s.url.toLowerCase().indexOf(".workers.dev") === -1) {
            quotaFreeFound++;
          }
        }
      }

      if (quotaFreeFound >= 2 || collected.length >= 6) break;
    }

    collected.sort(function (a, b) {
      return b._rank - a._rank;
    });

    const streams = [];
    for (let i = 0; i < collected.length; i++) {
      const c = collected[i];
      streams.push({
        url: c.url,
        quality: c.quality,
        isHls: c.isHls,
        headers: c.headers,
        audioLanguages: c.audioLanguages,
        subtitles: c.subtitles
      });
    }

    return { streams: streams };
  }
};
