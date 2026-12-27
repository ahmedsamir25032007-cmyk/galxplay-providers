const DEFAULT_BASE_URL = "https://anidream.to";
const FLIXCLOUD_BASE = "https://flixcloud.cc";
const DEFAULT_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

const SERVER_FNS = {
  HOME: "03002968e86885bf64557e9fb459d6bb0d98fea020c558136eb9de8f45bb88ea",
  RELEASES: "16f5ac63d067ae5829f4620e30502fcc0843ef786cf98a644531ccf5f1aac149",
  BROWSE: "106b82f7a2b5783e3a3aed32e330e18e28a5006cded7804c38ebc41464230772",
  INFO: "505b30ac55cdb92c6321f682548d2934b45f693f37b62f9b91007a836ebda9f9",
  EPISODES_SLICE: "641378050d61f7781aab61adc35ba48ff1b8c52145236edbf9176fbe14099e4a",
  PLAYBACK: "5ebed94ee2be52c6280fe2b832298a7f8a78c1dc67d7f28b42231743b2ebde1a"
};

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

function makeItemId(url) {
  return String(url || "").replace(/^https?:\/\/[^\/]+/, "").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64) || "item";
}

function cleanSynopsis(raw) {
  if (typeof raw !== "string" || !raw) return "";
  return raw
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?[^>]+>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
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

// Pure JS Seroval codec (QuickJS-safe)
function serializeSerovalString(str) {
  let out = "";
  let last = 0;
  for (let i = 0; i < str.length; i++) {
    let esc = "";
    switch (str.charCodeAt(i)) {
      case 34: esc = '\\"'; break;
      case 92: esc = "\\\\"; break;
      case 10: esc = "\\n"; break;
      case 13: esc = "\\r"; break;
      case 8: esc = "\\b"; break;
      case 9: esc = "\\t"; break;
      case 12: esc = "\\f"; break;
      case 60: esc = "\\x3C"; break;
      case 8232: esc = "\\u2028"; break;
      case 8233: esc = "\\u2029"; break;
    }
    if (esc) {
      out += str.slice(last, i) + esc;
      last = i + 1;
    }
  }
  return last === 0 ? str : out + str.slice(last);
}

function deserializeSerovalString(str) {
  let idx = str.indexOf("\\");
  if (idx === -1) return str;
  let out = "";
  let last = 0;
  const max = str.length - 1;
  while (idx !== -1 && idx < max) {
    let ch = null;
    let step = 2;
    switch (str.charCodeAt(idx + 1)) {
      case 92: ch = "\\"; break;
      case 34: ch = '"'; break;
      case 110: ch = "\n"; break;
      case 114: ch = "\r"; break;
      case 98: ch = "\b"; break;
      case 116: ch = "\t"; break;
      case 102: ch = "\f"; break;
      case 120:
        if (str.slice(idx + 2, idx + 4) === "3C") { ch = "<"; step = 4; }
        break;
      case 117:
        if (str.slice(idx + 2, idx + 6) === "2028") { ch = "\u2028"; step = 6; }
        else if (str.slice(idx + 2, idx + 6) === "2029") { ch = "\u2029"; step = 6; }
        break;
    }
    if (ch !== null) {
      out += str.slice(last, idx) + ch;
      last = idx + step;
      idx = str.indexOf("\\", last);
    } else {
      idx = str.indexOf("\\", idx + 1);
    }
  }
  return out + str.slice(last);
}

function encodeSeroval(value) {
  let nextId = 0;
  function serialize(val) {
    if (val === null) return { t: 2, s: 0 };
    if (val === undefined) return { t: 2, s: 1 };
    if (val === true) return { t: 2, s: 2 };
    if (val === false) return { t: 2, s: 3 };
    if (typeof val === "number") {
      if (isNaN(val)) return { t: 2, s: 4 };
      if (val === Infinity) return { t: 2, s: 5 };
      if (val === -Infinity) return { t: 2, s: 6 };
      return { t: 0, s: val };
    }
    if (typeof val === "string") return { t: 1, s: serializeSerovalString(val) };
    if (Array.isArray(val)) {
      const id = nextId++;
      return { t: 9, i: id, a: val.map(serialize) };
    }
    if (typeof val === "object") {
      const id = nextId++;
      const keys = [];
      const values = [];
      for (const k in val) {
        if (!Object.prototype.hasOwnProperty.call(val, k) || val[k] === undefined) continue;
        keys.push(serializeSerovalString(k));
        values.push(serialize(val[k]));
      }
      return { t: 10, i: id, p: { k: keys, v: values } };
    }
    return { t: 2, s: 1 };
  }
  return JSON.stringify({ t: serialize(value), f: 127, m: [] });
}

function decodeSeroval(payload) {
  const refs = {};
  function deserialize(node) {
    if (!node || typeof node !== "object") return node;
    switch (node.t) {
      case 0: return node.s;
      case 1: return typeof node.s === "string" ? deserializeSerovalString(node.s) : node.s;
      case 2:
        if (node.s === 0) return null;
        if (node.s === 2) return true;
        if (node.s === 3) return false;
        return undefined;
      case 4: return refs[node.i];
      case 5: {
        const d = node.s;
        if (node.i !== undefined) refs[node.i] = d;
        return d;
      }
      case 7:
      case 9: {
        const arr = [];
        if (node.i !== undefined) refs[node.i] = arr;
        const list = node.a || [];
        for (let i = 0; i < list.length; i++) arr.push(deserialize(list[i]));
        return arr;
      }
      case 10:
      case 11: {
        const obj = {};
        if (node.i !== undefined) refs[node.i] = obj;
        const ks = (node.p && node.p.k) || [];
        const vs = (node.p && node.p.v) || [];
        for (let i = 0; i < ks.length; i++) {
          const key = typeof ks[i] === "string" ? deserializeSerovalString(ks[i]) : ks[i];
          obj[key] = deserialize(vs[i]);
        }
        return obj;
      }
      case 25: {
        const err = {};
        if (node.i !== undefined) refs[node.i] = err;
        if (node.s && typeof node.s === "object") {
          for (const k in node.s) {
            if (Object.prototype.hasOwnProperty.call(node.s, k)) err[k] = deserialize(node.s[k]);
          }
        }
        return err;
      }
      default: return undefined;
    }
  }
  const root = payload && typeof payload === "object" && payload.t && typeof payload.t === "object"
    ? payload.t
    : payload;
  return deserialize(root);
}

async function fetchHttp(url, referer, extraHeaders) {
  const headers = {
    "User-Agent": DEFAULT_UA,
    "Accept": "application/json, text/html, */*",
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
  return parseJsonSafe(raw) || { status: 0, ok: false, url: url, body: "", headers: {} };
}

async function callServerFn(fnHash, data, baseUrl, referer) {
  const payload = encodeSeroval({ data: data });
  const url = baseUrl + "/_serverFn/" + fnHash + "?payload=" + encodeURIComponent(payload);
  const res = await fetchHttp(url, referer || (baseUrl + "/"), {
    Origin: baseUrl,
    "x-tsr-serverFn": "true",
    Accept: "application/json"
  });
  if (!res || !res.ok || !res.body) {
    throw new Error("AniDream HTTP " + (res ? res.status : 0));
  }
  const raw = parseJsonSafe(res.body);
  if (!raw) throw new Error("AniDream invalid JSON");
  const decoded = decodeSeroval(raw);
  if (decoded && decoded.error) {
    throw new Error(typeof decoded.error === "string" ? decoded.error : (decoded.error.message || "Server error"));
  }
  return decoded && typeof decoded === "object" && "result" in decoded ? decoded.result : decoded;
}

function extractTitle(titleObj) {
  if (!titleObj) return "";
  if (typeof titleObj === "string") return titleObj.trim();
  return String(titleObj.english || titleObj.romaji || titleObj.native || "").trim();
}

function extractPoster(media) {
  const c = media && media.cover_image;
  return (c && (c.large || c.medium || c.small)) || (media && (media.banner_image || media.backdrop_image)) || "";
}

function extractBackdrop(media) {
  return (media && (media.backdrop_image || media.banner_image)) || extractPoster(media) || "";
}

function parseAnimeId(link) {
  const raw = String(link || "").trim();
  if (/^\d+$/.test(raw)) return toInt(raw, 0);
  const m = raw.match(/\/anime\/(\d+)/i) || raw.match(/[?&]id=(\d+)/i) || raw.match(/(\d+)(?:[/?#].*)?$/);
  return m ? toInt(m[1], 0) : 0;
}

function mapMediaToCards(list, baseUrl) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = {};
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    const media = (item && item.card) || item;
    const id = toInt((item && item.animeId) || (media && media.id), 0);
    if (id <= 0 || seen[id]) continue;
    const title = extractTitle(media && media.title);
    const poster = extractPoster(media);
    if (!title) continue;
    seen[id] = true;
    const link = baseUrl + "/anime/" + id;
    const isMovie = String((media && media.format) || "").toUpperCase() === "MOVIE";
    const score = media && typeof media.average_score === "number" && media.average_score > 0
      ? (media.average_score / 10).toFixed(1)
      : "";
    out.push({
      id: makeItemId(link),
      animeId: id,
      title: title,
      url: link,
      posterUrl: poster,
      backdropUrl: extractBackdrop(media),
      type: isMovie ? "MOVIE" : "SERIES",
      year: media && media.season_year ? String(media.season_year) : "",
      quality: "HD",
      languages: ["Japanese", "English"],
      genres: Array.isArray(media && media.genres) ? media.genres : [],
      rating: score,
      synopsis: ""
    });
  }
  return out;
}

async function fetchAllEpisodesForId(animeId, baseUrl) {
  const referer = baseUrl + "/anime/" + animeId;
  const first = await callServerFn(SERVER_FNS.EPISODES_SLICE, {
    id: animeId, kind: "all", query: "", sort: "asc", offset: 0, limit: 100, at: null
  }, baseUrl, referer);
  const firstRows = (first && Array.isArray(first.rows)) ? first.rows : [];
  if (!firstRows.length) return [];

  const total = toInt(first && first.total, firstRows.length);
  const byNum = {};
  const list = [];
  function addRows(rows) {
    for (let i = 0; i < rows.length; i++) {
      const ep = rows[i];
      if (!ep || typeof ep.number !== "number" || byNum[ep.number]) continue;
      byNum[ep.number] = true;
      list.push(ep);
    }
  }
  addRows(firstRows);

  if (firstRows.length >= 100 && total > firstRows.length) {
    const offsets = [];
    for (let off = 100; off < Math.min(total, 1200); off += 100) offsets.push(off);
    const pages = await Promise.all(
      offsets.map(function (off) {
        return callServerFn(SERVER_FNS.EPISODES_SLICE, {
          id: animeId, kind: "all", query: "", sort: "asc", offset: off, limit: 100, at: null
        }, baseUrl, referer).catch(function () { return null; });
      })
    );
    for (let i = 0; i < pages.length; i++) {
      if (pages[i] && Array.isArray(pages[i].rows)) addRows(pages[i].rows);
    }
  }
  list.sort(function (a, b) { return a.number - b.number; });
  return list;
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
  if (!progRes || !progRes.ok || String(progRes.body || "").indexOf('"ready"') === -1) return [];

  const probe = await fetchHttp(dlUrl, FLIXCLOUD_BASE + "/", {
    Origin: FLIXCLOUD_BASE,
    Range: "bytes=0-0"
  });
  const finalMkv = probe && probe.url && probe.url !== dlUrl && probe.url.indexOf(base + "/download/") !== 0
    ? probe.url
    : (probe && (probe.status === 200 || probe.status === 206) ? (probe.url || dlUrl) : "");

  if (!finalMkv) return [];

  const qM = resolution.match(/(2160|1080|720|480|360)/);
  const parts = [qM ? (qM[1] + "p") : "1080p"];
  if (sizeHuman) parts.push(sizeHuman);
  parts.push("FlixCloud MKV");
  if (audioLabel) parts.push(audioLabel);

  return [{
    url: finalMkv,
    quality: parts.join(" · "),
    isHls: false,
    headers: { "User-Agent": DEFAULT_UA },
    audioLanguages: audioLabel ? [audioLabel] : ["Japanese", "English"],
    subtitles: []
  }];
}

const provider = {
  meta: {
    id: "anidream",
    name: "AniDream",
    version: "1.0.1",
    baseUrl: DEFAULT_BASE_URL
  },

  async getHome(page) {
    const baseUrl = getBaseUrl();
    const p = Math.max(1, Number(page) || 1);

    if (p > 1) {
      const res = await callServerFn(SERVER_FNS.BROWSE, {
        type: "ANIME", available: true, sort: "trending", isAdult: false, page: p, limit: 20
      }, baseUrl, baseUrl + "/browse");
      const items = dedupeAnimeSeriesCards(mapMediaToCards(res && res.items, baseUrl));
      return {
        sections: items.length ? [{ title: "Trending Anime — Page " + p, categoryId: "trending", items: items }] : []
      };
    }

    const settled = await Promise.all([
      callServerFn(SERVER_FNS.BROWSE, { type: "ANIME", available: true, sort: "trending", isAdult: false, page: 1, limit: 20 }, baseUrl, baseUrl + "/browse").catch(function () { return null; }),
      callServerFn(SERVER_FNS.RELEASES, { isAdult: false, audio: "all", page: 1 }, baseUrl, baseUrl + "/").catch(function () { return null; }),
      callServerFn(SERVER_FNS.BROWSE, { type: "ANIME", available: true, sort: "popularity", isAdult: false, page: 1, limit: 20 }, baseUrl, baseUrl + "/browse").catch(function () { return null; }),
      callServerFn(SERVER_FNS.BROWSE, { type: "ANIME", available: true, sort: "score", isAdult: false, page: 1, limit: 20 }, baseUrl, baseUrl + "/browse").catch(function () { return null; })
    ]);

    const defs = [
      { title: "Trending Now", categoryId: "trending", list: settled[0] && settled[0].items },
      { title: "New Episodes", categoryId: "releases", list: settled[1] && settled[1].releases },
      { title: "Popular Anime", categoryId: "popularity", list: settled[2] && settled[2].items },
      { title: "Top Rated", categoryId: "score", list: settled[3] && settled[3].items }
    ];

    const sections = [];
    for (let i = 0; i < defs.length; i++) {
      const items = dedupeAnimeSeriesCards(mapMediaToCards(defs[i].list, baseUrl));
      if (items.length) {
        sections.push({
          title: defs[i].title,
          categoryId: defs[i].categoryId,
          items: items.slice(0, 20)
        });
      }
    }
    if (!sections.length) throw new Error("Failed to load AniDream home sections");
    return { sections: sections };
  },

  async getCategory(categoryId, page) {
    const baseUrl = getBaseUrl();
    const key = String(categoryId || "trending").trim().toLowerCase();
    const p = Math.max(1, Number(page) || 1);
    if (key === "releases") {
      const res = await callServerFn(SERVER_FNS.RELEASES, { isAdult: false, audio: "all", page: p }, baseUrl, baseUrl + "/");
      return { items: dedupeAnimeSeriesCards(mapMediaToCards(res && res.releases, baseUrl)) };
    }
    const sort = (key === "popularity" || key === "score" || key === "latest") ? key : "trending";
    const res = await callServerFn(SERVER_FNS.BROWSE, {
      type: "ANIME", available: true, sort: sort, isAdult: false, page: p, limit: 20
    }, baseUrl, baseUrl + "/browse");
    return { items: dedupeAnimeSeriesCards(mapMediaToCards(res && res.items, baseUrl)) };
  },

  async search(query, page) {
    const baseUrl = getBaseUrl();
    const q = String(query || "").trim();
    if (!q) return { items: [] };
    const p = Math.max(1, Number(page) || 1);
    const res = await callServerFn(SERVER_FNS.BROWSE, {
      type: "ANIME", q: q, available: true, isAdult: false, page: p, limit: 20
    }, baseUrl, baseUrl + "/browse");
    return { items: dedupeAnimeSeriesCards(mapMediaToCards(res && res.items, baseUrl)) };
  },

  async getDetails(url) {
    const baseUrl = getBaseUrl();
    const animeId = parseAnimeId(url);
    if (!animeId) throw new Error("Invalid AniDream URL");
    const referer = baseUrl + "/anime/" + animeId;

    const initialPair = await Promise.all([
      callServerFn(SERVER_FNS.INFO, { id: animeId, type: "ANIME", watchOrder: false }, baseUrl, referer),
      fetchAllEpisodesForId(animeId, baseUrl).catch(function () { return []; })
    ]);
    const info = initialPair[0];
    const ownRawEps = initialPair[1] || [];
    if (!info || !info.id) throw new Error("AniDream anime not found");

    const rawTitle = extractTitle(info.title) || ("Anime " + animeId);
    const parsedSelf = parseAnimeSeasonInfo(rawTitle);
    const isMovie = String(info.format || "").toUpperCase() === "MOVIE";
    const poster = extractPoster(info);
    const backdrop = extractBackdrop(info);
    const rating = typeof info.average_score === "number" && info.average_score > 0
      ? (info.average_score / 10).toFixed(1)
      : "";
    const year = info.season_year ? String(info.season_year) : "";
    const synopsis = cleanSynopsis(info.description);
    const genres = Array.isArray(info.genres) ? info.genres : [];

    if (isMovie || parsedSelf.isExtra || !parsedSelf.baseKey) {
      const eps = ownRawEps.length ? ownRawEps.map(function (ep) {
        const epTitle = extractTitle(ep.title);
        return {
          id: "s1e" + ep.number,
          season: 1,
          number: ep.number,
          title: isMovie && ownRawEps.length === 1 ? (epTitle || rawTitle) : (epTitle ? ("Episode " + ep.number + " · " + epTitle) : ("Episode " + ep.number)),
          url: baseUrl + "/watch?id=" + animeId + "&n=" + ep.number + (ep.has_dub ? "&dub=1" : ""),
          thumbnailUrl: ep.thumbnail || poster
        };
      }) : [{
        id: "s1e1",
        season: 1,
        number: 1,
        title: isMovie ? rawTitle : "Episode 1",
        url: baseUrl + "/watch?id=" + animeId + "&n=1",
        thumbnailUrl: poster
      }];
      return {
        item: {
          id: makeItemId(referer),
          title: rawTitle,
          url: referer,
          posterUrl: poster,
          backdropUrl: backdrop,
          type: isMovie ? "MOVIE" : "SERIES",
          year: year,
          quality: "HD",
          languages: ["Japanese", "English"],
          genres: genres,
          rating: rating,
          synopsis: synopsis
        },
        episodes: eps
      };
    }

    // Discover sibling seasons via fast BROWSE search on clean base title
    const candidates = [{
      animeId: animeId,
      season: parsedSelf.season,
      part: parsedSelf.part,
      rawEps: ownRawEps,
      poster: poster,
      backdrop: backdrop,
      year: year,
      rating: rating,
      synopsis: synopsis,
      genres: genres
    }];
    const seenIds = {};
    seenIds[animeId] = true;

    try {
      const browseRes = await callServerFn(SERVER_FNS.BROWSE, {
        type: "ANIME", q: parsedSelf.cleanBaseTitle, available: true, isAdult: false, page: 1, limit: 20
      }, baseUrl, baseUrl + "/browse");
      const siblingCards = mapMediaToCards(browseRes && browseRes.items, baseUrl);
      for (let i = 0; i < siblingCards.length; i++) {
        const sc = siblingCards[i];
        if (sc.type !== "SERIES" || !sc.animeId || seenIds[sc.animeId]) continue;
        const si = parseAnimeSeasonInfo(sc.title);
        if (si.isExtra || si.baseKey !== parsedSelf.baseKey) continue;
        seenIds[sc.animeId] = true;
        candidates.push({
          animeId: sc.animeId,
          season: si.season,
          part: si.part,
          rawEps: null,
          poster: sc.posterUrl,
          backdrop: sc.backdropUrl,
          year: sc.year,
          rating: sc.rating,
          synopsis: "",
          genres: sc.genres || []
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
        if (cand.rawEps !== null) return;
        try {
          cand.rawEps = await fetchAllEpisodesForId(cand.animeId, baseUrl);
        } catch (e) {
          cand.rawEps = [];
        }
      })
    );

    const mergedEpisodes = [];
    const seasonEpMax = {};
    let primary = candidates[0];

    for (let i = 0; i < capped.length; i++) {
      const cand = capped[i];
      if (!cand.rawEps || !cand.rawEps.length) continue;
      if (cand.season === 1 && cand.part === 1) primary = cand;
      const sNum = cand.season;
      const offset = seasonEpMax[sNum] || 0;
      let maxInPart = offset;

      for (let j = 0; j < cand.rawEps.length; j++) {
        const ep = cand.rawEps[j];
        const finalNum = offset > 0 ? (offset + j + 1) : ep.number;
        if (finalNum > maxInPart) maxInPart = finalNum;
        const epTitle = extractTitle(ep.title);
        mergedEpisodes.push({
          id: "s" + sNum + "e" + finalNum,
          season: sNum,
          number: finalNum,
          title: epTitle ? ("Episode " + finalNum + " · " + epTitle) : ("Episode " + finalNum),
          url: baseUrl + "/watch?id=" + cand.animeId + "&n=" + ep.number + (ep.has_dub ? "&dub=1" : ""),
          thumbnailUrl: ep.thumbnail || cand.poster || poster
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
        url: baseUrl + "/watch?id=" + animeId + "&n=1",
        thumbnailUrl: poster
      });
    }

    const primaryUrl = baseUrl + "/anime/" + primary.animeId;
    return {
      item: {
        id: makeItemId(primaryUrl),
        title: parsedSelf.cleanBaseTitle,
        url: primaryUrl,
        posterUrl: primary.poster || poster,
        backdropUrl: primary.backdrop || backdrop,
        type: "SERIES",
        year: primary.year || year,
        quality: "HD",
        languages: ["Japanese", "English"],
        genres: (primary.genres && primary.genres.length) ? primary.genres : genres,
        rating: primary.rating || rating,
        synopsis: primary.synopsis || synopsis
      },
      episodes: mergedEpisodes
    };
  },

  async getStreams(url, opts) {
    const baseUrl = getBaseUrl();
    const isDownload = Boolean(opts && opts.isDownload);
    const idM = String(url || "").match(/[?&]id=(\d+)/i);
    const epM = String(url || "").match(/[?&]n=(\d+(?:\.\d+)?)/i);
    const dubM = String(url || "").match(/[?&]dub=([^&#]+)/i);
    const anilistId = idM ? toInt(idM[1], 0) : parseAnimeId(url);
    const episode = epM ? parseFloat(epM[1]) : 1;
    const hasDubHint = dubM ? (dubM[1] === "1" || dubM[1] === "true") : false;
    if (!anilistId) return { streams: [] };

    const referer = baseUrl + "/watch?id=" + anilistId + "&n=" + episode;

    async function fetchPb(dub, server) {
      try {
        const pb = await callServerFn(SERVER_FNS.PLAYBACK, {
          anilistId: anilistId, episode: episode, dub: Boolean(dub), server: server
        }, baseUrl, referer);
        return (pb && pb.ok && pb.data) ? { dub: dub, server: server, data: pb.data } : null;
      } catch (e) {
        return null;
      }
    }

    const subResults = (await Promise.all([fetchPb(false, 1), fetchPb(false, 2)])).filter(Boolean);
    const hasDual = subResults.some(function (r) {
      return r.data.audio === "dual" || (Array.isArray(r.data.audios) && r.data.audios.indexOf("dual") !== -1);
    });
    const hasSepDub = !hasDual && (hasDubHint || subResults.some(function (r) {
      return Array.isArray(r.data.audios) && r.data.audios.some(function (a) { return a === "dub" || a === "english"; });
    }));
    const dubResults = hasSepDub
      ? (await Promise.all([fetchPb(true, 1), fetchPb(true, 2)])).filter(Boolean)
      : [];

    const allResults = subResults.concat(dubResults);
    if (!allResults.length) return { streams: [] };

    const hlsHeaders = {
      Referer: baseUrl + "/",
      Origin: baseUrl,
      "User-Agent": DEFAULT_UA
    };

    const hlsStreams = [];
    const seenUrls = {};
    const flixTargets = [];
    const seenCodes = {};

    for (let i = 0; i < allResults.length; i++) {
      const entry = allResults[i];
      const d = entry.data || {};
      const audioTag = d.audio === "dual"
        ? "Dual Audio"
        : ((entry.dub || d.audio === "dub" || d.audio === "english") ? "English Dub" : "Japanese Sub");
      const langs = d.audio === "dual"
        ? ["Japanese", "English"]
        : (audioTag === "English Dub" ? ["English"] : ["Japanese"]);

      const skipTimings = [];
      if (Array.isArray(d.chapters)) {
        for (let ci = 0; ci < d.chapters.length; ci++) {
          const ch = d.chapters[ci];
          const ct = String((ch && ch.type) || "").toLowerCase();
          if (ct !== "intro" && ct !== "op" && ct !== "mixed-op" && ct !== "outro" && ct !== "ed" && ct !== "mixed-ed" && ct !== "recap") continue;
          const f = Number(ch.start), t = Number(ch.end);
          if (!isFinite(f) || !isFinite(t) || t <= f + 1) continue;
          const lbl = (ct === "outro" || ct === "ed" || ct === "mixed-ed") ? "Outro" : (ct === "recap" ? "Recap" : "Intro");
          skipTimings.push({ title: lbl, fromSec: f, toSec: t });
        }
      }
      const sUrl = typeof d.streamUrl === "string" ? d.streamUrl.trim() : "";
      if (sUrl && !seenUrls[sUrl]) {
        seenUrls[sUrl] = true;
        hlsStreams.push({
          url: sUrl,
          quality: "Auto · Server " + entry.server + " (" + audioTag + ")",
          isHls: true,
          headers: hlsHeaders,
          audioLanguages: langs,
          subtitles: [],
          skipTimings: skipTimings
        });
      }

      const code = String(d.fileCode || "").trim();
      if (code && !seenCodes[code]) {
        seenCodes[code] = true;
        flixTargets.push({ code: code, audioTag: audioTag });
      }
    }

    // For Download mode (or if no HLS available), resolve direct FlixCloud MKV streams for full FileChannel speed
    const mkvStreams = [];
    if ((isDownload || !hlsStreams.length) && flixTargets.length) {
      const resolved = await Promise.all(
        flixTargets.slice(0, 3).map(function (t) {
          return resolveFlixCloud(t.code, t.audioTag).catch(function () { return []; });
        })
      );
      for (let i = 0; i < resolved.length; i++) {
        for (let j = 0; j < resolved[i].length; j++) {
          const st = resolved[i][j];
          if (st && st.url && !seenUrls[st.url]) {
            seenUrls[st.url] = true;
            mkvStreams.push(st);
          }
        }
      }
    }

    return {
      streams: isDownload ? mkvStreams.concat(hlsStreams) : hlsStreams.concat(mkvStreams)
    };
  }
};
