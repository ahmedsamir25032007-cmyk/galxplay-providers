const DEFAULT_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

function stripTrailingSlash(url) {
  return String(url || "").trim().replace(/\/+$/, "");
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
      try {
        return decodeURIComponent(val.replace(/\+/g, " "));
      } catch (e) {
        return val;
      }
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
  try {
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function decodeHtml(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&#8217;/g, "'")
    .replace(/&#8211;/g, "-")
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

function splitByClassMarker(html, tagName, classToken, maxSlice) {
  const re = new RegExp("<" + tagName + "\\b[^>]*class=[\"'][^\"']*\\b" + classToken + "\\b[^\"']*[\"'][^>]*>", "gi");
  const indices = [];
  let m;
  const src = String(html || "");
  while ((m = re.exec(src)) !== null) {
    indices.push(m.index);
  }
  const limit = maxSlice || 6000;
  const chunks = [];
  for (let i = 0; i < indices.length; i++) {
    const start = indices[i];
    const end = i + 1 < indices.length ? Math.min(indices[i + 1], start + limit) : Math.min(src.length, start + limit);
    chunks.push(src.slice(start, end));
  }
  return chunks;
}

function makeItemId(url) {
  return String(url || "").replace(/^https?:\/\/[^\/]+/, "").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64) || "item";
}

function normalizeBaseKey(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[\(\[][^\)\]]*[\)\]]/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function parseAnimeSeasonInfo(rawTitle) {
  let clean = String(rawTitle || "").replace(/\s+/g, " ").trim();
  clean = clean.replace(/\s*\((?:tv|sub|dub|uncensored|censored)\)\s*$/i, "").trim();

  const isPv = /\b(?:pv|teaser|trailer)\b\s*$/i.test(clean);
  const isExtra = isPv || /\b(?:specials?|ova|ona|recap|picture drama|mini anime)\b/i.test(clean);

  const partM = clean.match(/\b(?:part|cour)\s*(\d{1,2})\b/i);
  const part = partM ? toInt(partM[1], 1) : 1;

  let season = 1;
  let explicit = false;
  let baseTitle = clean;

  const patterns = [
    /^(.+?)\s*[:\-–]?\s*\bseason\s*(\d{1,2})\b(?:[\s:\-–].*)?$/i,
    /^(.+?)\s*[:\-–]?\s*\b(\d{1,2})(?:st|nd|rd|th)\s+season\b(?:[\s:\-–].*)?$/i,
    /^(.+?)\s*[:\-–]?\s*\bS(\d{1,2})\b(?:[\s:\-–].*)?$/i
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

  if (!explicit) {
    const partOnly = clean.match(/^(.+?)\s*[:\-–]?\s*\b(?:part|cour)\s*(\d{1,2})\b$/i);
    if (partOnly && partOnly[1] && partOnly[1].trim().length >= 2) {
      baseTitle = partOnly[1].replace(/[\s:\-–]+$/, "").trim();
    }
  }

  return {
    cleanBaseTitle: baseTitle || clean,
    baseKey: normalizeBaseKey(baseTitle || clean),
    season: season,
    part: part,
    explicit: explicit,
    isPv: isPv,
    isExtra: isExtra
  };
}

function dedupeAnimeSeriesCards(items) {
  const out = [];
  const seriesGroups = {};

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (!it || !it.title) continue;
    const info = parseAnimeSeasonInfo(it.title);
    if (info.isPv) continue;

    if (it.type !== "SERIES" || info.isExtra || !info.baseKey) {
      out.push(it);
      continue;
    }

    const existing = seriesGroups[info.baseKey];
    if (!existing) {
      const card = Object.assign({}, it, { title: info.cleanBaseTitle });
      seriesGroups[info.baseKey] = {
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
        out[existing.index] = Object.assign({}, it, { title: info.cleanBaseTitle });
        existing.season = info.season;
        existing.part = info.part;
        existing.explicit = info.explicit;
      }
    }
  }

  return out;
}

function b64EncodeLatin1(str) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let out = "";
  for (let i = 0; i < str.length; i += 3) {
    const b0 = str.charCodeAt(i) & 0xff;
    const b1 = i + 1 < str.length ? str.charCodeAt(i + 1) & 0xff : NaN;
    const b2 = i + 2 < str.length ? str.charCodeAt(i + 2) & 0xff : NaN;
    out += chars[b0 >> 2];
    out += chars[((b0 & 3) << 4) | (isNaN(b1) ? 0 : (b1 >> 4))];
    out += isNaN(b1) ? "=" : chars[((b1 & 15) << 2) | (isNaN(b2) ? 0 : (b2 >> 6))];
    out += isNaN(b2) ? "=" : chars[b2 & 63];
  }
  return out;
}

function b64DecodeBytes(input) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const clean = String(input || "").replace(/-/g, "+").replace(/_/g, "/").replace(/[^A-Za-z0-9+/=]/g, "");
  const bytes = [];
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = chars.indexOf(clean[i]);
    const c1 = chars.indexOf(clean[i + 1]);
    const c2 = clean[i + 2] === "=" || i + 2 >= clean.length ? -1 : chars.indexOf(clean[i + 2]);
    const c3 = clean[i + 3] === "=" || i + 3 >= clean.length ? -1 : chars.indexOf(clean[i + 3]);
    if (c0 < 0 || c1 < 0) break;
    bytes.push(((c0 << 2) | (c1 >> 4)) & 0xff);
    if (c2 >= 0) bytes.push((((c1 & 15) << 4) | (c2 >> 2)) & 0xff);
    if (c3 >= 0) bytes.push((((c2 & 3) << 6) | c3) & 0xff);
  }
  return new Uint8Array(bytes);
}

function bytesToUtf8(bytes) {
  let out = "";
  let i = 0;
  while (i < bytes.length) {
    const b0 = bytes[i++];
    if (b0 < 0x80) {
      out += String.fromCharCode(b0);
    } else if ((b0 & 0xe0) === 0xc0 && i < bytes.length) {
      const b1 = bytes[i++];
      out += String.fromCharCode(((b0 & 0x1f) << 6) | (b1 & 0x3f));
    } else if ((b0 & 0xf0) === 0xe0 && i + 1 < bytes.length) {
      const b1 = bytes[i++];
      const b2 = bytes[i++];
      out += String.fromCharCode(((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f));
    } else if ((b0 & 0xf8) === 0xf0 && i + 2 < bytes.length) {
      const b1 = bytes[i++];
      const b2 = bytes[i++];
      const b3 = bytes[i++];
      const cp = (((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f)) - 0x10000;
      out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
    }
  }
  return out;
}

function resolveBaseUrlFromMeta(defaultUrl) {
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
  return stripTrailingSlash(defaultUrl);
}

async function fetchHttp(url, referer, extraHeaders) {
  const headers = {
    "User-Agent": DEFAULT_UA,
    "Accept": "text/html,application/json,*/*",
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
  const parsed = parseJsonSafe(raw);
  return parsed || { status: 0, ok: false, url: url, body: "", headers: {} };
}

async function postHttp(url, body, referer, extraHeaders) {
  if (typeof host === "undefined" || !host || typeof host.httpPost !== "function") {
    return { status: 0, ok: false, url: url, body: "", headers: {} };
  }
  const headers = {
    "User-Agent": DEFAULT_UA,
    "Accept": "*/*",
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
  const raw = await host.httpPost(url, body == null ? "" : String(body), JSON.stringify(headers));
  const parsed = parseJsonSafe(raw);
  return parsed || { status: 0, ok: false, url: url, body: "", headers: {} };
}

const DEFAULT_BASE_URL = "https://animesalt.in";
const FLIXCLOUD_BASE = "https://flixcloud.cc";

const CATEGORY_PATHS = {
  trending: "/browse/trending",
  series: "/browse/tv",
  movies: "/browse/movies"
};

function getBaseUrl() {
  return resolveBaseUrlFromMeta(DEFAULT_BASE_URL);
}

function unwrapImageUrl(img, baseUrl) {
  const raw = String(img || "").trim();
  if (!raw) return "";
  if (raw.indexOf("/_next/image") !== -1) {
    const u = getQueryParam(raw, "url");
    if (u && /^https?:\/\//i.test(u)) return u;
  }
  return resolveAbsUrl(baseUrl, raw);
}

function decodeNextFlight(html) {
  const parts = [];
  const re = /self\.__next_f\.push\(\[1,"([\s\S]*?)"\]\)/g;
  let m;
  while ((m = re.exec(String(html || ""))) !== null) {
    try {
      parts.push(JSON.parse('"' + m[1] + '"'));
    } catch (e) {
      parts.push(m[1]);
    }
  }
  return parts.join("\n");
}

function extractJsonArrayAfter(text, openIdx) {
  if (openIdx < 0 || text.charAt(openIdx) !== "[") return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = openIdx; i < text.length; i++) {
    const ch = text.charAt(i);
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === "[") depth++;
    else if (ch === "]") {
      depth--;
      if (depth === 0) return parseJsonSafe(text.slice(openIdx, i + 1));
    }
  }
  return null;
}

function parseAnimeSaltCards(html, baseUrl) {
  const out = [];
  const seen = {};
  const anchors = String(html || "").match(/<a\b[^>]*href=["'](?:\/(?:series|movies)\/\d+|https?:\/\/[^"']*\/(?:series|movies)\/\d+)[^"']*["'][^>]*>[\s\S]*?<\/a>/gi) || [];

  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i];
    const href = extractAttr(a, "href");
    const link = resolveAbsUrl(baseUrl, href);
    if (!link || seen[link]) continue;

    const imgM = a.match(/<img\b[^>]*>/i);
    if (!imgM) continue;
    const imgTag = imgM[0];
    const poster = unwrapImageUrl(extractAttr(imgTag, "data-src") || extractAttr(imgTag, "src"), baseUrl);

    let title = extractAttr(imgTag, "alt");
    if (!title) {
      const hM = a.match(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/i);
      title = stripTags(hM ? hM[1] : a);
    }
    title = title.replace(/^Play Now\s*/i, "").replace(/^Image\s+/i, "").trim();
    if (!title) continue;

    const isMovie = link.indexOf("/movies/") !== -1 || link.indexOf("/movie/") !== -1;
    seen[link] = true;
    out.push({
      id: makeItemId(link),
      title: title,
      url: link,
      posterUrl: poster,
      backdropUrl: poster,
      type: isMovie ? "MOVIE" : "SERIES",
      year: "",
      quality: "HD",
      languages: ["Hindi", "Multi-Audio"],
      genres: [],
      rating: "",
      synopsis: ""
    });
  }
  return out;
}

async function fetchAnimeSaltPageData(pageUrlRaw, baseUrl, seasonNum) {
  let pageUrl = resolveAbsUrl(baseUrl, pageUrlRaw);
  const origin = getOrigin(pageUrl) || baseUrl;
  const epToSeries = pageUrl.match(/\/episode\/(\d+)x\d+/i);
  if (epToSeries && epToSeries[1]) {
    pageUrl = origin + "/series/" + epToSeries[1];
  }

  const res = await fetchHttp(pageUrl, origin + "/");
  if (!res || !res.ok || !res.body) return null;

  const html = res.body;
  const h1M = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const ogTitleM = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
  const title = stripTags(h1M ? h1M[1] : (ogTitleM ? ogTitleM[1] : "AnimeSalt"))
    .replace(/^Watch\s+/i, "")
    .replace(/\s+Free\s+in\s+.*$/i, "")
    .replace(/\s*[-–|]\s*AnimeSalt\s*$/i, "")
    .trim() || "AnimeSalt";

  const ogImgM = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
  const poster = unwrapImageUrl(ogImgM ? ogImgM[1] : "", origin);
  const descM = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);
  const synopsis = decodeHtml(descM ? descM[1] : "").trim();

  const isMovie = pageUrl.indexOf("/movies/") !== -1 || pageUrl.indexOf("/movie/") !== -1;
  const idM = pageUrl.match(/\/(?:series|movies?)\/(\d+)/i);
  const animeId = idM ? idM[1] : "";

  let year = "";
  let rating = "";
  const episodes = [];
  const seenEp = {};

  const flight = decodeNextFlight(html);
  const yearM = flight.match(/"seasonYear":(\d{4})/);
  if (yearM) year = yearM[1];
  const scoreM = flight.match(/"averageScore":(\d{1,3})/);
  if (scoreM) {
    const sc = toInt(scoreM[1], 0);
    if (sc > 0 && sc <= 100) rating = (sc / 10).toFixed(1);
  }

  if (!isMovie && animeId) {
    const token = '"animeId":' + animeId;
    let searchFrom = flight.indexOf(token);
    if (searchFrom < 0) searchFrom = 0;
    const epKey = '"episodes":[';
    let epIdx = flight.indexOf(epKey, searchFrom);
    if (epIdx < 0 && searchFrom > 0) epIdx = flight.indexOf(epKey);

    if (epIdx >= 0) {
      const rawList = extractJsonArrayAfter(flight, epIdx + epKey.length - 1);
      if (Array.isArray(rawList)) {
        for (let i = 0; i < rawList.length; i++) {
          const ep = rawList[i];
          const num = toInt(ep && ep.number, 0);
          if (num <= 0 || seenEp[num]) continue;
          seenEp[num] = true;
          const epUrl = origin + "/episode/" + animeId + "x" + num;
          const epThumb = ep && ep.image ? unwrapImageUrl(ep.image, origin) : poster;
          episodes.push({
            id: "s" + seasonNum + "e" + num,
            season: seasonNum,
            number: num,
            title: ep.title ? ("Episode " + num + " · " + String(ep.title).trim()) : ("Episode " + num),
            url: epUrl,
            thumbnailUrl: epThumb
          });
        }
      }
    }

    if (!episodes.length) {
      const re = /\/episode\/(\d+)x(\d+)/gi;
      let m;
      while ((m = re.exec(html)) !== null) {
        if (m[1] !== animeId) continue;
        const num = toInt(m[2], 0);
        if (num <= 0 || seenEp[num]) continue;
        seenEp[num] = true;
        episodes.push({
          id: "s" + seasonNum + "e" + num,
          season: seasonNum,
          number: num,
          title: "Episode " + num,
          url: origin + "/episode/" + animeId + "x" + num,
          thumbnailUrl: poster
        });
      }
    }
    episodes.sort(function (a, b) { return a.number - b.number; });
  }

  return {
    pageUrl: pageUrl,
    origin: origin,
    animeId: animeId,
    title: title,
    poster: poster,
    synopsis: synopsis,
    year: year,
    rating: rating,
    isMovie: isMovie,
    episodes: episodes
  };
}

async function resolveZypter(embedUrl, label, langs) {
  const m = String(embedUrl).match(/\/video\/([a-zA-Z0-9_-]+)/) || String(embedUrl).match(/\/([a-zA-Z0-9_-]+)\/?$/);
  const dataId = m ? m[1] : "";
  const origin = getOrigin(embedUrl);
  if (!dataId || !origin) return [];

  const apiUrl = origin + "/player/index.php?data=" + encodeURIComponent(dataId) + "&do=getVideo";
  const body = buildQuery({ hash: dataId, r: origin });
  const res = await postHttp(apiUrl, body, embedUrl, {
    "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
    "Origin": origin,
    "X-Requested-With": "XMLHttpRequest"
  });
  const json = res && res.ok ? parseJsonSafe(res.body) : null;
  const streamUrl = json ? (json.securedLink || json.videoSource || "") : "";
  if (!streamUrl || !/^https?:\/\//i.test(streamUrl)) return [];

  return [{
    url: streamUrl,
    quality: "Auto · " + (label || "Multi-Audio HLS"),
    isHls: streamUrl.indexOf(".m3u8") !== -1 || streamUrl.indexOf(".mp4") === -1,
    headers: {
      Referer: origin + "/",
      Origin: origin,
      "User-Agent": DEFAULT_UA
    },
    audioLanguages: langs && langs.length ? langs : ["Hindi", "Multi-Audio"],
    subtitles: [],
    _isDirect: streamUrl.indexOf(".m3u8") === -1
  }];
}

async function resolveAbyssUrl(playerUrl, langHint) {
  const playbackHeaders = {
    "User-Agent": DEFAULT_UA,
    "Accept": "*/*",
    "Referer": "https://playhydrax.com/"
  };
  let slugs = [];
  if (playerUrl.indexOf("player.abyssplayer.com") !== -1) {
    const slug = stripTrailingSlash(playerUrl).split("/").pop() || "";
    if (slug) slugs.push({ name: langHint || "Hindi", slug: slug });
  } else {
    const pageRes = await fetchHttp(playerUrl, "https://watchanimeworld.one/", { Origin: "https://watchanimeworld.one" });
    if (pageRes && pageRes.ok && pageRes.body) {
      const cfgM = pageRes.body.match(/var\s+CONFIG\s*=\s*(\{[\s\S]*?\});/);
      const cfg = cfgM ? parseJsonSafe(cfgM[1]) : null;
      if (cfg && cfg.ready) {
        const langMap = cfg.lang || {};
        for (const code in cfg.ready) {
          if (!Object.prototype.hasOwnProperty.call(cfg.ready, code)) continue;
          const info = langMap[code] || {};
          slugs.push({ name: info.name || langHint || code, slug: cfg.ready[code] });
        }
      }
    }
  }
  if (!slugs.length) return [];

  const cuidRes = await postHttp(
    "https://meatusbyway.cfd/cuid/?f=https%3A%2F%2Fwatchanimeworld.one",
    "{}",
    "https://watchanimeworld.one/",
    { "Content-Type": "application/json", Origin: "https://watchanimeworld.one" }
  );
  const cuidJson = cuidRes && cuidRes.ok ? parseJsonSafe(cuidRes.body) : null;
  const cuidCookie = cuidJson && cuidJson.key ? ("a97fa794a0f9=" + cuidJson.key) : "";

  const out = [];
  await Promise.all(
    slugs.slice(0, 4).map(async function (item) {
      try {
        const pUrl = "https://player.abyssplayer.com/" + item.slug;
        const hdrs = cuidCookie ? { Cookie: cuidCookie } : {};
        const pRes = await fetchHttp(pUrl, "https://watchanimeworld.one/", hdrs);
        if (!pRes || !pRes.ok || !pRes.body) return;
        const dM = pRes.body.match(/const\s+datas\s*=\s*["']([A-Za-z0-9+/=]+)["']/);
        if (!dM) return;

        const decRes = await postHttp(
          "https://enc-dec.app/api/dec-abyss",
          JSON.stringify({ data: dM[1] }),
          "https://enc-dec.app/",
          { "Content-Type": "application/json" }
        );
        const decJson = decRes && decRes.ok ? parseJsonSafe(decRes.body) : null;
        const sources = (decJson && decJson.result && Array.isArray(decJson.result.sources))
          ? decJson.result.sources
          : (decJson && Array.isArray(decJson.sources) ? decJson.sources : []);

        for (let si = 0; si < sources.length; si++) {
          const src = sources[si];
          if (!src || !src.url || src.status === false) continue;
          const srcLang = src.language || src.lang || item.name || "Hindi";
          const q = src.type ? String(src.type) : "HD";
          out.push({
            url: src.url,
            quality: q + " · Abyss (" + srcLang + ")",
            isHls: src.url.indexOf(".m3u8") !== -1,
            headers: playbackHeaders,
            audioLanguages: [srcLang],
            subtitles: [],
            _isDirect: src.url.indexOf(".m3u8") === -1
          });
        }
      } catch (e) {}
    })
  );
  return out;
}

async function resolveFlixCloud(fileCode, audioLabel) {
  const cleanCode = String(fileCode || "").trim();
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(cleanCode)) return [];

  const dataUrl = FLIXCLOUD_BASE + "/d/" + cleanCode + "/__data.json";
  const dataRes = await fetchHttp(dataUrl, FLIXCLOUD_BASE + "/d/" + cleanCode, { Accept: "application/json" });
  const payload = dataRes && dataRes.ok ? parseJsonSafe(dataRes.body) : null;
  if (!payload || !Array.isArray(payload.nodes)) return [];

  let dataNode = null;
  for (let i = 0; i < payload.nodes.length; i++) {
    const n = payload.nodes[i];
    if (n && Array.isArray(n.data) && n.data[0] && typeof n.data[0] === "object" && "video" in n.data[0] && "download" in n.data[0]) {
      dataNode = n;
      break;
    }
  }
  if (!dataNode) return [];

  const arr = dataNode.data;
  const pick = function (ref) { return typeof ref === "number" ? arr[ref] : ref; };
  const root = arr[0];
  const video = pick(root.video) || {};
  const dl = pick(root.download) || {};

  const fileId = String(pick(video.fileId) || "").trim();
  const resolution = String(pick(video.resolution) || "1080p").trim();
  const sizeHuman = String(pick(video.sizeHuman) || "").trim();
  const base = stripTrailingSlash(String(pick(dl.base) || ""));
  const token = String(pick(dl.token) || "").trim();
  if (!fileId || !base || !token) return [];

  const encToken = encodeURIComponent(token);
  const progUrl = base + "/download/" + fileId + "/progress?token=" + encToken;
  const dlUrl = base + "/download/" + fileId + "?token=" + encToken;

  const progRes = await fetchHttp(progUrl, FLIXCLOUD_BASE + "/", {
    Accept: "text/event-stream",
    Origin: FLIXCLOUD_BASE
  });
  if (!progRes || !progRes.ok || String(progRes.body || "").indexOf('"ready"') === -1) {
    return [];
  }

  const headProbe = await fetchHttp(dlUrl, FLIXCLOUD_BASE + "/", {
    Origin: FLIXCLOUD_BASE,
    Range: "bytes=0-0"
  });
  const finalMkv = headProbe && headProbe.url && headProbe.url !== dlUrl && headProbe.url.indexOf(base + "/download/") !== 0
    ? headProbe.url
    : (headProbe && (headProbe.status === 200 || headProbe.status === 206) ? (headProbe.url || dlUrl) : "");

  if (!finalMkv) return [];

  const qMatch = resolution.match(/(2160|1080|720|480|360)/);
  const resTag = qMatch ? (qMatch[1] + "p") : "1080p";
  const qualityParts = [resTag];
  if (sizeHuman) qualityParts.push(sizeHuman);
  qualityParts.push("FlixCloud MKV");

  return [{
    url: finalMkv,
    quality: qualityParts.join(" · "),
    isHls: false,
    headers: { "User-Agent": DEFAULT_UA },
    audioLanguages: audioLabel ? [audioLabel] : ["Dual Audio"],
    subtitles: [],
    _isDirect: true
  }];
}

async function fetchAnimeSaltTypeaheadRaw(query, baseUrl) {
  const apiRes = await fetchHttp(
    baseUrl + "/api/typeahead?" + buildQuery({ q: query }),
    baseUrl + "/",
    { Accept: "application/json, text/plain, */*" }
  );
  const json = apiRes && apiRes.ok ? parseJsonSafe(apiRes.body) : null;
  const results = json && Array.isArray(json.results) ? json.results : [];
  const items = [];
  const seen = {};
  for (let i = 0; i < results.length; i++) {
    const it = results[i];
    if (!it || !it.anilistId || !it.title) continue;
    const isMovie = String(it.format || "").toUpperCase() === "MOVIE";
    const link = baseUrl + (isMovie ? "/movies/" : "/series/") + it.anilistId;
    if (seen[link]) continue;
    seen[link] = true;
    const poster = unwrapImageUrl(it.image || "", baseUrl);
    items.push({
      id: makeItemId(link),
      anilistId: String(it.anilistId),
      title: String(it.title).trim(),
      url: link,
      posterUrl: poster,
      backdropUrl: poster,
      type: isMovie ? "MOVIE" : "SERIES",
      year: "",
      quality: "HD",
      languages: ["Hindi", "Multi-Audio"],
      genres: [],
      rating: "",
      synopsis: ""
    });
  }
  return items;
}

const provider = {
  meta: {
    id: "animesalt",
    name: "AnimeSalt",
    version: "1.0.2",
    baseUrl: DEFAULT_BASE_URL
  },

  async getHome(page) {
    const baseUrl = getBaseUrl();
    const p = Math.max(1, Number(page) || 1);
    if (p > 1) return { sections: [] };

    const targets = [
      { title: "Trending Hindi & Multi-Audio", categoryId: "trending", path: "/browse/trending" },
      { title: "Anime Series", categoryId: "series", path: "/browse/tv" },
      { title: "Anime Movies", categoryId: "movies", path: "/browse/movies" }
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
      const items = dedupeAnimeSeriesCards(parseAnimeSaltCards(res.body, baseUrl));
      if (items.length) {
        sections.push({
          title: targets[i].title,
          categoryId: targets[i].categoryId,
          items: items.slice(0, 20)
        });
      }
    }

    if (!sections.length) {
      throw new Error("Failed to load AnimeSalt home sections");
    }
    return { sections: sections };
  },

  async getCategory(categoryId, page) {
    const baseUrl = getBaseUrl();
    if (Math.max(1, Number(page) || 1) > 1) return { items: [] };
    const key = String(categoryId || "").trim().toLowerCase();
    const path = CATEGORY_PATHS[key] || "/browse/trending";
    const res = await fetchHttp(baseUrl + path, baseUrl + "/");
    return { items: res && res.ok ? dedupeAnimeSeriesCards(parseAnimeSaltCards(res.body, baseUrl)) : [] };
  },

  async search(query, page) {
    const baseUrl = getBaseUrl();
    const q = String(query || "").trim();
    if (!q || Math.max(1, Number(page) || 1) > 1) return { items: [] };

    const apiItems = await fetchAnimeSaltTypeaheadRaw(q, baseUrl);
    if (apiItems.length) {
      return { items: dedupeAnimeSeriesCards(apiItems) };
    }

    const htmlRes = await fetchHttp(baseUrl + "/search?" + buildQuery({ q: q }), baseUrl + "/");
    return { items: htmlRes && htmlRes.ok ? dedupeAnimeSeriesCards(parseAnimeSaltCards(htmlRes.body, baseUrl)) : [] };
  },

  async getDetails(url) {
    const baseUrl = getBaseUrl();
    const initial = await fetchAnimeSaltPageData(url, baseUrl, 1);
    if (!initial) {
      throw new Error("Failed to load AnimeSalt page");
    }

    const parsedSelf = parseAnimeSeasonInfo(initial.title);
    for (let i = 0; i < initial.episodes.length; i++) {
      initial.episodes[i].season = parsedSelf.season;
      initial.episodes[i].id = "s" + parsedSelf.season + "e" + initial.episodes[i].number;
    }

    if (initial.isMovie || parsedSelf.isExtra || !parsedSelf.baseKey) {
      const eps = initial.episodes.length ? initial.episodes : [{
        id: "s1e1",
        season: 1,
        number: 1,
        title: initial.isMovie ? initial.title : "Episode 1",
        url: initial.pageUrl,
        thumbnailUrl: initial.poster
      }];
      return {
        item: {
          id: makeItemId(initial.pageUrl),
          title: initial.title,
          url: initial.pageUrl,
          posterUrl: initial.poster,
          backdropUrl: initial.poster,
          type: initial.isMovie ? "MOVIE" : "SERIES",
          year: initial.year,
          quality: "HD",
          languages: ["Hindi", "Multi-Audio"],
          genres: [],
          rating: initial.rating,
          synopsis: initial.synopsis
        },
        episodes: eps
      };
    }

    // Discover sibling seasons via fast typeahead JSON API
    const candidates = [{
      animeId: initial.animeId,
      url: initial.pageUrl,
      season: parsedSelf.season,
      part: parsedSelf.part,
      loaded: initial
    }];
    const seenIds = {};
    if (initial.animeId) seenIds[initial.animeId] = true;

    try {
      const siblings = await fetchAnimeSaltTypeaheadRaw(parsedSelf.cleanBaseTitle, initial.origin);
      for (let i = 0; i < siblings.length; i++) {
        const s = siblings[i];
        if (s.type !== "SERIES" || !s.anilistId || seenIds[s.anilistId]) continue;
        const si = parseAnimeSeasonInfo(s.title);
        if (si.isExtra || si.baseKey !== parsedSelf.baseKey) continue;
        seenIds[s.anilistId] = true;
        candidates.push({
          animeId: s.anilistId,
          url: s.url,
          season: si.season,
          part: si.part,
          loaded: null
        });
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
          cand.loaded = await fetchAnimeSaltPageData(cand.url, initial.origin, cand.season);
        } catch (e) {}
      })
    );

    const mergedEpisodes = [];
    const seasonEpMax = {};
    let primaryMeta = initial;

    for (let i = 0; i < capped.length; i++) {
      const cand = capped[i];
      const data = cand.loaded;
      if (!data || !data.episodes || !data.episodes.length) continue;
      if (cand.season === 1 && cand.part === 1) {
        primaryMeta = data;
      }
      const sNum = cand.season;
      const offset = seasonEpMax[sNum] || 0;
      let maxInPart = offset;

      for (let j = 0; j < data.episodes.length; j++) {
        const ep = data.episodes[j];
        const finalNum = offset > 0 ? (offset + j + 1) : ep.number;
        if (finalNum > maxInPart) maxInPart = finalNum;
        mergedEpisodes.push({
          id: "s" + sNum + "e" + finalNum,
          season: sNum,
          number: finalNum,
          title: ep.title,
          url: ep.url,
          thumbnailUrl: ep.thumbnailUrl || data.poster || primaryMeta.poster
        });
      }
      seasonEpMax[sNum] = maxInPart;
    }

    if (!mergedEpisodes.length) {
      mergedEpisodes.push({
        id: "s" + parsedSelf.season + "e1",
        season: parsedSelf.season,
        number: 1,
        title: "Episode 1",
        url: initial.pageUrl,
        thumbnailUrl: initial.poster
      });
    }

    return {
      item: {
        id: makeItemId(primaryMeta.pageUrl),
        title: parsedSelf.cleanBaseTitle,
        url: primaryMeta.pageUrl,
        posterUrl: primaryMeta.poster || initial.poster,
        backdropUrl: primaryMeta.poster || initial.poster,
        type: "SERIES",
        year: primaryMeta.year || initial.year,
        quality: "HD",
        languages: ["Hindi", "Multi-Audio"],
        genres: [],
        rating: primaryMeta.rating || initial.rating,
        synopsis: primaryMeta.synopsis || initial.synopsis
      },
      episodes: mergedEpisodes
    };
  },

  async getStreams(url, opts) {
    const baseUrl = getBaseUrl();
    const pageUrl = resolveAbsUrl(baseUrl, url);
    const origin = getOrigin(pageUrl) || baseUrl;
    const isDownload = Boolean(opts && opts.isDownload);

    let animeId = "";
    let epNum = 1;
    const epM = pageUrl.match(/\/episode\/(\d+)x(\d+)/i);
    const movM = pageUrl.match(/\/movies?\/(\d+)/i);
    if (epM) {
      animeId = epM[1];
      epNum = toInt(epM[2], 1);
    } else if (movM) {
      animeId = movM[1];
      epNum = 1;
    }

    let servers = [];
    if (animeId) {
      const apiRes = await fetchHttp(
        origin + "/api/servers?" + buildQuery({ id: animeId, ep: epNum }),
        origin + "/",
        { Accept: "application/json, text/plain, */*" }
      );
      const apiJson = apiRes && apiRes.ok ? parseJsonSafe(apiRes.body) : null;
      if (apiJson && Array.isArray(apiJson.servers)) {
        servers = apiJson.servers;
      }
    }

    if (!servers.length) {
      const pageRes = await fetchHttp(pageUrl, origin + "/");
      if (pageRes && pageRes.ok && pageRes.body) {
        const flight = decodeNextFlight(pageRes.body);
        const markers = ['"initialStreamServers":[', '"fallbackServers":['];
        for (let i = 0; i < markers.length; i++) {
          const idx = flight.indexOf(markers[i]);
          if (idx >= 0) {
            const arr = extractJsonArrayAfter(flight, idx + markers[i].length - 1);
            if (Array.isArray(arr) && arr.length) {
              servers = arr;
              break;
            }
          }
        }
      }
    }

    if (!servers.length) return { streams: [] };

    const flixCodes = {};
    const tasks = [];

    function queueCandidate(candidateUrl, label, langs) {
      const u = String(candidateUrl || "").trim();
      if (!u) return;
      if (/zephyrix\.org|zephyr|ravok\.buzz|ravok/i.test(u)) {
        tasks.push(resolveZypter(u, label, langs));
      } else if (u.indexOf("player.php?data=") !== -1) {
        const dataB64 = getQueryParam(u, "data");
        const decoded = parseJsonSafe(bytesToUtf8(b64DecodeBytes(dataB64)));
        if (Array.isArray(decoded)) {
          for (let di = 0; di < decoded.length; di++) {
            const item = decoded[di];
            if (item && item.link) {
              tasks.push(resolveAbyssUrl(String(item.link), String(item.language || "")));
            }
          }
        }
      } else if (/abyssplayer|abysssplayer|dub-player/i.test(u)) {
        tasks.push(resolveAbyssUrl(u, langs && langs[0] ? langs[0] : ""));
      }
    }

    for (let i = 0; i < servers.length; i++) {
      const s = servers[i] || {};
      const u = String(s.url || "").trim();
      const fm = u.match(/flixcloud\.cc\/(?:e|d)\/([A-Za-z0-9_-]+)/i);
      if (fm && fm[1]) {
        const code = fm[1];
        if (!flixCodes[code]) flixCodes[code] = [];
        const t = String(s.type || "").toLowerCase();
        if (t && flixCodes[code].indexOf(t) === -1) flixCodes[code].push(t);
        continue;
      }

      const langs = Array.isArray(s.languages)
        ? s.languages.filter(function (x) { return typeof x === "string" && x.trim(); })
        : [];
      const baseLabel = String(s.server || "Multi-Audio").trim();

      if (Array.isArray(s.tracks) && s.tracks.length) {
        for (let ti = 0; ti < s.tracks.length; ti++) {
          const tr = s.tracks[ti];
          if (!tr || !tr.link) continue;
          const l = tr.language ? [String(tr.language).trim()] : langs;
          queueCandidate(tr.link, tr.language ? (baseLabel + " (" + tr.language + ")") : baseLabel, l);
        }
        continue;
      }
      queueCandidate(u, baseLabel, langs);
    }

    for (const code in flixCodes) {
      if (!Object.prototype.hasOwnProperty.call(flixCodes, code)) continue;
      const types = flixCodes[code];
      const audioLabel = types.indexOf("sub") !== -1 && types.indexOf("dub") !== -1
        ? "Dual Audio"
        : (types.indexOf("dub") !== -1 ? "Dub" : (types.indexOf("sub") !== -1 ? "Sub" : "Multi-Audio"));
      tasks.push(resolveFlixCloud(code, audioLabel));
    }

    const settled = await Promise.all(
      tasks.map(function (p) {
        return p.catch(function () { return []; });
      })
    );

    const collected = [];
    const seen = {};
    for (let i = 0; i < settled.length; i++) {
      const list = settled[i] || [];
      for (let j = 0; j < list.length; j++) {
        const st = list[j];
        if (!st || !st.url || seen[st.url]) continue;
        seen[st.url] = true;
        collected.push(st);
      }
    }

    collected.sort(function (a, b) {
      if (isDownload) return (b._isDirect ? 1 : 0) - (a._isDirect ? 1 : 0);
      return (a._isDirect ? 1 : 0) - (b._isDirect ? 1 : 0);
    });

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
