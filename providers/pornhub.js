/**
 * GalxPlay Provider: Pornhub (18+)
 * Source: https://www.pornhub.org (Official Webmasters JSON API + Fast HLS streams)
 * v1.2.0: Switched catalog/search/categories to lightweight JSON API (fixes 0-video / HTML challenge issue).
 */

const DEFAULT_BASE_URL = "https://www.pornhub.org";
const API_BASE = "https://www.pornhub.org/webmasters";
const DEFAULT_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

const MULTI_CATEGORIES = [
  { id: "indian", name: "Indian", category: "indian" },
  { id: "desi_bhabhi", name: "Desi & Bhabhi", search: "indian bhabhi" },
  { id: "milf", name: "MILF", category: "milf" },
  { id: "step_mom", name: "Step Mom", search: "step mom" },
  { id: "step_sister", name: "Step Sister", search: "step sister" },
  { id: "teen", name: "Teen 18+", category: "18-25" },
  { id: "amateur", name: "Amateur", category: "amateur" },
  { id: "homemade", name: "Homemade", search: "homemade" },
  { id: "anal", name: "Anal", category: "anal" },
  { id: "big_tits", name: "Big Tits", category: "big-tits" },
  { id: "big_ass", name: "Big Ass", category: "big-ass" },
  { id: "blowjob", name: "Blowjob", category: "blowjob" },
  { id: "creampie", name: "Creampie", category: "creampie" },
  { id: "threesome", name: "Threesome", category: "threesome" },
  { id: "lesbian", name: "Lesbian", category: "lesbian" },
  { id: "hardcore", name: "Hardcore", category: "hardcore" },
  { id: "pov", name: "POV", category: "pov" },
  { id: "japanese", name: "Japanese", category: "japanese" },
  { id: "asian", name: "Asian", category: "asian" },
  { id: "korean", name: "Korean", category: "korean" },
  { id: "latina", name: "Latina", category: "latina" },
  { id: "ebony", name: "Ebony", category: "ebony" },
  { id: "massage", name: "Massage", category: "massage" },
  { id: "public", name: "Public", category: "public" },
  { id: "office", name: "Office", search: "office" },
  { id: "college", name: "College", category: "college" },
  { id: "rough", name: "Rough", category: "rough-sex" },
  { id: "bdsm", name: "BDSM", category: "bondage" },
  { id: "cuckold", name: "Cuckold", category: "cuckold" },
  { id: "gangbang", name: "Gangbang", category: "gangbang" },
  { id: "romantic", name: "Romantic", category: "romantic" },
  { id: "4k_uhd", name: "4K Ultra HD", search: "4k" },
  { id: "cumshot", name: "Cumshot", category: "cumshot" },
  { id: "redhead", name: "Redhead", category: "redhead" },
  { id: "blonde", name: "Blonde", category: "blonde" },
  { id: "brunette", name: "Brunette", category: "brunette" }
];

const SORT_ROUTES = {
  latest_release: { title: "Latest Release", ordering: "newest" },
  top_rated_all: { title: "Top Rated (All Time)", ordering: "rating", period: "alltime" },
  most_watched_week: { title: "Most Watched — This Week", ordering: "mostviewed", period: "weekly" },
  most_watched_month: { title: "Most Watched — This Month", ordering: "mostviewed", period: "monthly" },
  most_watched_all: { title: "Most Watched — All Time", ordering: "mostviewed", period: "alltime" },
  cat_indian: { title: "Indian", category: "indian", ordering: "mostviewed" },
  cat_milf: { title: "MILF", category: "milf", ordering: "mostviewed" },
  cat_4k: { title: "4K Ultra HD", search: "4k", ordering: "mostviewed" }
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

async function fetchJson(url) {
  const res = await httpGet(url, DEFAULT_BASE_URL + "/");
  if (!res || !res.ok || !res.body) return null;
  try {
    return JSON.parse(res.body);
  } catch (e) {
    return null;
  }
}

function decodeEntities(str) {
  return String(str || "")
    .replace(/&#0*38;|&amp;/gi, "&")
    .replace(/&quot;|&#0*34;/gi, '"')
    .replace(/&#0*39;|&apos;|&#8217;|&#8216;/gi, "'")
    .replace(/&#8211;|&ndash;/gi, "-")
    .replace(/&#8230;|&hellip;/gi, "...")
    .replace(/\\\//g, "/")
    .replace(/\\"/g, '"')
    .trim();
}

function cleanText(html) {
  return decodeEntities(String(html || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")).trim();
}

function normalizeUrl(raw) {
  const u = decodeEntities(raw).trim();
  if (!u) return "";
  if (u.indexOf("//") === 0) return "https:" + u;
  if (/^https?:\/\//i.test(u)) return u;
  return DEFAULT_BASE_URL + (u.charAt(0) === "/" ? u : "/" + u);
}

function mapApiVideo(v) {
  if (!v || !v.video_id) return null;
  const vkey = String(v.video_id);
  const title = decodeEntities(v.title || vkey);
  const poster = normalizeUrl(
    v.default_thumb ||
    v.thumb ||
    (Array.isArray(v.thumbs) && v.thumbs[0] && v.thumbs[0].src) ||
    ""
  );
  const dur = v.duration ? String(v.duration) : "";
  const yearM = String(v.publish_date || "").match(/^(\d{4})/);
  const rating = v.rating ? Math.round(Number(v.rating)) + "%" : "";
  return {
    id: vkey,
    title: title,
    url: DEFAULT_BASE_URL + "/view_video.php?viewkey=" + encodeURIComponent(vkey),
    posterUrl: poster,
    backdropUrl: poster,
    type: "MOVIE",
    year: yearM ? yearM[1] : "",
    quality: "HD" + (dur ? " · " + dur : ""),
    rating: rating,
    languages: ["English"]
  };
}

async function apiSearch(opts, page) {
  const p = Math.max(1, Number(page) || 1);
  const params = ["thumbsize=large_hd", "page=" + p];
  if (opts.ordering) params.push("ordering=" + encodeURIComponent(opts.ordering));
  if (opts.period) params.push("period=" + encodeURIComponent(opts.period));
  if (opts.category) params.push("category=" + encodeURIComponent(opts.category));
  if (opts.search) params.push("search=" + encodeURIComponent(opts.search));

  const data = await fetchJson(API_BASE + "/search?" + params.join("&"));
  const list = data && Array.isArray(data.videos) ? data.videos : [];
  const filtered = opts.allowAllSegments
    ? list
    : list.filter(function (v) { return !v || String(v.segment || "").toLowerCase() !== "gay"; });
  const finalRows = filtered.length ? filtered : list;
  return finalRows.map(mapApiVideo).filter(Boolean);
}

async function fetchByRouteKey(key, page) {
  const cfg = SORT_ROUTES[key];
  if (cfg) return apiSearch(cfg, page);
  const mc = MULTI_CATEGORIES.find(function (x) { return x.id === key; });
  if (mc) {
    return apiSearch(
      {
        category: mc.category || "",
        search: mc.search || "",
        ordering: "mostviewed"
      },
      page
    );
  }
  return apiSearch({ ordering: "newest" }, page);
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
      quality: "Category · 50+ Videos",
      rating: "",
      languages: ["Multi"]
    };
  });
}

function fastStartScore(label) {
  const m = String(label || "").match(/(\d{3,4})p/i);
  const q = m ? parseInt(m[1], 10) : 0;
  if (q === 720) return 5000;
  if (q === 1080) return 4500;
  if (q > 1080) return 4000;
  return q;
}

const provider = {
  meta: {
    id: "pornhub",
    name: "Pornhub",
    version: "1.2.0",
    baseUrl: DEFAULT_BASE_URL,
    nsfw: true,
    posterStyle: "landscape"
  },

  async getHome(page) {
    const p = Math.max(1, Number(page) || 1);
    if (p > 1) {
      const items = await fetchByRouteKey("latest_release", p);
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
      "most_watched_month"
    ];
    const wave2Keys = [
      "most_watched_all",
      "cat_indian",
      "cat_milf",
      "cat_4k"
    ];

    const w1 = await Promise.all(wave1Keys.map(function (k) { return fetchByRouteKey(k, 1).catch(function () { return []; }); }));
    const w2 = await Promise.all(wave2Keys.map(function (k) { return fetchByRouteKey(k, 1).catch(function () { return []; }); }));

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
    for (let i = 0; i < 5; i++) {
      const k = allKeys[i];
      const items = settled[i] || [];
      if (items.length) {
        sections.push({ title: SORT_ROUTES[k].title, categoryId: k, items: items.slice(0, 20) });
      }
    }

    sections.push({
      title: "Multi Category (36 Categories — Tap Any)",
      categoryId: "multi_category",
      items: buildMultiCategoryCards(fallbackPosters)
    });

    for (let i = 5; i < allKeys.length; i++) {
      const k = allKeys[i];
      const items = settled[i] || [];
      if (items.length) {
        sections.push({ title: SORT_ROUTES[k].title, categoryId: k, items: items.slice(0, 20) });
      }
    }

    return { sections: sections };
  },

  async getCategory(categoryId, page) {
    const key = String(categoryId || "").trim().toLowerCase();
    const p = Math.max(1, Number(page) || 1);
    if (key === "multi_category") {
      if (p > 1) return { items: [] };
      const sample = await fetchByRouteKey("most_watched_week", 1);
      const pool = sample.map(function (x) { return x.posterUrl; }).filter(Boolean);
      return { items: buildMultiCategoryCards(pool) };
    }
    return { items: await fetchByRouteKey(key, p) };
  },

  async search(query, page) {
    const q = String(query || "").trim();
    if (!q) return { items: [] };
    return { items: await apiSearch({ search: q, ordering: "mostviewed", allowAllSegments: true }, page) };
  },

  async getDetails(url) {
    const targetUrl = normalizeUrl(url);

    const catM = targetUrl.match(/\/galx-category\/([a-z0-9_]+)/i);
    if (catM && catM[1]) {
      const catId = catM[1].toLowerCase();
      const cat = MULTI_CATEGORIES.find(function (x) { return x.id === catId; }) || { id: catId, name: catId.toUpperCase(), search: catId };
      const pages = await Promise.all([
        fetchByRouteKey(cat.id, 1).catch(function () { return []; }),
        fetchByRouteKey(cat.id, 2).catch(function () { return []; })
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
          quality: "HD · HLS",
          languages: ["Multi"],
          genres: [cat.name, "Pornhub"],
          rating: "",
          synopsis: "Tap any video below to stream or download in HD from Pornhub " + cat.name + " category."
        },
        episodes: episodes
      };
    }

    const vkM = targetUrl.match(/viewkey=([a-z0-9]+)/i);
    const vkey = vkM ? vkM[1] : "";
    let title = vkey || "Pornhub Video";
    let posterUrl = "";
    let year = "";
    let rating = "";
    let genres = [];

    if (vkey) {
      const apiData = await fetchJson(API_BASE + "/video_by_id?id=" + encodeURIComponent(vkey) + "&thumbsize=large_hd");
      const v = apiData && apiData.video ? apiData.video : null;
      if (v) {
        title = decodeEntities(v.title || title);
        posterUrl = normalizeUrl(v.default_thumb || v.thumb || "");
        const ym = String(v.publish_date || "").match(/^(\d{4})/);
        if (ym) year = ym[1];
        if (v.rating) rating = Math.round(Number(v.rating)) + "%";
        if (Array.isArray(v.categories)) {
          genres = v.categories.map(function (c) { return decodeEntities(c && c.category); }).filter(Boolean).slice(0, 8);
        }
      }
    }

    if (!posterUrl) {
      const res = await httpGet(targetUrl, DEFAULT_BASE_URL + "/");
      if (res && res.ok && res.body) {
        const ogTitleM = res.body.match(/property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
        const ogImgM = res.body.match(/property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
        if (ogTitleM && ogTitleM[1]) title = cleanText(ogTitleM[1]);
        if (ogImgM && ogImgM[1]) posterUrl = normalizeUrl(ogImgM[1]);
      }
    }

    return {
      item: {
        id: vkey || "ph-video",
        title: title,
        url: targetUrl,
        posterUrl: posterUrl,
        backdropUrl: posterUrl,
        type: "MOVIE",
        year: year,
        quality: "HD · HLS",
        languages: ["English"],
        genres: genres.length ? genres : ["Pornhub"],
        rating: rating,
        synopsis: title
      },
      episodes: [
        {
          id: (vkey || "ph") + "-ep-1",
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
    const targetUrl = normalizeUrl(url);
    const res = await httpGet(targetUrl, DEFAULT_BASE_URL + "/");
    if (!res || !res.ok || !res.body) return { streams: [] };

    const unescaped = res.body.replace(/\\\//g, "/").replace(/&amp;/g, "&");
    const streams = [];
    const seen = {};

    function addHls(rawUrl, qualHint) {
      const u = decodeEntities(rawUrl);
      if (!/^https?:\/\//i.test(u) || /preview|thumb|gif|sprite|ev\.phncdn\.com/i.test(u) || seen[u]) return;
      seen[u] = true;
      const qM = u.match(/\/(\d{3,4}P)_\d+K/i);
      const q = qualHint || (qM ? qM[1].toLowerCase() : "Auto");
      const label = q === "720p" ? "720p · Fast HLS" : q + " · HLS";
      streams.push({
        url: u,
        quality: label,
        isHls: true,
        headers: {
          Referer: DEFAULT_BASE_URL + "/",
          Origin: DEFAULT_BASE_URL,
          "User-Agent": DEFAULT_UA
        },
        audioLanguages: ["English"],
        subtitles: []
      });
    }

    const m3Re = /https?:\/\/[^\s"'<>\\)]+master\.m3u8(?:\?[^\s"'<>\\)]*)?/gi;
    let m;
    while ((m = m3Re.exec(unescaped)) !== null) {
      addHls(m[0], "");
    }

    if (!streams.length) {
      const gmRe = /https?:\/\/(?:www\.)?pornhub\.(?:org|com)\/video\/get_media\?[^\s"'<>\\)]+/gi;
      const gm = gmRe.exec(unescaped);
      if (gm && gm[0]) {
        const mr = await httpGet(decodeEntities(gm[0]), targetUrl);
        if (mr && mr.ok && mr.body) {
          try {
            const arr = JSON.parse(mr.body);
            if (Array.isArray(arr)) {
              for (let i = 0; i < arr.length; i++) {
                const d = arr[i];
                if (d && d.videoUrl && (/\.m3u8/i.test(d.videoUrl) || d.format === "hls")) {
                  addHls(d.videoUrl, d.quality ? String(d.quality) + "p" : "");
                }
              }
            }
          } catch (e) {}
        }
      }
    }

    streams.sort(function (a, b) {
      return fastStartScore(b.quality) - fastStartScore(a.quality);
    });

    return { streams: streams };
  }
};

if (typeof module !== "undefined" && module.exports) module.exports = provider;
if (typeof globalThis !== "undefined") globalThis.provider = provider;
provider;
