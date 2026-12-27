const DEFAULT_BASE_URL = "https://www.rareanimes.click";
const DEFAULT_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.0.0";

const PREFERRED_LANG_ORDER = [
  "Hindi", "Hindi DUB", "Bengali", "Multi-Audio", "Dual Audio",
  "English", "Tamil", "Telugu", "Japanese", "Malayalam", "Kannada", "Korean"
];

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
    if (typeof provider !== "undefined" && provider && provider.meta && provider.meta.baseUrl) {
      return stripTrailingSlash(provider.meta.baseUrl);
    }
  } catch (e) {}
  return DEFAULT_BASE_URL;
}

function getOrigin(url) {
  const m = String(url || "").match(/^(https?:\/\/[^\/?#]+)/i);
  return m ? m[1] : "";
}

function resolveAbsUrl(baseUrl, href) {
  const raw = String(href || "").trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.indexOf("//") === 0) return "https:" + raw;
  try {
    if (typeof host !== "undefined" && host && typeof host.resolveUrl === "function") {
      return host.resolveUrl(stripTrailingSlash(baseUrl) + "/", raw);
    }
  } catch (e) {}
  const origin = getOrigin(baseUrl) || stripTrailingSlash(baseUrl);
  return raw.charAt(0) === "/" ? origin + raw : origin + "/" + raw;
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
    if (k === key) {
      const val = eq === -1 ? "" : parts[i].slice(eq + 1);
      try { return decodeURIComponent(val.replace(/\+/g, " ")); } catch (e) { return val; }
    }
  }
  return "";
}

function toInt(val, fallback) {
  const n = parseInt(String(val == null ? "" : val), 10);
  return isNaN(n) ? fallback : n;
}

function parseJsonSafe(raw) {
  if (raw && typeof raw === "object") return raw;
  if (typeof raw !== "string") return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

function decodeHtml(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&#8217;/g, "'")
    .replace(/&#8216;/g, "'")
    .replace(/&#8211;/g, "-")
    .replace(/&#8212;/g, "-")
    .replace(/&#038;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");
}

function stripTags(html) {
  return decodeHtml(
    String(html || "")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
  ).replace(/\s+/g, " ").trim();
}

function extractAttr(tag, attrName) {
  const re = new RegExp("\\b" + attrName + "\\s*=\\s*([\"'])([\\s\\S]*?)\\1", "i");
  const m = String(tag || "").match(re);
  return m ? decodeHtml(m[2]).trim() : "";
}

function makeItemId(url) {
  return String(url || "").replace(/^https?:\/\/[^\/]+/, "").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64) || "item";
}

function extractYear(text) {
  const m = String(text || "").match(/\b((?:19|20)\d{2})\b/);
  return m ? m[1] : "";
}

function extractLanguages(text) {
  const s = String(text || "");
  const out = [];
  const defs = [
    ["Hindi", /\bhindi\b/i],
    ["Bengali", /\b(?:bengali|bangla)\b/i],
    ["Tamil", /\btamil\b/i],
    ["Telugu", /\btelugu\b/i],
    ["English", /\benglish\b/i],
    ["Japanese", /\bjapanese\b/i],
    ["Malayalam", /\bmalayalam\b/i],
    ["Kannada", /\bkannada\b/i],
    ["Multi-Audio", /\bmulti[\s-]?audio\b/i],
    ["Dual Audio", /\bdual[\s-]?audio\b/i]
  ];
  for (let i = 0; i < defs.length; i++) {
    if (defs[i][1].test(s)) out.push(defs[i][0]);
  }
  return out.length ? out : ["Hindi"];
}

function normalizeLang(raw) {
  const c = String(raw || "").replace(/\s+/g, " ").trim();
  if (/^hindi(\s*dub)?$/i.test(c)) return "Hindi";
  if (/^(bengali|bangla)$/i.test(c)) return "Bengali";
  if (/^tamil$/i.test(c)) return "Tamil";
  if (/^telugu$/i.test(c)) return "Telugu";
  if (/^english(\s*(dub|sub))?$/i.test(c)) return "English";
  if (/^japanese$/i.test(c)) return "Japanese";
  if (/^malayalam$/i.test(c)) return "Malayalam";
  if (/^kannada$/i.test(c)) return "Kannada";
  if (/^korean$/i.test(c)) return "Korean";
  if (/^multi[\s-]?audio$/i.test(c)) return "Multi-Audio";
  if (/^dual[\s-]?audio$/i.test(c)) return "Dual Audio";
  return c || "Hindi";
}

function langOrderIndex(lang) {
  const low = String(lang || "").toLowerCase();
  for (let i = 0; i < PREFERRED_LANG_ORDER.length; i++) {
    if (PREFERRED_LANG_ORDER[i].toLowerCase() === low) return i;
  }
  return 999;
}

function normalizeBaseKey(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[\(\[][^\)\]]*[\)\]]/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function cleanRareTitle(rawTitle) {
  let s = decodeHtml(String(rawTitle || "")).replace(/^Image\s+/i, "").replace(/\s+/g, " ").trim();
  // Cut SEO tail starting from audio/release/download noise while keeping Season N before it
  s = s.replace(/\s*(?:\[|\{|\()?\s*(?:hindi|english|tamil|telugu|bengali|multi[\s-]?audio|dual[\s-]?audio|crunchyroll|netflix|amazon|disney|sonyyay|cartoon\s*network|hungama|episodes?\s*download|full\s*movie|complete\s*all|all\s*episodes|480p|720p|1080p|bluray|web-?dl|hdrip|esub|subbed|dubbed)\b[\s\S]*$/i, "");
  s = s.replace(/\s*\((?:movie\s*[-–]?\s*)?(?:19|20)\d{2}\)\s*/gi, " ");
  s = s.replace(/\s*\(\s*movie\s*\)\s*/gi, " ");
  s = s.replace(/\s+\bmovie\b\s*$/i, "");
  s = s.replace(/\s*[-–:|\/]+\s*$/, "").replace(/\s+/g, " ").trim();
  return s || decodeHtml(String(rawTitle || "")).trim();
}

function parseAnimeSeasonInfo(rawTitle) {
  const clean = cleanRareTitle(rawTitle);
  const isExtra = /\b(?:specials?|ova|ona|recap|pv|teaser|trailer)\b/i.test(clean);
  const partM = clean.match(/\b(?:part|cour)\s*(\d{1,2})\b/i);
  const part = partM ? toInt(partM[1], 1) : 1;

  let season = 1;
  let explicit = false;
  let baseTitle = clean;

  const patterns = [
    /^(.+?)\s*[:\-–]?\s*\bseason\s*0*(\d{1,2})\b(?:[\s:\-–].*)?$/i,
    /^(.+?)\s*[:\-–]?\s*\b0*(\d{1,2})(?:st|nd|rd|th)\s+season\b(?:[\s:\-–].*)?$/i,
    /^(.+?)\s*[:\-–]?\s*\bS0*(\d{1,2})\b(?:[\s:\-–].*)?$/i
  ];
  for (let i = 0; i < patterns.length; i++) {
    const m = clean.match(patterns[i]);
    if (m && m[1] && m[2]) {
      const candidateBase = m[1].replace(/[\s:\-–]+$/, "").trim();
      const sNum = toInt(m[2], 1);
      if (candidateBase.length >= 2 && sNum >= 1 && sNum <= 30) {
        baseTitle = candidateBase;
        season = sNum;
        explicit = true;
        break;
      }
    }
  }

  return {
    cleanedTitle: clean,
    cleanBaseTitle: baseTitle || clean,
    baseKey: normalizeBaseKey(baseTitle || clean),
    season: season,
    part: part,
    explicit: explicit,
    isExtra: isExtra
  };
}

function dedupeAnimeSeriesCards(items) {
  const out = [];
  const groups = {};

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (!it || !it.title) continue;
    const info = parseAnimeSeasonInfo(it._rawTitle || it.title);

    if (it.type !== "SERIES" || info.isExtra || !info.baseKey) {
      const copy = Object.assign({}, it);
      delete copy._rawTitle;
      out.push(copy);
      continue;
    }

    const existing = groups[info.baseKey];
    if (!existing) {
      const card = Object.assign({}, it, { title: info.cleanBaseTitle });
      delete card._rawTitle;
      groups[info.baseKey] = {
        index: out.length,
        season: info.season,
        part: info.part,
        explicit: info.explicit
      };
      out.push(card);
    } else {
      const isBetter =
        info.season < existing.season ||
        (info.season === existing.season && info.part < existing.part) ||
        (info.season === existing.season && info.part === existing.part && !info.explicit && existing.explicit);
      if (isBetter) {
        const card = Object.assign({}, it, { title: info.cleanBaseTitle });
        delete card._rawTitle;
        out[existing.index] = card;
        existing.season = info.season;
        existing.part = info.part;
        existing.explicit = info.explicit;
      }
    }
  }
  return out;
}

async function fetchHttp(url, referer, extraHeaders) {
  const headers = {
    "User-Agent": DEFAULT_UA,
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    "Cache-Control": "no-cache"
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
  return parseJsonSafe(raw) || { status: 0, ok: false, url: url, body: "", headers: {} };
}

function parseRareCards(html, baseUrl) {
  const out = [];
  const seen = {};
  const blocks = String(html || "").match(/<article\b[^>]*>[\s\S]*?<\/article>/gi) || [];

  for (let i = 0; i < blocks.length; i++) {
    const blk = blocks[i];
    const openTagM = blk.match(/^<article\b[^>]*>/i);
    const classes = openTagM ? extractAttr(openTagM[0], "class") : "";

    const h2LinkM = blk.match(/<h2[^>]*entry-title[^>]*>[\s\S]*?<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
    const readMoreM = blk.match(/<a\b[^>]*herald-read-more[^>]*href=["']([^"']+)["'][^>]*>/i);
    const anyLinkM = blk.match(/<a\b[^>]*href=["']([^"']+)["'][^>]*>/i);

    const rawHref = (h2LinkM && h2LinkM[1]) || (readMoreM && readMoreM[1]) || (anyLinkM && anyLinkM[1]) || "";
    if (!rawHref) continue;
    const link = resolveAbsUrl(baseUrl, rawHref).split("#")[0];
    if (!link || seen[link]) continue;
    if (/\/(?:category|tag|author|page)\//i.test(link)) continue;

    const imgM = blk.match(/<img\b[^>]*>/i);
    const imgTag = imgM ? imgM[0] : "";
    const poster = resolveAbsUrl(
      baseUrl,
      extractAttr(imgTag, "data-src") || extractAttr(imgTag, "data-lazy-src") || extractAttr(imgTag, "src")
    );

    const rawTitle = stripTags((h2LinkM && h2LinkM[2]) || extractAttr(imgTag, "alt") || (readMoreM && extractAttr(readMoreM[0], "title")) || "");
    if (!rawTitle) continue;

    const hasSeasonOrEp = /\b(?:season\s*\d+|episodes?|series|all\s*episodes)\b/i.test(rawTitle);
    const isMovie = !hasSeasonOrEp && (/\bcategory-movies?\b/i.test(classes) || /\b(?:movie|film)\b/i.test(rawTitle));
    const displayTitle = cleanRareTitle(rawTitle);

    seen[link] = true;
    out.push({
      id: makeItemId(link),
      title: displayTitle,
      _rawTitle: rawTitle,
      url: link,
      posterUrl: poster,
      backdropUrl: poster,
      type: isMovie ? "MOVIE" : "SERIES",
      year: extractYear(rawTitle),
      quality: /\b1080p\b/i.test(rawTitle) ? "1080p" : "HD",
      languages: extractLanguages(rawTitle + " " + classes.replace(/-/g, " ")),
      genres: [],
      rating: "",
      synopsis: ""
    });
  }

  return out;
}

function isSupportedDownloadHref(href) {
  const h = String(href || "").toLowerCase();
  return h.indexOf("/zipper") !== -1 || h.indexOf("hubcloud") !== -1;
}

function isZipperUrl(url) {
  const u = String(url || "").toLowerCase();
  return u.indexOf("codedew.com") !== -1 || u.indexOf("animetoonhindi.com") !== -1 || u.indexOf("/zipper") !== -1 || u.indexOf("ad_done") !== -1;
}

function extractPostParagraphs(html) {
  const entryIdx = html.search(/class=["'][^"']*entry-content[^"']*["']/i);
  const scope = entryIdx >= 0 ? html.slice(entryIdx, entryIdx + 350000) : html;
  return scope.match(/<p\b[^>]*>[\s\S]*?<\/p>/gi) || [];
}

function pickHubCloudLinkFromP(pHtml) {
  const re = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  let fallback = "";
  while ((m = re.exec(pHtml)) !== null) {
    const href = decodeHtml(m[1]).trim();
    const label = stripTags(m[2]);
    if (!isSupportedDownloadHref(href)) continue;
    if (/hubcloud/i.test(label)) return href;
    if (!fallback && /dl\s*beta|watch\s*now|gdflix/i.test(label)) fallback = href;
  }
  return fallback;
}

function parseRarePostContent(html, postUrl, baseUrl) {
  const h1M = html.match(/<h1[^>]*entry-title[^>]*>([\s\S]*?)<\/h1>/i) || html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const ogTitleM = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
  const rawTitle = stripTags((h1M && h1M[1]) || (ogTitleM && ogTitleM[1]) || "RareAnimes");

  const thumbM = html.match(/class=["'][^"']*herald-post-thumbnail[^"']*["'][^>]*>[\s\S]{0,500}?<img\b[^>]*>/i);
  const ogImgM = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
  let poster = "";
  if (thumbM) {
    poster = extractAttr(thumbM[0], "data-src") || extractAttr(thumbM[0], "data-lazy-src") || extractAttr(thumbM[0], "src");
  }
  if (!poster && ogImgM) poster = ogImgM[1];
  poster = resolveAbsUrl(baseUrl, poster);

  const ps = extractPostParagraphs(html);
  let synopsis = "";
  let detectedSeason = null;

  const epMap = {};
  const epOrder = [];
  let currentEp = null;

  for (let i = 0; i < ps.length; i++) {
    const pHtml = ps[i];
    const text = stripTags(pHtml);
    if (!text) continue;

    if (!synopsis && /^Synopsis\s*[:\-–]/i.test(text)) {
      synopsis = text.replace(/^Synopsis\s*[:\-–]\s*/i, "").trim();
    } else if (!synopsis && text.indexOf("✅") === 0 && text.length > 40) {
      synopsis = text.replace(/^✅\s*/, "").trim();
    }

    if (detectedSeason === null) {
      const sm = text.match(/\bSeason\s*:?\s*0*(\d{1,2})\b/i);
      if (sm) detectedSeason = toInt(sm[1], 1);
    }

    const hcHref = pickHubCloudLinkFromP(pHtml);
    if (!hcHref) {
      const epM = text.match(/^Episode\s+0*(\d{1,4})(?:\s*\([^)]*\))?\s*(?:[–\-—:]\s*(.+?))?\s*$/i);
      if (epM) {
        currentEp = { num: toInt(epM[1], 0), name: (epM[2] || "").trim() };
      }
      continue;
    }

    let epNum = currentEp ? currentEp.num : 0;
    let epName = currentEp ? currentEp.name : "";
    if (!epNum) {
      const inlineM = text.match(/^Episode\s+0*(\d{1,4})\b/i);
      if (inlineM) epNum = toInt(inlineM[1], 0);
    }
    if (!epNum) continue;

    const langM =
      text.match(/^(Hindi\s*DUB|Hindi|Bengali|Bangla|Tamil|Telugu|English|Japanese|Korean|Malayalam|Kannada|Multi[\s-]?Audio|Dual[\s-]?Audio)\b/i) ||
      text.match(/\((Hindi|Bengali|Tamil|Telugu|English|Japanese|Multi[\s-]?Audio|Dual[\s-]?Audio)[^)]*\)/i);
    const lang = normalizeLang(langM ? langM[1] : "Hindi");

    if (!epMap[epNum]) {
      epMap[epNum] = { number: epNum, name: epName, links: [] };
      epOrder.push(epNum);
    } else if (epName && !epMap[epNum].name) {
      epMap[epNum].name = epName;
    }
    const exists = epMap[epNum].links.some(function (x) { return x.href === hcHref; });
    if (!exists) {
      epMap[epNum].links.push({ lang: lang, href: resolveAbsUrl(postUrl, hcHref) });
    }
  }

  // Fallback movie links if no numbered episodes were found
  const movieLinks = [];
  if (!epOrder.length) {
    const seenHref = {};
    for (let i = 0; i < ps.length; i++) {
      const pHtml = ps[i];
      const text = stripTags(pHtml);
      const hcHref = pickHubCloudLinkFromP(pHtml);
      if (!hcHref) continue;
      const absHref = resolveAbsUrl(postUrl, hcHref);
      if (seenHref[absHref]) continue;
      seenHref[absHref] = true;
      const langM = text.match(/\b(Hindi\s*DUB|Hindi|Bengali|Tamil|Telugu|English|Japanese|Multi[\s-]?Audio|Dual[\s-]?Audio)\b/i);
      const qM = text.match(/\b(480p|720p|1080p|2160p|4K)\b/i);
      movieLinks.push({
        lang: normalizeLang(langM ? langM[1] : "Hindi"),
        qualityHint: qM ? qM[1] : "",
        href: absHref
      });
    }
  }

  const parsedTitle = parseAnimeSeasonInfo(rawTitle);
  const finalSeason = parsedTitle.explicit ? parsedTitle.season : (detectedSeason || 1);

  return {
    postUrl: postUrl,
    rawTitle: rawTitle,
    parsedTitle: parsedTitle,
    season: finalSeason,
    poster: poster,
    synopsis: synopsis,
    year: extractYear(rawTitle),
    languages: extractLanguages(rawTitle + " " + ps.slice(0, 12).map(stripTags).join(" ")),
    isMovie: !epOrder.length,
    epMap: epMap,
    epOrder: epOrder.sort(function (a, b) { return a - b; }),
    movieLinks: movieLinks
  };
}

function isPlayableDirectCandidate(url, label) {
  const rawUrl = String(url || "").trim();
  const lowUrl = rawUrl.toLowerCase();
  const lowLbl = String(label || "").toLowerCase();
  if (!lowUrl || lowUrl.indexOf("http") !== 0) return false;

  let decodedUrl = lowUrl;
  try { decodedUrl = decodeURIComponent(rawUrl).toLowerCase(); } catch (e) {}
  const pathOnly = lowUrl.split("?")[0];

  if (/\.(png|jpg|jpeg|webp|gif|css|js|ico|zip|rar|7z|tar|gz|apk|exe|html?|php)$/.test(pathOnly)) return false;
  if (/\.(zip|rar|7z|tar|apk)(?:["'&\s?#;]|$)/.test(decodedUrl)) return false;

  const blockedLabels = ["tbox", "buzz", "zip", "rar", "batch", "torrent", "telegram", "tg ", "join", "how to", "watch online"];
  for (let i = 0; i < blockedLabels.length; i++) {
    if (lowLbl.indexOf(blockedLabels[i]) !== -1) return false;
  }

  const blockedHosts = ["t.me", "telegram.", "whatsapp.", "facebook.", "instagram.", "twitter.", "x.com", "youtube.", "hubcloud.", "gamerxyt.", "buzzheavier.", "terabox."];
  const hostOnly = getOrigin(rawUrl).toLowerCase();
  for (let i = 0; i < blockedHosts.length; i++) {
    if (hostOnly.indexOf(blockedHosts[i]) !== -1) return false;
  }

  return (
    lowUrl.indexOf("/api/file/") !== -1 ||
    lowUrl.indexOf("r2.cloudflarestorage.com") !== -1 ||
    lowUrl.indexOf("workers.dev") !== -1 ||
    lowUrl.indexOf("hubcdn") !== -1 ||
    lowUrl.indexOf("fsl") !== -1 ||
    /\.(mkv|mp4|m3u8|webm)(\?|$)/i.test(pathOnly) ||
    /\.(mkv|mp4|m3u8)(\b|&|$)/i.test(decodedUrl) ||
    /download|fsl|direct|server|10gbps|instant/i.test(lowLbl)
  );
}

async function resolveZipperToHubCloud(startUrl, referer) {
  let current = startUrl;
  let curRef = referer;
  for (let hop = 1; hop <= 6; hop++) {
    if (!isZipperUrl(current)) return { url: current, referer: curRef };
    const res = await fetchHttp(current, curRef);
    if (!res || !res.ok || !res.body) return null;
    const finalUrl = res.url || current;
    if (!isZipperUrl(finalUrl)) return { url: finalUrl, referer: curRef };

    const html = res.body;
    const nextM =
      html.match(/data-href=["']([^"']+)["']/i) ||
      html.match(/<meta[^>]+http-equiv=["']?refresh["']?[^>]+content=["'][^"']*?url=([^"'&\s>]+)/i) ||
      html.match(/<a[^>]+href=["']([^"']*(?:hubcloud|gamerxyt|codedew|zipper)[^"']*)["']/i) ||
      html.match(/(?:window\.)?location(?:\.href)?\s*=\s*["']([^"']+)["']/i);
    if (!nextM || !nextM[1]) return null;
    curRef = finalUrl;
    current = resolveAbsUrl(finalUrl, decodeHtml(nextM[1]).trim());
  }
  return isZipperUrl(current) ? null : { url: current, referer: curRef };
}

async function resolveHubCloud(hcUrl, referer, langName, qualityHint) {
  const step1 = await fetchHttp(hcUrl, referer);
  if (!step1 || !step1.ok || !step1.body) return [];

  const html1 = step1.body;
  const final1 = step1.url || hcUrl;

  const hcHeaders = html1.match(/<(?:title|h[1-5])[^>]*>[\s\S]*?<\/(?:title|h[1-5])>/gi);
  const headerText = hcHeaders ? stripTags(hcHeaders.slice(0, 4).join(" ")) : "";
  if (/\.(zip|rar|7z)(\b|$)/i.test(headerText)) return [];

  const cleanHc = stripTags(html1);
  const resM = (qualityHint + " " + headerText + " " + cleanHc.slice(0, 2000)).match(/\b(2160p|1080p|720p|480p|360p)\b/i);
  const sizeM = cleanHc.match(/(?:File\s*Size|Size)\s*[:\-]?\s*(\d+(?:\.\d+)?\s*(?:GB|MB))/i)
    || cleanHc.match(/\b(\d+(?:\.\d+)?\s*(?:GB|MB))\b/i);

  const labelParts = [langName || "Hindi"];
  if (resM) labelParts.push(resM[1]);
  if (sizeM) labelParts.push(sizeM[1].replace(/\s+/g, " "));

  let step2Url = "";
  const directPhp = html1.match(/https?:\/\/[^\s"'<>\\]+(?:hubcloud\.php|gamerxyt\.com|carnewz\.site|cryptoinsights\.site)[^\s"'<>\\]*/i);
  if (directPhp) {
    step2Url = decodeHtml(directPhp[0]);
  } else {
    const dlAnchor = html1.match(/<a\b[^>]*id=["']download["'][^>]*href=["']([^"']+)["']/i)
      || html1.match(/<a\b[^>]*href=["']([^"']+)["'][^>]*id=["']download["']/i);
    if (dlAnchor) step2Url = resolveAbsUrl(final1, decodeHtml(dlAnchor[1]).trim());
  }
  if (!step2Url) return [];

  const step2 = await fetchHttp(step2Url, final1);
  if (!step2 || !step2.ok || !step2.body) return [];

  const html2 = step2.body;
  const final2 = step2.url || step2Url;
  const results = [];
  const seen = {};

  // HubCloud/gamerxyt puts a decoy pixeldrain token (e.g. negn6f) in <a> and the real URL in `var pxl = '...'`
  const pxlM = html2.match(/var\s+pxl\s*=\s*['"]([^'"]+)['"]\s*;?/i)
    || html1.match(/var\s+pxl\s*=\s*['"]([^'"]+)['"]\s*;?/i);
  const realPixelUrl = pxlM && pxlM[1] ? decodeHtml(pxlM[1]).trim() : "";

  const aRe = /<a\b[^>]*href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = aRe.exec(html2)) !== null) {
    let candUrl = decodeHtml(m[1]).trim();
    const candLabel = stripTags(m[2]);

    if (/pixeld/i.test(candUrl) && candUrl.indexOf("/api/") === -1) {
      if (realPixelUrl) {
        candUrl = realPixelUrl;
      }
      const pxM = candUrl.match(/^(https?:\/\/[^\/]+)\/(?:u|l|file)\/([A-Za-z0-9_-]+)/i);
      if (pxM) {
        candUrl = pxM[1] + "/api/file/" + pxM[2] + "?download";
      }
    }

    if (seen[candUrl] || !isPlayableDirectCandidate(candUrl, candLabel)) continue;
    seen[candUrl] = true;

    const isHls = /\.m3u8(\?|$)/i.test(candUrl);
    const isR2 = candUrl.indexOf("r2.cloudflarestorage.com") !== -1 || /fsl|10gbps/i.test(candLabel);
    const isPixel = /pixeld/i.test(candUrl) || candUrl.indexOf("/api/file/") !== -1;
    const serverTag = isPixel
      ? "PixelServer"
      : (candLabel.replace(/^Download\s*/i, "").replace(/[\[\]]/g, "").trim() || (isR2 ? "HubCloud FSL" : "HubCloud Direct"));

    results.push({
      _rank: (1000 - langOrderIndex(langName) * 10) + (isR2 ? 60 : (isPixel ? 35 : 20)),
      url: candUrl,
      quality: labelParts.join(" · ") + " · " + serverTag,
      isHls: isHls,
      headers: isPixel ? { "User-Agent": DEFAULT_UA } : { "User-Agent": DEFAULT_UA, Referer: final2 },
      audioLanguages: langName ? [langName] : ["Hindi"],
      subtitles: []
    });
  }

  results.sort(function (a, b) { return b._rank - a._rank; });
  return results.slice(0, 1);
}

const provider = {
  meta: {
    id: "rareanimes",
    name: "RareAnimes",
    version: "1.0.2",
    baseUrl: DEFAULT_BASE_URL
  },

  async getHome(page) {
    const baseUrl = getBaseUrl();
    const p = Math.max(1, Number(page) || 1);

    if (p > 1) {
      const res = await fetchHttp(baseUrl + "/home/page/" + p + "/", baseUrl + "/");
      const items = res && res.ok ? dedupeAnimeSeriesCards(parseRareCards(res.body, baseUrl)) : [];
      return {
        sections: items.length ? [{ title: "Trending Hindi Anime — Page " + p, categoryId: "trending", items: items }] : []
      };
    }

    const targets = [
      { title: "Trending Hindi Dubbed", categoryId: "trending", path: "/home/" },
      { title: "Hindi Anime Series", categoryId: "series", path: "/?s=series" },
      { title: "Anime Movies", categoryId: "movies", path: "/?s=movie" }
    ];

    const responses = await Promise.all(
      targets.map(function (t) { return fetchHttp(baseUrl + t.path, baseUrl + "/"); })
    );

    const sections = [];
    for (let i = 0; i < targets.length; i++) {
      const res = responses[i];
      if (!res || !res.ok || !res.body) continue;
      const items = dedupeAnimeSeriesCards(parseRareCards(res.body, baseUrl));
      if (items.length) {
        sections.push({
          title: targets[i].title,
          categoryId: targets[i].categoryId,
          items: items.slice(0, 20)
        });
      }
    }

    if (!sections.length) throw new Error("Failed to load RareAnimes home sections");
    return { sections: sections };
  },

  async getCategory(categoryId, page) {
    const baseUrl = getBaseUrl();
    const key = String(categoryId || "trending").trim().toLowerCase();
    const p = Math.max(1, Number(page) || 1);
    let url = baseUrl + (p > 1 ? ("/home/page/" + p + "/") : "/home/");
    if (key === "series") url = baseUrl + (p > 1 ? ("/page/" + p + "/?s=series") : "/?s=series");
    else if (key === "movies") url = baseUrl + (p > 1 ? ("/page/" + p + "/?s=movie") : "/?s=movie");
    const res = await fetchHttp(url, baseUrl + "/");
    return { items: res && res.ok ? dedupeAnimeSeriesCards(parseRareCards(res.body, baseUrl)) : [] };
  },

  async search(query, page) {
    const baseUrl = getBaseUrl();
    const q = String(query || "").trim();
    if (!q) return { items: [] };
    const p = Math.max(1, Number(page) || 1);
    const url = p > 1
      ? (baseUrl + "/page/" + p + "/?" + buildQuery({ s: q }))
      : (baseUrl + "/?" + buildQuery({ s: q }));
    const res = await fetchHttp(url, baseUrl + "/");
    if (!res || !res.ok || !res.body) return { items: [] };
    return { items: dedupeAnimeSeriesCards(parseRareCards(res.body, baseUrl)) };
  },

  async getDetails(url) {
    const baseUrl = getBaseUrl();
    const targetUrl = resolveAbsUrl(baseUrl, url).split("?")[0];
    const res = await fetchHttp(targetUrl, baseUrl + "/");
    if (!res || !res.ok || !res.body) {
      throw new Error("Failed to load RareAnimes post (HTTP " + (res ? res.status : 0) + ")");
    }

    const initial = parseRarePostContent(res.body, targetUrl, baseUrl);
    const parsedSelf = initial.parsedTitle;

    if (initial.isMovie || parsedSelf.isExtra || !parsedSelf.baseKey) {
      return {
        item: {
          id: makeItemId(targetUrl),
          title: parsedSelf.cleanedTitle,
          url: targetUrl,
          posterUrl: initial.poster,
          backdropUrl: initial.poster,
          type: "MOVIE",
          year: initial.year,
          quality: "HD",
          languages: initial.languages,
          genres: [],
          rating: "",
          synopsis: initial.synopsis
        },
        episodes: [{
          id: "s1e1",
          season: 1,
          number: 1,
          title: parsedSelf.cleanedTitle,
          url: targetUrl + "?ra_movie=1",
          thumbnailUrl: initial.poster
        }]
      };
    }

    // Discover sibling season posts on RareAnimes so S1/S2/S3 merge into one unified series
    const candidates = [{
      url: targetUrl,
      season: initial.season,
      part: parsedSelf.part,
      loaded: initial
    }];
    const seenUrls = {};
    seenUrls[stripTrailingSlash(targetUrl)] = true;

    try {
      const searchRes = await fetchHttp(baseUrl + "/?" + buildQuery({ s: parsedSelf.cleanBaseTitle }), baseUrl + "/");
      if (searchRes && searchRes.ok && searchRes.body) {
        const cards = parseRareCards(searchRes.body, baseUrl);
        for (let i = 0; i < cards.length; i++) {
          const c = cards[i];
          if (c.type !== "SERIES") continue;
          const ci = parseAnimeSeasonInfo(c._rawTitle || c.title);
          if (ci.isExtra || ci.baseKey !== parsedSelf.baseKey) continue;
          const normUrl = stripTrailingSlash(c.url.split("?")[0]);
          if (seenUrls[normUrl]) continue;
          seenUrls[normUrl] = true;
          candidates.push({
            url: c.url.split("?")[0],
            season: ci.season,
            part: ci.part,
            loaded: null
          });
        }
      }
    } catch (e) {}

    candidates.sort(function (a, b) {
      if (a.season !== b.season) return a.season - b.season;
      return a.part - b.part;
    });

    const capped = candidates.slice(0, 8);
    await Promise.all(
      capped.map(async function (cand) {
        if (cand.loaded) return;
        try {
          const r = await fetchHttp(cand.url, baseUrl + "/");
          if (r && r.ok && r.body) {
            const parsed = parseRarePostContent(r.body, cand.url, baseUrl);
            if (!parsed.isMovie) {
              cand.loaded = parsed;
              cand.season = parsed.season;
            }
          }
        } catch (e) {}
      })
    );

    capped.sort(function (a, b) {
      if (a.season !== b.season) return a.season - b.season;
      return a.part - b.part;
    });

    const episodes = [];
    const seenSe = {};
    let primary = initial;
    const allLangs = {};

    for (let i = 0; i < capped.length; i++) {
      const cand = capped[i];
      const data = cand.loaded;
      if (!data || !data.epOrder.length) continue;
      if (data.season === 1) primary = data;
      for (let li = 0; li < data.languages.length; li++) allLangs[data.languages[li]] = true;

      for (let j = 0; j < data.epOrder.length; j++) {
        const epNum = data.epOrder[j];
        const epObj = data.epMap[epNum];
        const key = "s" + data.season + "e" + epNum;
        if (seenSe[key]) continue;
        seenSe[key] = true;
        episodes.push({
          id: key,
          season: data.season,
          number: epNum,
          title: epObj.name ? ("Episode " + epNum + " · " + epObj.name) : ("Episode " + epNum),
          url: data.postUrl + "?" + buildQuery({ ra_s: data.season, ra_e: epNum }),
          thumbnailUrl: data.poster || primary.poster
        });
      }
    }

    const langList = Object.keys(allLangs);
    langList.sort(function (a, b) { return langOrderIndex(a) - langOrderIndex(b); });

    return {
      item: {
        id: makeItemId(primary.postUrl),
        title: parsedSelf.cleanBaseTitle,
        url: primary.postUrl,
        posterUrl: primary.poster || initial.poster,
        backdropUrl: primary.poster || initial.poster,
        type: "SERIES",
        year: primary.year || initial.year,
        quality: "HD",
        languages: langList.length ? langList : initial.languages,
        genres: [],
        rating: "",
        synopsis: primary.synopsis || initial.synopsis
      },
      episodes: episodes
    };
  },

  async getStreams(url, opts) {
    const baseUrl = getBaseUrl();
    const fullUrl = resolveAbsUrl(baseUrl, url);
    const postUrl = fullUrl.split("?")[0];
    const targetEp = toInt(getQueryParam(fullUrl, "ra_e"), 0);
    const isMovieFlag = getQueryParam(fullUrl, "ra_movie") === "1";

    const res = await fetchHttp(postUrl, baseUrl + "/");
    if (!res || !res.ok || !res.body) return { streams: [] };
    const parsed = parseRarePostContent(res.body, postUrl, baseUrl);

    let targets = [];
    if (!isMovieFlag && targetEp > 0 && parsed.epMap[targetEp]) {
      targets = parsed.epMap[targetEp].links.slice();
    } else if (parsed.movieLinks.length) {
      targets = parsed.movieLinks.slice();
    } else if (parsed.epOrder.length) {
      targets = parsed.epMap[parsed.epOrder[0]].links.slice();
    }

    if (!targets.length) return { streams: [] };

    targets.sort(function (a, b) {
      return langOrderIndex(a.lang) - langOrderIndex(b.lang);
    });

    // Resolve top 4 languages (e.g. Hindi, Bengali, Tamil, Telugu) in parallel
    const settled = await Promise.all(
      targets.slice(0, 4).map(async function (t) {
        try {
          const hc = await resolveZipperToHubCloud(t.href, postUrl);
          if (!hc || !hc.url) return [];
          return await resolveHubCloud(hc.url, hc.referer, t.lang, t.qualityHint || "");
        } catch (e) {
          return [];
        }
      })
    );

    const collected = [];
    const seen = {};
    for (let i = 0; i < settled.length; i++) {
      const list = settled[i] || [];
      for (let j = 0; j < list.length; j++) {
        const s = list[j];
        if (!s || !s.url || seen[s.url]) continue;
        seen[s.url] = true;
        collected.push(s);
      }
    }

    collected.sort(function (a, b) { return b._rank - a._rank; });

    return {
      streams: collected.map(function (c) {
        return {
          url: c.url,
          quality: c.quality,
          isHls: Boolean(c.isHls),
          headers: c.headers || {},
          audioLanguages: c.audioLanguages || [],
          subtitles: c.subtitles || []
        };
      })
    };
  }
};
