/**
 * GalxPlay Video Provider: Bingr (Zero-CF Direct 1080p HLS Movies & TV Series)
 * Source: https://bingr.st
 */

const DEFAULT_BASE_URL = "https://bingr.st";
const API_BASE_URL = "https://api.bingr.st";
const DEFAULT_ICON_URL = "https://bingr.st/apple-touch-icon.png";
const DEFAULT_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

function stripTrailingSlash(url) {
  return String(url || "").trim().replace(/\/+$/, "");
}

function getBaseUrl() {
  try {
    if (typeof BASE_URL_OVERRIDE === "string" && BASE_URL_OVERRIDE.trim()) {
      return stripTrailingSlash(BASE_URL_OVERRIDE);
    }
  } catch (e) {}
  return DEFAULT_BASE_URL;
}

function parseHostResponse(raw, fallbackUrl) {
  if (!raw) return { status: 0, ok: false, url: fallbackUrl || "", body: "", headers: {} };
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw) || { status: 0, ok: false, url: fallbackUrl || "", body: "", headers: {} };
    } catch (e) {
      return { status: 0, ok: false, url: fallbackUrl || "", body: raw, headers: {} };
    }
  }
  return raw;
}

async function fetchText(url, extraHeaders) {
  const headers = {
    "User-Agent": DEFAULT_UA,
    Accept: "application/json, text/html, */*;q=0.8"
  };
  if (extraHeaders) {
    const keys = Object.keys(extraHeaders);
    for (let i = 0; i < keys.length; i++) headers[keys[i]] = extraHeaders[keys[i]];
  }
  const raw = await host.httpGet(url, JSON.stringify(headers));
  const res = parseHostResponse(raw, url);
  return {
    status: Number(res && res.status) || 0,
    ok: Boolean(res && res.ok),
    body: res && res.body ? String(res.body) : ""
  };
}

async function fetchJson(url, referer) {
  const res = await fetchText(url, {
    Accept: "application/json, text/plain, */*",
    Referer: referer || DEFAULT_BASE_URL + "/"
  });
  if (!res.body) return null;
  try {
    return JSON.parse(res.body);
  } catch (e) {
    return null;
  }
}

function extractRscPayload(html) {
  const str = String(html || "");
  const parts = [];
  const re = /self\.__next_f\.push\(\[\d+,"((?:[^"\\]|\\.)*)"\]\)/g;
  let m;
  while ((m = re.exec(str)) !== null) {
    try {
      parts.push(JSON.parse('"' + m[1] + '"'));
    } catch (e) {
      parts.push(m[1].replace(/\\"/g, '"').replace(/\\\\/g, "\\"));
    }
  }
  return parts.join("\n");
}

function extractBalanced(str, startIdx, openCh, closeCh) {
  if (startIdx < 0 || startIdx >= str.length || str.charAt(startIdx) !== openCh) return "";
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = startIdx; i < str.length; i++) {
    const ch = str.charAt(i);
    if (inStr) {
      if (esc) {
        esc = false;
      } else if (ch === "\\") {
        esc = true;
      } else if (ch === '"') {
        inStr = false;
      }
      continue;
    }
    if (ch === '"') {
      inStr = true;
    } else if (ch === openCh) {
      depth++;
    } else if (ch === closeCh) {
      depth--;
      if (depth === 0) return str.slice(startIdx, i + 1);
    }
  }
  return "";
}

function decodeTitle(str) {
  return String(str || "")
    .replace(/\\u0026/gi, "&")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function mapMediaObj(obj, base) {
  if (!obj || !obj.id) return null;
  if (obj.adult === true) return null;
  const mediaType = String(obj.type || "").toLowerCase() === "tv" ? "tv" : "movie";
  const idStr = String(obj.id);
  const title = decodeTitle(obj.title || obj.name || "");
  if (!title) return null;

  const yearMatch = String(obj.year || obj.release_date || obj.first_air_date || "").match(/(\d{4})/);
  const ratingNum = typeof obj.rating === "number" ? Math.round(obj.rating * 10) / 10 : undefined;

  const item = {
    id: mediaType + "_" + idStr,
    title: title,
    url: base + "/" + mediaType + "/" + idStr,
    posterUrl: String(obj.poster || "").trim(),
    backdropUrl: String(obj.backdrop || obj.logo_backdrop || "").trim(),
    type: mediaType === "tv" ? "SERIES" : "MOVIE",
    quality: "1080p"
  };
  if (yearMatch) item.year = parseInt(yearMatch[1], 10);
  if (ratingNum && ratingNum > 0) item.rating = ratingNum;
  if (obj.overview) item.synopsis = decodeTitle(obj.overview);
  return item;
}

function extractSheetItems(slice, base) {
  const items = [];
  const seen = {};
  const needle = '"sheetItem":{';
  let pos = 0;
  while (true) {
    const idx = slice.indexOf(needle, pos);
    if (idx === -1) break;
    const objStart = idx + '"sheetItem":'.length;
    const rawObj = extractBalanced(slice, objStart, "{", "}");
    pos = objStart + (rawObj ? rawObj.length : 1);
    if (!rawObj) continue;
    try {
      const parsed = JSON.parse(rawObj);
      const mapped = mapMediaObj(parsed, base);
      if (mapped && mapped.posterUrl && !seen[mapped.id]) {
        seen[mapped.id] = true;
        items.push(mapped);
      }
    } catch (e) {}
  }
  return items;
}

function extractSectionsFromRsc(rsc, base) {
  const sections = [];
  const markers = [];
  const re = /"href":"\/category\/([^"]+)"/g;
  let m;
  while ((m = re.exec(rsc)) !== null) {
    let label = m[1];
    try {
      label = decodeURIComponent(label);
    } catch (e) {}
    markers.push({ title: decodeTitle(label), index: m.index });
  }

  for (let i = 0; i < markers.length; i++) {
    const start = markers[i].index;
    const end = i + 1 < markers.length ? markers[i + 1].index : rsc.length;
    const items = extractSheetItems(rsc.slice(start, end), base);
    if (items.length > 0) {
      sections.push({
        title: markers[i].title,
        categoryId: "cat:" + markers[i].title,
        items: items
      });
    }
  }

  if (sections.length === 0) {
    const fallbackItems = extractSheetItems(rsc, base);
    if (fallbackItems.length > 0) {
      sections.push({
        title: "Featured",
        categoryId: "cat:Featured",
        items: fallbackItems
      });
    }
  }
  return sections;
}

async function fetchAllCatalogSections(base) {
  const pages = await Promise.all([
    fetchText(base + "/", { Referer: base + "/" }),
    fetchText(base + "/movies", { Referer: base + "/" }),
    fetchText(base + "/tv", { Referer: base + "/" })
  ]);

  const sections = [];
  const seenCat = {};
  for (let i = 0; i < pages.length; i++) {
    if (!pages[i] || !pages[i].body) continue;
    const rsc = extractRscPayload(pages[i].body);
    const pageSecs = extractSectionsFromRsc(rsc, base);
    for (let j = 0; j < pageSecs.length; j++) {
      const sec = pageSecs[j];
      const key = sec.title.toLowerCase();
      if (seenCat[key]) continue;
      seenCat[key] = true;
      sections.push(sec);
    }
  }
  return sections;
}

function parseMediaRoute(rawUrl) {
  const s = String(rawUrl || "").trim();
  let m = s.match(/\/watch\/tv\/(\d+)\/(\d+)\/(\d+)/i);
  if (m) return { type: "tv", id: m[1], season: parseInt(m[2], 10) || 1, episode: parseInt(m[3], 10) || 1 };
  m = s.match(/\/watch\/movie\/(\d+)/i);
  if (m) return { type: "movie", id: m[1], season: 0, episode: 0 };
  m = s.match(/\/tv\/(\d+)/i);
  if (m) return { type: "tv", id: m[1], season: 1, episode: 1 };
  m = s.match(/\/movie\/(\d+)/i);
  if (m) return { type: "movie", id: m[1], season: 0, episode: 0 };
  return null;
}

function findObjectById(rsc, numericId) {
  const re = new RegExp('"id":\\s*' + numericId + '(?=[,}])', "g");
  let best = null;
  let m;
  while ((m = re.exec(rsc)) !== null) {
    // Walk backwards to nearest opening brace of this object
    let start = m.index;
    while (start > 0 && rsc.charAt(start) !== "{") start--;
    const raw = extractBalanced(rsc, start, "{", "}");
    if (!raw) continue;
    try {
      const obj = JSON.parse(raw);
      if (String(obj.id) !== String(numericId)) continue;
      if (!best || (obj.overview && !best.overview) || (obj.poster && !best.poster)) {
        best = obj;
      }
      if (best && best.title && best.poster && best.overview) break;
    } catch (e) {}
  }
  return best;
}

function parseMasterMetadata(m3u8Text) {
  const text = String(m3u8Text || "");
  const audioLanguages = [];
  const seenAud = {};
  const audRe = /#EXT-X-MEDIA:[^\n]*TYPE=AUDIO[^\n]*/gi;
  let am;
  while ((am = audRe.exec(text)) !== null) {
    const line = am[0];
    const nameM = line.match(/NAME="([^"]+)"/i);
    const langM = line.match(/LANGUAGE="([^"]+)"/i);
    const label = decodeTitle((nameM && nameM[1]) || (langM && langM[1]) || "");
    if (label && !seenAud[label.toLowerCase()]) {
      seenAud[label.toLowerCase()] = true;
      audioLanguages.push(label);
    }
  }

  let maxH = 0;
  const resRe = /RESOLUTION=\d+x(\d+)/gi;
  let rm;
  while ((rm = resRe.exec(text)) !== null) {
    const h = parseInt(rm[1], 10) || 0;
    if (h > maxH) maxH = h;
  }

  let quality = "HLS Auto";
  if (maxH >= 2160) quality = "4K HLS";
  else if (maxH >= 1080) quality = "1080p HLS";
  else if (maxH >= 720) quality = "720p HLS";
  else if (maxH >= 480) quality = "480p HLS";

  return {
    quality: quality,
    audioLanguages: audioLanguages.length > 0 ? audioLanguages : ["English"]
  };
}

const provider = {
  meta: {
    id: "bingr",
    name: "Bingr",
    version: "1.0.0",
    baseUrl: DEFAULT_BASE_URL,
    iconUrl: DEFAULT_ICON_URL,
    nsfw: false,
    posterStyle: "portrait"
  },

  async getHome(page) {
    const base = getBaseUrl();
    const sections = await fetchAllCatalogSections(base);
    if (!sections.length) {
      throw new Error("Failed to load Bingr home sections");
    }
    return { sections: sections };
  },

  async getCategory(categoryId, page) {
    const base = getBaseUrl();
    const key = String(categoryId || "").trim();
    const cleanName = key.indexOf("cat:") === 0 ? key.slice(4) : key;
    const sections = await fetchAllCatalogSections(base);

    for (let i = 0; i < sections.length; i++) {
      if (sections[i].title.toLowerCase() === cleanName.toLowerCase()) {
        return { items: sections[i].items, hasNextPage: false };
      }
    }

    if (cleanName) {
      return await provider.search(cleanName, page);
    }
    return {
      items: sections.length ? sections[0].items : [],
      hasNextPage: false
    };
  },

  async search(query, page) {
    const base = getBaseUrl();
    const q = String(query || "").trim();
    const p = Math.max(1, Number(page) || 1);
    if (!q) return { items: [], hasNextPage: false };

    const data = await fetchJson(
      API_BASE_URL + "/api/search?q=" + encodeURIComponent(q) + "&page=" + p,
      base + "/"
    );
    const raw = data && Array.isArray(data.results) ? data.results : [];
    const items = [];
    const seen = {};
    for (let i = 0; i < raw.length; i++) {
      const mapped = mapMediaObj(raw[i], base);
      if (mapped && !seen[mapped.id]) {
        seen[mapped.id] = true;
        items.push(mapped);
      }
    }
    const hasNext = Boolean(
      data && data.page && data.total_pages && Number(data.page) < Number(data.total_pages)
    );
    return { items: items, hasNextPage: hasNext };
  },

  async getDetails(mediaUrl) {
    const base = getBaseUrl();
    const route = parseMediaRoute(mediaUrl);
    if (!route) throw new Error("Invalid Bingr media URL: " + mediaUrl);

    const detailUrl = base + "/" + route.type + "/" + route.id;
    const res = await fetchText(detailUrl, { Referer: base + "/" });
    const rsc = extractRscPayload(res.body);

    const obj = findObjectById(rsc, route.id) || {};
    const titleTagM = res.body.match(/<title[^>]*>([^<]+)<\/title>/i);
    const fallbackTitle = titleTagM
      ? decodeTitle(titleTagM[1].replace(/\(\d{4}\).*$/, "").replace(/·\s*Bingr.*$/i, ""))
      : "Unknown Title";

    const title = decodeTitle(obj.title || obj.name || fallbackTitle);
    const posterUrl = String(obj.poster || "").trim();
    const backdropUrl = String(obj.backdrop || obj.logo_backdrop || "").trim();
    const synopsis = decodeTitle(obj.overview || "");
    const yearMatch = String(obj.year || obj.release_date || obj.first_air_date || "").match(/(\d{4})/);
    const ratingNum = typeof obj.rating === "number" ? Math.round(obj.rating * 10) / 10 : undefined;

    let genres = [];
    const gIdx = rsc.indexOf('"genres":[');
    if (gIdx !== -1) {
      const gRaw = extractBalanced(rsc, gIdx + '"genres":'.length, "[", "]");
      try {
        const gArr = JSON.parse(gRaw);
        if (Array.isArray(gArr)) {
          genres = gArr
            .map(function (g) { return decodeTitle(typeof g === "string" ? g : (g && g.name)); })
            .filter(Boolean)
            .slice(0, 10);
        }
      } catch (e) {}
    }

    const episodes = [];
    if (route.type === "tv") {
      const sIdx = rsc.indexOf('"seasons":[');
      if (sIdx !== -1) {
        const sRaw = extractBalanced(rsc, sIdx + '"seasons":'.length, "[", "]");
        try {
          const seasons = JSON.parse(sRaw);
          if (Array.isArray(seasons)) {
            const regular = seasons.filter(function (s) { return s && Number(s.season) > 0 && Number(s.episodes) > 0; });
            const chosen = regular.length > 0 ? regular : seasons.filter(function (s) { return s && Number(s.episodes) > 0; });
            for (let i = 0; i < chosen.length; i++) {
              const sObj = chosen[i];
              const sNum = Number(sObj.season) || 1;
              const epCount = Math.min(200, Number(sObj.episodes) || 0);
              const thumb = String(sObj.poster || backdropUrl || posterUrl || "").trim();
              for (let ep = 1; ep <= epCount; ep++) {
                episodes.push({
                  id: "tv_" + route.id + "_s" + sNum + "e" + ep,
                  season: sNum,
                  number: ep,
                  title: "Episode " + ep,
                  url: base + "/watch/tv/" + route.id + "/" + sNum + "/" + ep,
                  thumbnailUrl: thumb
                });
              }
            }
          }
        } catch (e) {}
      }
    }

    const isSeries = route.type === "tv";
    const item = {
      id: route.type + "_" + route.id,
      title: title,
      url: isSeries ? detailUrl : base + "/watch/movie/" + route.id,
      posterUrl: posterUrl,
      backdropUrl: backdropUrl,
      type: isSeries ? "SERIES" : "MOVIE",
      quality: "1080p",
      genres: genres,
      synopsis: synopsis
    };
    if (yearMatch) item.year = parseInt(yearMatch[1], 10);
    if (ratingNum && ratingNum > 0) item.rating = ratingNum;

    return {
      item: item,
      episodes: episodes
    };
  },

  async getStreams(url) {
    const base = getBaseUrl();
    const route = parseMediaRoute(url);
    if (!route) return { streams: [] };

    const watchUrl = route.type === "tv"
      ? base + "/watch/tv/" + route.id + "/" + (route.season || 1) + "/" + (route.episode || 1)
      : base + "/watch/movie/" + route.id;

    const res = await fetchText(watchUrl, { Referer: base + "/" });
    const rawHtml = String(res.body || "").replace(/\\\//g, "/");
    const found = rawHtml.match(/https?:\/\/[^"'\s<>\\]+\.m3u8(?:\?[^"'\s<>\\]*)?/gi) || [];

    const unique = [];
    const seen = {};
    for (let i = 0; i < found.length; i++) {
      const u = found[i].trim();
      if (!u || seen[u]) continue;
      seen[u] = true;
      unique.push(u);
    }

    // Prefer master.m3u8 URLs first
    unique.sort(function (a, b) {
      const am = /master\.m3u8/i.test(a) ? 0 : 1;
      const bm = /master\.m3u8/i.test(b) ? 0 : 1;
      return am - bm;
    });

    const playHeaders = {
      Referer: base + "/",
      Origin: base,
      "User-Agent": DEFAULT_UA
    };

    const streams = [];
    for (let i = 0; i < unique.length && i < 3; i++) {
      const streamUrl = unique[i];
      let metaInfo = { quality: "1080p HLS", audioLanguages: ["English"] };
      try {
        const pl = await fetchText(streamUrl, playHeaders);
        if (pl.status === 200 && pl.body.indexOf("#EXTM3U") !== -1) {
          metaInfo = parseMasterMetadata(pl.body);
        } else if (pl.status >= 400) {
          continue;
        }
      } catch (e) {}

      streams.push({
        url: streamUrl,
        quality: metaInfo.quality,
        isHls: true,
        headers: playHeaders,
        audioLanguages: metaInfo.audioLanguages,
        subtitles: []
      });
    }

    return { streams: streams };
  }
};
