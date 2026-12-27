const DEFAULT_BASE_URL = "https://jav.guru";
const DEFAULT_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

const CATEGORY_PATHS = {
  new: "/",
  latest: "/",
  movies: "/",
  "english-subtitle": "/category/english-subbed/",
  "english-sub": "/category/english-subbed/",
  sub: "/category/english-subbed/",
  uncensored: "/category/decensored/",
  "uncensored-leak": "/category/decensored/",
  decensored: "/category/decensored/",
  "4k": "/category/4k/",
  uhd: "/category/4k/",
  jav: "/category/jav/",
  "most-viewed": "/category/jav/",
  popular: "/category/jav/",
  censored: "/category/jav/",
  amateur: "/category/amateur/",
  fc2: "/category/amateur/",
  idol: "/category/idol/"
};

const SEARCH_SHORTCUTS = {
  latest: "new",
  new: "new",
  "new releases": "new",
  "english sub": "english-subtitle",
  "english subbed": "english-subtitle",
  "english subtitle": "english-subtitle",
  uncensored: "uncensored",
  decensored: "uncensored",
  "4k": "4k",
  uhd: "4k",
  jav: "jav",
  censored: "jav",
  "most viewed": "most-viewed",
  popular: "popular",
  amateur: "amateur",
  fc2: "fc2",
  idol: "idol"
};

function getBaseUrl() {
  try {
    if (typeof BASE_URL_OVERRIDE === "string" && BASE_URL_OVERRIDE.trim()) {
      return BASE_URL_OVERRIDE.trim().replace(/\/+$/, "");
    }
  } catch (_) {}
  try {
    if (typeof provider !== "undefined" && provider && provider.meta && provider.meta.baseUrl) {
      return String(provider.meta.baseUrl).trim().replace(/\/+$/, "");
    }
  } catch (_) {}
  return DEFAULT_BASE_URL;
}

function getOrigin(url) {
  const m = String(url || "").match(/^(https?:\/\/[^\/?#]+)/i);
  return m ? m[1] : DEFAULT_BASE_URL;
}

function resolveUrl(raw, baseUrl) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return s;
  if (s.indexOf("//") === 0) return "https:" + s;
  const origin = getOrigin(baseUrl || getBaseUrl());
  if (s.charAt(0) === "/") return origin + s;
  const dir = String(baseUrl || origin).replace(/[#?][\s\S]*$/, "").replace(/\/[^\/]*$/, "/");
  return dir + s;
}

function decodeEntities(str) {
  return String(str || "")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#(\d+);/g, function (_, n) { return String.fromCharCode(Number(n)); })
    .replace(/&#x([0-9a-f]+);/gi, function (_, h) { return String.fromCharCode(parseInt(h, 16)); });
}

function stripTags(html) {
  return decodeEntities(String(html || "").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

// Pure-JS Base64 decoder (QuickJS does not guarantee global atob)
function decodeBase64(input) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const clean = String(input || "").replace(/-/g, "+").replace(/_/g, "/").replace(/[^A-Za-z0-9+/=]/g, "");
  let out = "";
  let i = 0;
  while (i < clean.length) {
    const e1 = chars.indexOf(clean.charAt(i++));
    const e2 = chars.indexOf(clean.charAt(i++));
    const c3 = clean.charAt(i++);
    const c4 = clean.charAt(i++);
    const e3 = c3 && c3 !== "=" ? chars.indexOf(c3) : -1;
    const e4 = c4 && c4 !== "=" ? chars.indexOf(c4) : -1;
    if (e1 < 0 || e2 < 0) break;
    const b1 = (e1 << 2) | (e2 >> 4);
    out += String.fromCharCode(b1);
    if (e3 >= 0) {
      const b2 = ((e2 & 15) << 4) | (e3 >> 2);
      out += String.fromCharCode(b2);
      if (e4 >= 0) {
        const b3 = ((e3 & 3) << 6) | e4;
        out += String.fromCharCode(b3);
      }
    }
  }
  return out;
}

function unpackPackerBlocks(html) {
  const results = [];
  const re = /eval\(function\(p,a,c,k,e,[dr]\)\{[\s\S]*?\}\('((?:\\.|[^'\\])*)'\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*'((?:\\.|[^'\\])*)'\.split\('\|'\)/g;
  const alphabet = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
  function toBase(num, radix) {
    if (num === 0) return "0";
    let n = num;
    let s = "";
    while (n > 0) {
      s = alphabet.charAt(n % radix) + s;
      n = Math.floor(n / radix);
    }
    return s;
  }

  let m;
  while ((m = re.exec(String(html || ""))) !== null) {
    const payload = m[1].replace(/\\'/g, "'").replace(/\\\\/g, "\\");
    const radix = Math.min(62, Math.max(2, Number(m[2]) || 36));
    const count = Number(m[3]) || 0;
    const symtab = m[4].split("|");
    const dict = {};
    for (let i = 0; i < count; i++) {
      const key = toBase(i, radix);
      dict[key] = (i < symtab.length && symtab[i]) ? symtab[i] : key;
    }
    const unpacked = payload.replace(/\b[0-9a-zA-Z]+\b/g, function (tok) {
      return Object.prototype.hasOwnProperty.call(dict, tok) ? dict[tok] : tok;
    });
    results.push(unpacked);
  }
  return results;
}

function normalizeIdFromUrl(url) {
  const m = String(url || "").match(/\/(\d+)\/([^\/?#]+)/);
  if (m) return m[1] + "-" + m[2].slice(0, 48).toLowerCase();
  return String(url || "").replace(/^https?:\/\/[^\/]+/i, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase();
}

async function fetchHttpRaw(url, referer, extraHeaders) {
  const hdrs = {
    "User-Agent": DEFAULT_UA,
    "Accept-Language": "en-US,en;q=0.9",
    Accept: "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8"
  };
  if (referer) hdrs.Referer = referer;
  if (extraHeaders) {
    const keys = Object.keys(extraHeaders);
    for (let i = 0; i < keys.length; i++) {
      hdrs[keys[i]] = extraHeaders[keys[i]];
    }
  }
  const raw = await host.httpGet(url, JSON.stringify(hdrs));
  let parsed = null;
  try {
    parsed = JSON.parse(raw);
  } catch (_) {
    parsed = { status: 0, ok: false, url: url, body: "" };
  }
  return parsed;
}

async function fetchPage(pathOrUrl, refererPath) {
  const base = getBaseUrl();
  const fullUrl = /^https?:\/\//i.test(pathOrUrl) ? pathOrUrl : (base + (pathOrUrl.charAt(0) === "/" ? pathOrUrl : "/" + pathOrUrl));
  const ref = refererPath
    ? (/^https?:\/\//i.test(refererPath) ? refererPath : (base + refererPath))
    : (base + "/");
  const res = await fetchHttpRaw(fullUrl, ref);
  if (res && res.ok && res.body) {
    return { ok: true, html: res.body, finalUrl: res.url || fullUrl, baseUrl: getOrigin(res.url || fullUrl) };
  }
  return { ok: false, html: "", finalUrl: fullUrl, baseUrl: base };
}

function extractCardsFromHtml(html, baseUrl) {
  const items = [];
  const seen = {};
  const chunks = String(html || "").split(/<div[^>]+class=["'][^"']*\binside-article\b[^"']*["'][^>]*>/i);

  for (let i = 1; i < chunks.length; i++) {
    const block = chunks[i].slice(0, 3200);
    const linkM =
      block.match(/<div[^>]+class=["'][^"']*\bimgg\b[^"']*["'][^>]*>[\s\S]{0,250}?<a[^>]+href=["']([^"']+)["']/i) ||
      block.match(/<a[^>]+href=["'](https?:\/\/jav\.guru\/\d+\/[^"']+)["']/i);
    if (!linkM || !linkM[1]) continue;

    const videoUrl = resolveUrl(linkM[1], baseUrl);
    if (!/\/\d+\//.test(videoUrl) || seen[videoUrl]) continue;
    seen[videoUrl] = true;

    let posterUrl = "";
    let altTitle = "";
    const imgM = block.match(/<img[^>]+>/i);
    if (imgM && imgM[0]) {
      const srcM =
        imgM[0].match(/data-lazy-src=["']([^"']+)["']/i) ||
        imgM[0].match(/data-src=["']([^"']+)["']/i) ||
        imgM[0].match(/src=["']([^"']+)["']/i);
      if (srcM && srcM[1] && srcM[1].indexOf("data:image") !== 0) {
        posterUrl = resolveUrl(srcM[1], baseUrl);
      }
      const altM = imgM[0].match(/alt=["']([^"']+)["']/i);
      if (altM && altM[1]) altTitle = decodeEntities(altM[1]).trim();
    }

    const h2M = block.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i);
    const title = (h2M && stripTags(h2M[1])) || altTitle || normalizeIdFromUrl(videoUrl).toUpperCase();

    const langs = [];
    if (/english[- ]sub|eng sub/i.test(title + " " + videoUrl)) langs.push("English Sub");
    if (/decensored|uncensored|-mr\]/i.test(title + " " + videoUrl)) langs.push("Uncensored");
    if (!langs.length) langs.push("Japanese");

    const quality = /\b4k\b/i.test(title + " " + videoUrl) ? "4K" : "HD";

    items.push({
      id: normalizeIdFromUrl(videoUrl),
      title: title,
      url: videoUrl,
      posterUrl: posterUrl,
      backdropUrl: posterUrl,
      type: "MOVIE",
      year: "",
      quality: quality,
      languages: langs,
      genres: [],
      rating: "",
      synopsis: ""
    });
  }
  return items;
}

function qualityRankFromLabel(label) {
  const s = String(label || "").toLowerCase();
  if (s.indexOf("2160") !== -1 || s.indexOf("4k") !== -1) return 4000;
  if (s.indexOf("1080") !== -1) return 1080;
  if (s.indexOf("720") !== -1) return 720;
  if (s.indexOf("480") !== -1) return 480;
  if (s.indexOf("360") !== -1) return 360;
  if (s.indexOf("auto") !== -1) return 9500;
  const m = s.match(/(\d{3,4})p/);
  return m ? Number(m[1]) : 500;
}

function parseMasterHlsVariants(m3u8Text, masterUrl) {
  const lines = String(m3u8Text || "").split(/\r?\n/);
  const variants = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.indexOf("#EXT-X-STREAM-INF:") === 0) {
      let nextUrl = "";
      for (let j = i + 1; j < lines.length; j++) {
        const cand = lines[j].trim();
        if (!cand || cand.charAt(0) === "#") continue;
        nextUrl = cand;
        i = j;
        break;
      }
      if (!nextUrl) continue;
      const resM = line.match(/RESOLUTION=(\d+)x(\d+)/i);
      const height = resM ? Number(resM[2]) : 0;
      let label = "HD";
      if (height >= 2000) label = "4K";
      else if (height >= 1000) label = "1080p";
      else if (height >= 680) label = "720p";
      else if (height >= 440) label = "480p";
      else if (height >= 300) label = "360p";
      else if (height > 0) label = height + "p";
      variants.push({
        url: resolveUrl(nextUrl, masterUrl),
        label: label,
        rank: height > 0 ? height : qualityRankFromLabel(label)
      });
    }
  }
  return variants;
}

function shortHostLabel(url) {
  const m = String(url || "").match(/^https?:\/\/(?:www\.)?([^\/.:]+)/i);
  if (!m || !m[1]) return "Server";
  const h = m[1];
  return h.charAt(0).toUpperCase() + h.slice(1);
}

function escapeRegExp(str) {
  return String(str || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function extractAnchorTexts(htmlSlice) {
  const out = [];
  const seen = {};
  const re = /<a[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(String(htmlSlice || ""))) !== null) {
    const t = stripTags(m[1]);
    if (t && !seen[t.toLowerCase()]) {
      seen[t.toLowerCase()] = true;
      out.push(t);
    }
  }
  return out;
}

async function resolveGatewayServer(gatewayUrl, videoPageUrl) {
  const gwRes = await fetchHttpRaw(gatewayUrl, videoPageUrl);
  if (!gwRes || !gwRes.ok || !gwRes.body) return [];
  const gwh = gwRes.body;

  const cidM = gwh.match(/cid\s*:\s*['"]([^'"]+)['"]/);
  const baseM = gwh.match(/base\s*:\s*['"]([^'"]+)['"]/);
  const rtypeM = gwh.match(/rtype\s*:\s*['"]([^'"]+)['"]/);
  const keysArrM = gwh.match(/keys\s*:\s*\[([^\]]+)\]/);
  if (!cidM || !baseM || !rtypeM || !keysArrM) return [];

  const keyList = [];
  const keyRe = /['"]([^'"]+)['"]/g;
  let km;
  while ((km = keyRe.exec(keysArrM[1])) !== null) {
    keyList.push(km[1]);
  }
  if (!keyList.length) return [];

  const elRe = new RegExp('<[^>]+id=["\']' + escapeRegExp(cidM[1]) + '["\'][^>]*>', "i");
  const elM = gwh.match(elRe);
  if (!elM || !elM[0]) return [];

  let token = "";
  for (let i = 0; i < keyList.length; i++) {
    const attrRe = new RegExp(escapeRegExp(keyList[i]) + '=["\']([^"\']+)["\']', "i");
    const am = elM[0].match(attrRe);
    if (!am || !am[1]) return [];
    token += am[1];
  }
  const reversed = token.split("").reverse().join("");
  const realSrc = baseM[1] + "?" + rtypeM[1] + "r=" + reversed;

  const embRes = await fetchHttpRaw(realSrc, gatewayUrl);
  if (!embRes || !embRes.ok || !embRes.body) return [];

  const embedFinalUrl = embRes.url || realSrc;
  const embedOrigin = getOrigin(embedFinalUrl);
  const hostTag = shortHostLabel(embedFinalUrl);
  const unpacked = unpackPackerBlocks(embRes.body);
  const searchPool = unpacked.concat([embRes.body]);

  const rawM3u8s = [];
  const seenUrl = {};
  for (let i = 0; i < searchPool.length; i++) {
    const matches = String(searchPool[i]).match(/https?:\/\/[^'"\s;\\<>]+\.m3u8[^'"\s;\\<>]*/gi) || [];
    for (let j = 0; j < matches.length; j++) {
      const u = matches[j].replace(/\\\//g, "/").trim();
      if (u && !seenUrl[u]) {
        seenUrl[u] = true;
        rawM3u8s.push(u);
      }
    }
  }

  const out = [];
  for (let i = 0; i < rawM3u8s.length; i++) {
    const m3u8Url = rawM3u8s[i];
    const refHeaders = {
      "User-Agent": DEFAULT_UA,
      Referer: embedOrigin + "/",
      Origin: embedOrigin
    };

    // Probe stream so dead 404 servers are skipped automatically
    let probe = await fetchHttpRaw(m3u8Url, embedOrigin + "/", {
      Accept: "application/vnd.apple.mpegurl, application/x-mpegURL, */*",
      Origin: embedOrigin
    });
    let chosenHeaders = refHeaders;

    if (!probe || !probe.ok || !probe.body || probe.body.indexOf("#EXTM3U") === -1) {
      probe = await fetchHttpRaw(m3u8Url, "", {
        Accept: "application/vnd.apple.mpegurl, application/x-mpegURL, */*"
      });
      chosenHeaders = { "User-Agent": DEFAULT_UA };
    }

    const isLive = Boolean(probe && probe.ok && probe.body && probe.body.indexOf("#EXTM3U") !== -1);
    const hostBonus = /maxstream/i.test(embedFinalUrl) ? 200 : 0;

    if (isLive) {
      const variants = parseMasterHlsVariants(probe.body, m3u8Url);
      for (let v = 0; v < variants.length; v++) {
        out.push({
          _verified: true,
          _rank: variants[v].rank + hostBonus,
          url: variants[v].url,
          quality: variants[v].label + " · " + hostTag + " (HLS)",
          isHls: true,
          headers: chosenHeaders
        });
      }
      out.push({
        _verified: true,
        _rank: 9500 + hostBonus,
        url: m3u8Url,
        quality: "Auto · " + hostTag + " (HLS)",
        isHls: true,
        headers: chosenHeaders
      });
    } else {
      out.push({
        _verified: false,
        _rank: 100 + hostBonus,
        url: m3u8Url,
        quality: "Auto · " + hostTag + " (HLS)",
        isHls: true,
        headers: refHeaders
      });
    }
  }
  return out;
}

const provider = {
  meta: {
    id: "javguru",
    name: "JavGuru",
    version: "1.0.1",
    baseUrl: DEFAULT_BASE_URL
  },

  async getHome(page) {
    const p = Math.max(1, Number(page) || 1);
    if (p > 1) {
      const res = await fetchPage("/page/" + p + "/", "/");
      if (!res.ok) return { sections: [] };
      const items = extractCardsFromHtml(res.html, res.baseUrl);
      return {
        sections: items.length
          ? [{ title: "Latest Releases — Page " + p, categoryId: "new", items: items }]
          : []
      };
    }

    const batch1 = [
      { title: "Latest Releases", categoryId: "new", path: "/" },
      { title: "English Subbed", categoryId: "english-subtitle", path: "/category/english-subbed/" },
      { title: "Uncensored / Decensored", categoryId: "uncensored", path: "/category/decensored/" },
      { title: "4K Ultra HD", categoryId: "4k", path: "/category/4k/" }
    ];
    const batch2 = [
      { title: "JAV · Censored", categoryId: "jav", path: "/category/jav/" },
      { title: "Amateur", categoryId: "amateur", path: "/category/amateur/" },
      { title: "Idol & Gravure", categoryId: "idol", path: "/category/idol/" }
    ];

    const res1 = await Promise.all(batch1.map(function (s) { return fetchPage(s.path, "/"); }));
    const res2 = await Promise.all(batch2.map(function (s) { return fetchPage(s.path, "/"); }));
    const allSpecs = batch1.concat(batch2);
    const allRes = res1.concat(res2);
    const sections = [];

    for (let i = 0; i < allSpecs.length; i++) {
      const r = allRes[i];
      if (!r || !r.ok) continue;
      const items = extractCardsFromHtml(r.html, r.baseUrl);
      if (items.length) {
        sections.push({
          title: allSpecs[i].title,
          categoryId: allSpecs[i].categoryId,
          items: items.slice(0, 18)
        });
      }
    }

    if (!sections.length) {
      throw new Error("Failed to load JavGuru catalog");
    }
    return { sections: sections };
  },

  async getCategory(categoryId, page) {
    const key = String(categoryId || "").trim().toLowerCase();
    const p = Math.max(1, Number(page) || 1);
    const basePath = CATEGORY_PATHS[key];
    if (!basePath) {
      return await provider.search(categoryId, p);
    }
    const cleanBase = basePath.charAt(basePath.length - 1) === "/" ? basePath : (basePath + "/");
    const path = p > 1 ? (cleanBase + "page/" + p + "/") : cleanBase;
    const res = await fetchPage(path, cleanBase);
    if (!res.ok) return { items: [] };
    return { items: extractCardsFromHtml(res.html, res.baseUrl) };
  },

  async search(query, page) {
    const q = String(query || "")
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/\s+/g, " ")
      .trim();
    if (!q) return { items: [] };
    const p = Math.max(1, Number(page) || 1);

    const lowerQ = q.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(SEARCH_SHORTCUTS, lowerQ)) {
      return await provider.getCategory(SEARCH_SHORTCUTS[lowerQ], p);
    }

    const path = p > 1
      ? ("/page/" + p + "/?s=" + encodeURIComponent(q))
      : ("/?s=" + encodeURIComponent(q));
    const res = await fetchPage(path, "/");
    if (!res.ok) return { items: [] };
    return { items: extractCardsFromHtml(res.html, res.baseUrl) };
  },

  async getDetails(url) {
    const res = await fetchPage(url, "/");
    if (!res.ok || !res.html) {
      throw new Error("Failed to load JavGuru details");
    }
    const html = res.html;
    const id = normalizeIdFromUrl(res.finalUrl || url) || "javguru-video";

    const h1M = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const title = (h1M && stripTags(h1M[1])) || id.toUpperCase();

    let posterUrl = "";
    const bigImgM =
      html.match(/<div[^>]+class=["'][^"']*large-screenimg[^"']*["'][^>]*>[\s\S]{0,400}?<img[^>]+src=["']([^"']+)["']/i) ||
      html.match(/<img[^>]+src=["'](https?:\/\/[^"']*wp-content\/uploads\/[^"']+)["'][^>]+width=["']800["']/i) ||
      html.match(/<img[^>]+src=["'](https?:\/\/[^"']*wp-content\/uploads\/[^"']+)["']/i);
    if (bigImgM && bigImgM[1]) {
      posterUrl = resolveUrl(bigImgM[1], res.baseUrl);
    }

    const infoM = html.match(/<div[^>]+class=["']infoleft["'][^>]*>([\s\S]{0,4500})<\/div>/i);
    const infoHtml = infoM ? infoM[1] : "";

    let year = "";
    const metaParts = [];
    const codeM = infoHtml.match(/Code:\s*<\/span><\/strong>([^<]+)/i) || infoHtml.match(/Code:\s*<\/strong>([^<]+)/i);
    if (codeM && codeM[1]) metaParts.push("Code: " + stripTags(codeM[1]));

    const dateM = infoHtml.match(/Release Date:\s*<\/span><\/strong>\s*(\d{4}-\d{2}-\d{2})/i)
      || infoHtml.match(/(\d{4}-\d{2}-\d{2})/);
    if (dateM && dateM[1]) {
      year = dateM[1].slice(0, 4);
      metaParts.push("Release Date: " + dateM[1]);
    }

    const studioM = infoHtml.match(/Studio:\s*<\/strong>([\s\S]*?)<\/li>/i);
    if (studioM && studioM[1]) {
      const st = stripTags(studioM[1]);
      if (st) metaParts.push("Studio: " + st);
    }
    const dirM = infoHtml.match(/Director:\s*<\/strong>([\s\S]*?)<\/li>/i);
    if (dirM && dirM[1]) {
      const dr = stripTags(dirM[1]);
      if (dr) metaParts.push("Director: " + dr);
    }

    const catM = infoHtml.match(/Category:\s*<\/strong>([\s\S]*?)<\/li>/i);
    const tagM = infoHtml.match(/Tags:\s*<\/strong>([\s\S]*?)<\/li>/i);
    const genres = [];
    const seenG = {};
    const rawGenres = (catM ? extractAnchorTexts(catM[1]) : []).concat(tagM ? extractAnchorTexts(tagM[1]) : []);
    for (let i = 0; i < rawGenres.length && genres.length < 8; i++) {
      const k = rawGenres[i].toLowerCase();
      if (!seenG[k]) {
        seenG[k] = true;
        genres.push(rawGenres[i]);
      }
    }

    const actM = infoHtml.match(/(?:Actress|Model|Cast):\s*<\/strong>([\s\S]*?)<\/li>/i);
    const cast = actM ? extractAnchorTexts(actM[1]).slice(0, 10) : [];

    const langs = [];
    if (/english[- ]sub|eng sub/i.test(res.finalUrl + " " + title)) langs.push("English Sub");
    if (/decensored|uncensored|-mr\]/i.test(res.finalUrl + " " + title)) langs.push("Uncensored");
    if (!langs.length) langs.push("Japanese");

    const quality = /\b4k\b/i.test(res.finalUrl + " " + title) ? "4K" : "1080p";

    return {
      item: {
        id: id,
        title: title,
        url: res.finalUrl,
        posterUrl: posterUrl,
        backdropUrl: posterUrl,
        type: "MOVIE",
        year: year,
        quality: quality,
        languages: langs,
        genres: genres,
        rating: "",
        synopsis: metaParts.join(" · "),
        cast: cast
      },
      episodes: []
    };
  },

  async getStreams(url) {
    const res = await fetchPage(url, "/");
    if (!res.ok || !res.html) {
      throw new Error("Failed to load JavGuru video page");
    }

    const b64Matches = [];
    const re = /"iframe_url"\s*:\s*"([^"]+)"/g;
    let m;
    while ((m = re.exec(res.html)) !== null) {
      if (m[1]) b64Matches.push(m[1]);
    }
    if (!b64Matches.length) {
      throw new Error("No video servers found on JavGuru page");
    }

    const gateways = [];
    const seenGw = {};
    for (let i = 0; i < Math.min(b64Matches.length, 5); i++) {
      const dec = decodeBase64(b64Matches[i]).trim();
      if (dec.indexOf("http") === 0 && !seenGw[dec]) {
        seenGw[dec] = true;
        gateways.push(dec);
      }
    }

    const serverResults = await Promise.all(
      gateways.map(function (gw) {
        return resolveGatewayServer(gw, res.finalUrl).catch(function () { return []; });
      })
    );

    const all = [];
    for (let i = 0; i < serverResults.length; i++) {
      for (let j = 0; j < serverResults[i].length; j++) {
        all.push(serverResults[i][j]);
      }
    }

    const verified = all.filter(function (c) { return c._verified; });
    const chosen = verified.length ? verified : all;

    if (!chosen.length) {
      throw new Error("No playable HLS stream found across JavGuru servers");
    }

    chosen.sort(function (a, b) { return b._rank - a._rank; });
    const streams = [];
    const seenUrl = {};
    for (let i = 0; i < chosen.length; i++) {
      const c = chosen[i];
      if (seenUrl[c.url]) continue;
      seenUrl[c.url] = true;
      streams.push({
        url: c.url,
        quality: c.quality,
        isHls: c.isHls,
        headers: c.headers,
        audioLanguages: ["Japanese"],
        subtitles: []
      });
    }
    return { streams: streams };
  }
};
