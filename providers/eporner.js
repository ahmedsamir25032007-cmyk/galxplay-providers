/**
 * GalxPlay Provider: Eporner (18+ · Adaptive HLS + 4K Direct MP4)
 * Source: https://www.eporner.com
 * v1.1.0: Adaptive HLS prioritized first for instant playback, Direct MP4 fallbacks,
 * batched lighter home requests.
 */

const DEFAULT_BASE_URL = "https://www.eporner.com";
const API_BASE = "https://www.eporner.com/api/v2/video";
const DEFAULT_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

const MULTI_CATEGORIES = [
  { id: "indian", name: "Indian", query: "indian" },
  { id: "desi_bhabhi", name: "Desi & Bhabhi", query: "indian bhabhi" },
  { id: "milf", name: "MILF", query: "milf" },
  { id: "step_mom", name: "Step Mom", query: "stepmom" },
  { id: "step_sister", name: "Step Sister", query: "stepsister" },
  { id: "teen", name: "Teen 18+", query: "teen" },
  { id: "amateur", name: "Amateur", query: "amateur" },
  { id: "homemade", name: "Homemade", query: "homemade" },
  { id: "anal", name: "Anal", query: "anal" },
  { id: "big_tits", name: "Big Tits", query: "big tits" },
  { id: "big_ass", name: "Big Ass", query: "big ass" },
  { id: "blowjob", name: "Blowjob", query: "blowjob" },
  { id: "creampie", name: "Creampie", query: "creampie" },
  { id: "threesome", name: "Threesome", query: "threesome" },
  { id: "lesbian", name: "Lesbian", query: "lesbian" },
  { id: "hardcore", name: "Hardcore", query: "hardcore" },
  { id: "pov", name: "POV", query: "pov" },
  { id: "japanese", name: "Japanese", query: "japanese" },
  { id: "asian", name: "Asian", query: "asian" },
  { id: "korean", name: "Korean", query: "korean" },
  { id: "latina", name: "Latina", query: "latina" },
  { id: "ebony", name: "Ebony", query: "ebony" },
  { id: "massage", name: "Massage", query: "massage" },
  { id: "public", name: "Public", query: "public" },
  { id: "office", name: "Office", query: "office" },
  { id: "college", name: "College", query: "college" },
  { id: "rough", name: "Rough", query: "rough" },
  { id: "bdsm", name: "BDSM", query: "bdsm" },
  { id: "cuckold", name: "Cuckold", query: "cuckold" },
  { id: "gangbang", name: "Gangbang", query: "gangbang" },
  { id: "romantic", name: "Romantic", query: "romantic" },
  { id: "4k_uhd", name: "4K Ultra HD", query: "4k" },
  { id: "cumshot", name: "Cumshot", query: "cumshot" },
  { id: "redhead", name: "Redhead", query: "redhead" },
  { id: "blonde", name: "Blonde", query: "blonde" },
  { id: "brunette", name: "Brunette", query: "brunette" }
];

const SORT_ROUTES = {
  latest_release: { title: "Latest Release", order: "latest" },
  top_rated_all: { title: "Top Rated (All Time)", order: "top-rated" },
  most_watched_week: { title: "Most Watched — This Week", order: "top-weekly" },
  most_watched_month: { title: "Most Watched — This Month", order: "top-monthly" },
  longest_videos: { title: "Full Length HD", order: "longest" },
  most_watched_all: { title: "Most Watched — All Time", order: "most-popular" },
  cat_indian: { title: "Indian", query: "indian", order: "most-popular" },
  cat_milf: { title: "MILF", query: "milf", order: "most-popular" },
  cat_4k: { title: "4K Ultra HD", query: "4k", order: "top-monthly" }
};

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

async function httpGet(url, referer) {
  const headers = {
    "User-Agent": DEFAULT_UA,
    Accept: "application/json,text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9"
  };
  if (referer) headers.Referer = referer;
  const raw = await host.httpGet(url, JSON.stringify(headers));
  return parseHostResponse(raw, url);
}

async function fetchJson(url, referer) {
  const res = await httpGet(url, referer || DEFAULT_BASE_URL + "/");
  if (!res || !res.ok || !res.body) return null;
  try {
    return JSON.parse(res.body);
  } catch (e) {
    return null;
  }
}

function mapVideo(v) {
  if (!v || !v.id || !v.url) return null;
  const poster = (v.default_thumb && v.default_thumb.src) || (Array.isArray(v.thumbs) && v.thumbs[0] && v.thumbs[0].src) || "";
  const dur = v.length_min ? String(v.length_min) : "";
  const yearM = String(v.added || "").match(/^(\d{4})/);
  return {
    id: String(v.id),
    title: String(v.title || v.id),
    url: String(v.url),
    posterUrl: poster,
    backdropUrl: poster,
    type: "MOVIE",
    year: yearM ? yearM[1] : "",
    quality: "HD · HLS" + (dur ? " · " + dur : ""),
    rating: v.rate ? String(v.rate) : "",
    languages: ["English"]
  };
}

async function apiSearch(query, order, page, perPage) {
  const p = Math.max(1, Number(page) || 1);
  const limit = Math.max(1, Number(perPage) || 24);
  let url =
    API_BASE +
    "/search/?per_page=" +
    limit +
    "&page=" +
    p +
    "&thumbsize=big&order=" +
    encodeURIComponent(order || "latest") +
    "&format=json";
  if (query) url += "&query=" + encodeURIComponent(query);
  const data = await fetchJson(url);
  const list = data && Array.isArray(data.videos) ? data.videos : [];
  return list.map(mapVideo).filter(Boolean);
}

function buildMultiCategoryCards(fallbackPool) {
  const pool = Array.isArray(fallbackPool) ? fallbackPool : [];
  return MULTI_CATEGORIES.map(function (c, idx) {
    const poster = pool.length ? pool[idx % pool.length] : "";
    return {
      id: "cat-" + c.id,
      title: c.name + " Videos",
      url: DEFAULT_BASE_URL + "/galx-category/" + c.id,
      posterUrl: poster,
      backdropUrl: poster,
      type: "SERIES",
      year: "",
      quality: "Category · 60 Videos",
      rating: "",
      languages: ["Multi"]
    };
  });
}

function hexToBase36Hash(hex) {
  const h = String(hex || "").trim();
  if (h.length !== 32) return "";
  let out = "";
  for (let i = 0; i < 32; i += 8) {
    out += parseInt(h.slice(i, i + 8), 16).toString(36);
  }
  return out;
}

function qualityScore(label) {
  const m = String(label || "").match(/(\d{3,4})p/i);
  return m ? parseInt(m[1], 10) : 0;
}

const provider = {
  meta: {
    id: "eporner",
    name: "Eporner",
    version: "1.1.0",
    baseUrl: DEFAULT_BASE_URL,
    nsfw: true,
    posterStyle: "landscape"
  },

  async getHome(page) {
    const p = Math.max(1, Number(page) || 1);
    if (p > 1) {
      const items = await apiSearch("", "latest", p, 24);
      return {
        sections: items.length
          ? [{ title: "Latest Release — Page " + p, categoryId: "latest_release", items: items }]
          : []
      };
    }

    const wave1Keys = [
      "latest_release",
      "top_rated_all",
      "most_watched_week",
      "most_watched_month",
      "longest_videos"
    ];
    const wave2Keys = [
      "most_watched_all",
      "cat_indian",
      "cat_milf",
      "cat_4k"
    ];

    const w1 = await Promise.all(
      wave1Keys.map(function (k) {
        const cfg = SORT_ROUTES[k];
        return apiSearch(cfg.query || "", cfg.order, 1, 18).catch(function () { return []; });
      })
    );
    const w2 = await Promise.all(
      wave2Keys.map(function (k) {
        const cfg = SORT_ROUTES[k];
        return apiSearch(cfg.query || "", cfg.order, 1, 18).catch(function () { return []; });
      })
    );

    const allKeys = wave1Keys.concat(wave2Keys);
    const settled = w1.concat(w2);

    const fallbackPosters = [];
    for (let i = 0; i < allKeys.length; i++) {
      const list = settled[i] || [];
      for (let j = 0; j < list.length && fallbackPosters.length < 40; j++) {
        if (list[j].posterUrl) fallbackPosters.push(list[j].posterUrl);
      }
    }

    const sections = [];
    for (let i = 0; i < 6; i++) {
      const k = allKeys[i];
      const items = settled[i] || [];
      if (items.length) {
        sections.push({ title: SORT_ROUTES[k].title, categoryId: k, items: items });
      }
    }

    sections.push({
      title: "Multi Category (36 Categories — Tap Any)",
      categoryId: "multi_category",
      items: buildMultiCategoryCards(fallbackPosters)
    });

    for (let i = 6; i < allKeys.length; i++) {
      const k = allKeys[i];
      const items = settled[i] || [];
      if (items.length) {
        sections.push({ title: SORT_ROUTES[k].title, categoryId: k, items: items });
      }
    }

    return { sections: sections };
  },

  async getCategory(categoryId, page) {
    const key = String(categoryId || "").trim().toLowerCase();
    const p = Math.max(1, Number(page) || 1);
    if (key === "multi_category") {
      if (p > 1) return { items: [] };
      const sample = await apiSearch("", "top-weekly", 1, 36);
      const pool = sample.map(function (x) { return x.posterUrl; }).filter(Boolean);
      return { items: buildMultiCategoryCards(pool) };
    }
    const cfg = SORT_ROUTES[key];
    if (cfg) return { items: await apiSearch(cfg.query || "", cfg.order, p, 24) };
    const mc = MULTI_CATEGORIES.find(function (x) { return x.id === key; });
    if (mc) return { items: await apiSearch(mc.query, "most-popular", p, 24) };
    return { items: await apiSearch("", "latest", p, 24) };
  },

  async search(query, page) {
    const q = String(query || "").trim();
    if (!q) return { items: [] };
    return { items: await apiSearch(q, "most-popular", page, 24) };
  },

  async getDetails(url) {
    const targetUrl = /^https?:\/\//i.test(url) ? url : DEFAULT_BASE_URL + "/" + String(url || "").replace(/^\/+/, "");

    const catM = targetUrl.match(/\/galx-category\/([a-z0-9_]+)/i);
    if (catM && catM[1]) {
      const catId = catM[1].toLowerCase();
      const cat = MULTI_CATEGORIES.find(function (x) { return x.id === catId; }) || { id: catId, name: catId.toUpperCase(), query: catId };
      const pages = await Promise.all([
        apiSearch(cat.query, "most-popular", 1, 30).catch(function () { return []; }),
        apiSearch(cat.query, "most-popular", 2, 30).catch(function () { return []; })
      ]);
      const merged = [];
      const seen = {};
      pages.forEach(function (arr) {
        arr.forEach(function (it) {
          if (!seen[it.id]) {
            seen[it.id] = true;
            merged.push(it);
          }
        });
      });

      const poster = merged[0] ? merged[0].posterUrl : "";
      const episodes = merged.map(function (it, idx) {
        return {
          id: it.id,
          season: 1,
          number: idx + 1,
          title: it.title + (it.quality ? " [" + it.quality + "]" : ""),
          url: it.url,
          thumbnailUrl: it.posterUrl || poster
        };
      });

      return {
        item: {
          id: "cat-" + cat.id,
          title: cat.name + " — Popular Videos (" + episodes.length + ")",
          url: targetUrl,
          posterUrl: poster,
          backdropUrl: poster,
          type: "SERIES",
          year: "",
          quality: "4K / HD · HLS",
          languages: ["Multi"],
          genres: [cat.name, "Eporner"],
          rating: "",
          synopsis: "Tap any video below to stream in Adaptive HLS or download Direct MP4 from Eporner " + cat.name + " category."
        },
        episodes: episodes
      };
    }

    const idM = targetUrl.match(/\/(?:video-|hd-porn\/)([A-Za-z0-9]+)/i);
    const vidId = idM ? idM[1] : "";
    let v = null;
    if (vidId) {
      v = await fetchJson(API_BASE + "/id/?id=" + encodeURIComponent(vidId) + "&thumbsize=big&format=json");
    }

    const mapped = v && v.id ? mapVideo(v) : null;
    const title = mapped ? mapped.title : (vidId || "Eporner Video");
    const posterUrl = mapped ? mapped.posterUrl : "";
    const genres = v && v.keywords
      ? String(v.keywords).split(",").map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 8)
      : ["Eporner"];

    return {
      item: {
        id: vidId || "ep-video",
        title: title,
        url: targetUrl,
        posterUrl: posterUrl,
        backdropUrl: posterUrl,
        type: "MOVIE",
        year: mapped ? mapped.year : "",
        quality: mapped ? mapped.quality : "HD · HLS",
        languages: ["English"],
        genres: genres,
        rating: mapped ? mapped.rating : "",
        synopsis: title
      },
      episodes: [
        {
          id: (vidId || "ep") + "-ep-1",
          season: 1,
          number: 1,
          title: title,
          url: targetUrl,
          thumbnailUrl: posterUrl
        }
      ]
    };
  },

  async getStreams(url) {
    const targetUrl = /^https?:\/\//i.test(url) ? url : DEFAULT_BASE_URL + "/" + String(url || "").replace(/^\/+/, "");
    const res = await httpGet(targetUrl, DEFAULT_BASE_URL + "/");
    if (!res || !res.ok || !res.body) return { streams: [] };

    const vidM = res.body.match(/EP\.video\.player\.vid\s*=\s*['"]([^'"]+)['"]/i);
    const hashM = res.body.match(/EP\.video\.player\.hash\s*=\s*['"]([0-9a-f]{32})['"]/i);
    if (!vidM || !hashM) return { streams: [] };

    const b36 = hexToBase36Hash(hashM[1]);
    if (!b36) return { streams: [] };

    const xhrUrl =
      DEFAULT_BASE_URL +
      "/xhr/video/" +
      encodeURIComponent(vidM[1]) +
      "?hash=" +
      encodeURIComponent(b36) +
      "&domain=www.eporner.com&fallback=false&embed=true&supportedFormats=hls,mp4";

    const xj = await fetchJson(xhrUrl, targetUrl);
    const streams = [];

    // 1. Adaptive HLS first for instant start & smooth seeking
    const hlsSrc = xj && xj.sources && xj.sources.hls && xj.sources.hls.auto && xj.sources.hls.auto.src;
    if (hlsSrc) {
      streams.push({
        url: String(hlsSrc),
        quality: "Auto (Adaptive HLS · Fast)",
        isHls: true,
        headers: {
          Referer: targetUrl,
          "User-Agent": DEFAULT_UA
        },
        audioLanguages: ["English"],
        subtitles: []
      });
    }

    // 2. Direct MP4 options (great for downloads & manual selection)
    const mp4s = xj && xj.sources && xj.sources.mp4 ? xj.sources.mp4 : {};
    const mp4Streams = [];
    const keys = Object.keys(mp4s);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const entry = mp4s[k];
      if (!entry || !entry.src) continue;
      mp4Streams.push({
        url: String(entry.src),
        quality: k + " · Direct MP4",
        isHls: false,
        headers: {
          Referer: targetUrl,
          "User-Agent": DEFAULT_UA
        },
        audioLanguages: ["English"],
        subtitles: []
      });
    }
    mp4Streams.sort(function (a, b) {
      return qualityScore(b.quality) - qualityScore(a.quality);
    });

    return { streams: streams.concat(mp4Streams) };
  }
};

if (typeof module !== "undefined" && module.exports) module.exports = provider;
if (typeof globalThis !== "undefined") globalThis.provider = provider;
provider;
