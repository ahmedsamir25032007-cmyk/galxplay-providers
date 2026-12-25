/**
 * GalxPlay Provider: Pornhub (18+)
 * Source: https://www.pornhub.org
 * Features: Latest Release, Top Rated (All Time), Most Watched (Week/Month/Year/All Time),
 * 36-Category Multi-Category Hub, Indian/MILF/4K rows, Search, and Multi-Quality HLS streams.
 */

const DEFAULT_BASE_URL = "https://www.pornhub.org";
const DEFAULT_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

const MULTI_CATEGORIES = [
  { id: "indian", name: "Indian", query: "indian" },
  { id: "desi_bhabhi", name: "Desi & Bhabhi", query: "indian bhabhi" },
  { id: "milf", name: "MILF", query: "milf" },
  { id: "step_mom", name: "Step Mom", query: "step mom" },
  { id: "step_sister", name: "Step Sister", query: "step sister" },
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
  latest_release: { title: "Latest Release", path: "/video?o=cm" },
  top_rated_all: { title: "Top Rated (All Time)", path: "/video?o=tr&t=a" },
  most_watched_week: { title: "Most Watched — This Week", path: "/video?o=mv&t=w" },
  most_watched_month: { title: "Most Watched — This Month", path: "/video?o=mv&t=m" },
  most_watched_year: { title: "Most Watched — This Year", path: "/video?o=mv&t=y" },
  most_watched_all: { title: "Most Watched — All Time", path: "/video?o=mv&t=a" },
  cat_indian: { title: "Indian", search: "indian" },
  cat_milf: { title: "MILF", search: "milf" },
  cat_4k: { title: "4K Ultra HD", search: "4k" }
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
    Accept: "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9"
  };
  if (referer) headers.Referer = referer;
  const raw = await host.httpGet(url, JSON.stringify(headers));
  return parseHostResponse(raw, url);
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

function parseVideoCards(html) {
  const src = String(html || "");
  const items = [];
  const seen = {};

  let blocks = src.split(/(?=<li\b[^>]*data-video-(?:vkey|id)=|<div\b[^>]*data-video-id=)/i);
  if (blocks.length < 4) {
    blocks = src.split(/(?=view_video\.php\?viewkey=)/i);
  }

  for (let i = 0; i < blocks.length; i++) {
    const chunk = blocks[i].slice(0, 4500);
    const vkM = chunk.match(/view_video\.php\?viewkey=([a-z0-9]+)/i);
    if (!vkM || !vkM[1]) continue;
    const vkey = vkM[1];
    if (seen[vkey]) continue;

    let poster = "";
    const p1 = chunk.match(/data-poster=["']([^"']+)["']/i);
    const p2 = chunk.match(/data-thumb_url=["']([^"']+)["']/i);
    const p3 = chunk.match(/data-mediabook=["'][^"']+["'][^>]*src=["']([^"']+)["']/i);
    const p4 = chunk.match(/data-src=["'](https?:\/\/[^"']*(?:phncdn|thumb)[^"']+)["']/i);
    const p5 = chunk.match(/<img\b[^>]*src=["'](https?:\/\/[^"']*phncdn\.com[^"']+)["']/i);
    poster = normalizeUrl((p1 && p1[1]) || (p2 && p2[1]) || (p3 && p3[1]) || (p4 && p4[1]) || (p5 && p5[1]) || "");

    let title = "";
    const t1 = chunk.match(/<span\b[^>]*class=["'][^"']*title[^"']*["'][^>]*>[\s\S]{0,250}?<a\b[^>]*>([\s\S]{2,220}?)<\/a>/i);
    const t2 = chunk.match(/<a\b[^>]*href=["'][^"']*view_video\.php\?viewkey=[^"']*["'][^>]*title=["']([^"']{2,220})["']/i);
    const t3 = chunk.match(/title=["']([^"']{4,220})["'][^>]*href=["'][^"']*view_video\.php\?viewkey=/i);
    const t4 = chunk.match(/<img\b[^>]*alt=["']([^"']{3,220})["']/i);
    title = cleanText((t1 && t1[1]) || (t2 && t2[1]) || (t3 && t3[1]) || (t4 && t4[1]) || "");
    if (!title || /^pornhub$/i.test(title)) continue;

    const durM = chunk.match(/class=["'][^"']*(?:duration|time)[^"']*["'][^>]*>([^<]{2,14})</i);
    const dur = durM ? cleanText(durM[1]) : "";
    const isHd = /hd-thumbnail|hdVideo|1080p|720p/i.test(chunk);
    const quality = (isHd ? "HD" : "SD") + (dur ? " · " + dur : "");

    seen[vkey] = true;
    items.push({
      id: vkey,
      title: title,
      url: DEFAULT_BASE_URL + "/view_video.php?viewkey=" + vkey,
      posterUrl: poster,
      backdropUrl: poster,
      type: "MOVIE",
      year: "",
      quality: quality,
      rating: "",
      languages: ["English"]
    });
  }

  return items;
}

async function fetchCategoryCoverMap() {
  const map = {};
  try {
    const res = await httpGet(DEFAULT_BASE_URL + "/categories", DEFAULT_BASE_URL + "/");
    if (!res || !res.ok || !res.body) return map;
    const blocks = res.body.split(/(?=class=["'][^"']*catPic|class=["'][^"']*category-wrapper)/i);
    for (let i = 1; i < blocks.length; i++) {
      const b = blocks[i].slice(0, 1800);
      const nameM = b.match(/alt=["']([^"']{2,50})["']/i) || b.match(/data-mxptext=["']([^"']{2,50})["']/i);
      const imgM = b.match(/data-thumb_url=["']([^"']+)["']/i) || b.match(/data-src=["']([^"']+)["']/i) || b.match(/<img\b[^>]*src=["'](https?:\/\/[^"']+)["']/i);
      if (nameM && imgM) {
        const key = cleanText(nameM[1]).toLowerCase();
        const img = normalizeUrl(imgM[1]);
        if (key && img) map[key] = img;
      }
    }
  } catch (e) {}
  return map;
}

function buildMultiCategoryCards(coverMap, fallbackPool) {
  const pool = Array.isArray(fallbackPool) ? fallbackPool : [];
  return MULTI_CATEGORIES.map(function (c, idx) {
    const key1 = c.name.toLowerCase();
    const key2 = c.query.toLowerCase();
    const poster =
      (coverMap && (coverMap[key1] || coverMap[key2])) ||
      (pool.length ? pool[idx % pool.length] : "");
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

async function fetchSortOrSearch(key, page) {
  const p = Math.max(1, Number(page) || 1);
  const cfg = SORT_ROUTES[key];
  let url = DEFAULT_BASE_URL + "/video?o=cm&page=" + p;
  if (cfg && cfg.path) {
    url = DEFAULT_BASE_URL + cfg.path + "&page=" + p;
  } else if (cfg && cfg.search) {
    url = DEFAULT_BASE_URL + "/video/search?search=" + encodeURIComponent(cfg.search) + "&o=mv&page=" + p;
  } else {
    const mc = MULTI_CATEGORIES.find(function (x) { return x.id === key; });
    if (mc) {
      url = DEFAULT_BASE_URL + "/video/search?search=" + encodeURIComponent(mc.query) + "&o=mv&page=" + p;
    }
  }
  const res = await httpGet(url, DEFAULT_BASE_URL + "/");
  if (!res || !res.ok || !res.body) return [];
  return parseVideoCards(res.body);
}

function qualityRank(label) {
  const m = String(label || "").match(/(\d{3,4})p/i);
  return m ? parseInt(m[1], 10) : 0;
}

const provider = {
  meta: {
    id: "pornhub",
    name: "Pornhub",
    version: "1.0.0",
    baseUrl: DEFAULT_BASE_URL
  },

  async getHome(page) {
    const p = Math.max(1, Number(page) || 1);
    if (p > 1) {
      const items = await fetchSortOrSearch("latest_release", p);
      return {
        sections: items.length
          ? [{ title: "Latest Release — Page " + p, categoryId: "latest_release", items: items }]
          : []
      };
    }

    const keys = [
      "latest_release",
      "top_rated_all",
      "most_watched_week",
      "most_watched_month",
      "most_watched_year",
      "most_watched_all",
      "cat_indian",
      "cat_milf",
      "cat_4k"
    ];

    const settled = await Promise.all(
      keys.map(function (k) {
        return fetchSortOrSearch(k, 1).catch(function () { return []; });
      }).concat([fetchCategoryCoverMap()])
    );

    const coverMap = settled[settled.length - 1] || {};
    const fallbackPosters = [];
    for (let i = 0; i < keys.length; i++) {
      const list = settled[i] || [];
      for (let j = 0; j < list.length && fallbackPosters.length < 40; j++) {
        if (list[j].posterUrl) fallbackPosters.push(list[j].posterUrl);
      }
    }

    const sections = [];
    // 1..6: Exact requested sort order
    for (let i = 0; i < 6; i++) {
      const k = keys[i];
      const items = settled[i] || [];
      if (items.length) {
        sections.push({ title: SORT_ROUTES[k].title, categoryId: k, items: items.slice(0, 24) });
      }
    }

    // 7: Multi Category Hub (36 Categories)
    sections.push({
      title: "Multi Category (36 Categories — Tap Any)",
      categoryId: "multi_category",
      items: buildMultiCategoryCards(coverMap, fallbackPosters)
    });

    // 8..10: Live popular categories
    for (let i = 6; i < keys.length; i++) {
      const k = keys[i];
      const items = settled[i] || [];
      if (items.length) {
        sections.push({ title: SORT_ROUTES[k].title, categoryId: k, items: items.slice(0, 24) });
      }
    }

    return { sections: sections };
  },

  async getCategory(categoryId, page) {
    const key = String(categoryId || "").trim().toLowerCase();
    const p = Math.max(1, Number(page) || 1);
    if (key === "multi_category") {
      if (p > 1) return { items: [] };
      const results = await Promise.all([fetchCategoryCoverMap(), fetchSortOrSearch("most_watched_week", 1)]);
      const pool = (results[1] || []).map(function (x) { return x.posterUrl; }).filter(Boolean);
      return { items: buildMultiCategoryCards(results[0] || {}, pool) };
    }
    const items = await fetchSortOrSearch(key, p);
    return { items: items };
  },

  async search(query, page) {
    const q = String(query || "").trim();
    if (!q) return { items: [] };
    const p = Math.max(1, Number(page) || 1);
    const res = await httpGet(
      DEFAULT_BASE_URL + "/video/search?search=" + encodeURIComponent(q) + "&page=" + p,
      DEFAULT_BASE_URL + "/"
    );
    if (!res || !res.ok || !res.body) return { items: [] };
    return { items: parseVideoCards(res.body) };
  },

  async getDetails(url) {
    const targetUrl = normalizeUrl(url);

    // Multi Category directory tap -> fetch 2 pages (50-70+ playable videos!)
    const catM = targetUrl.match(/\/galx-category\/([a-z0-9_]+)/i);
    if (catM && catM[1]) {
      const catId = catM[1].toLowerCase();
      const cat = MULTI_CATEGORIES.find(function (x) { return x.id === catId; }) || { id: catId, name: catId.toUpperCase(), query: catId };
      const pages = await Promise.all([
        fetchSortOrSearch(cat.id, 1).catch(function () { return []; }),
        fetchSortOrSearch(cat.id, 2).catch(function () { return []; })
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

    const res = await httpGet(targetUrl, DEFAULT_BASE_URL + "/");
    if (!res || !res.ok || !res.body) {
      throw new Error("Failed to load Pornhub video (HTTP " + (res ? res.status : 0) + ")");
    }
    const html = res.body;
    const h1M = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
    const ogTitleM = html.match(/property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
    const ogImgM = html.match(/property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
    const vkM = targetUrl.match(/viewkey=([a-z0-9]+)/i);
    const vkey = vkM ? vkM[1] : "ph-video";
    const title = cleanText((h1M && h1M[1]) || (ogTitleM && ogTitleM[1]) || vkey);
    const posterUrl = ogImgM ? normalizeUrl(ogImgM[1]) : "";

    const genres = [];
    const gRe = /href=["']\/video\?c=\d+["'][^>]*>([^<]{2,35})</gi;
    let gm;
    while ((gm = gRe.exec(html)) !== null && genres.length < 8) {
      const g = cleanText(gm[1]);
      if (g && genres.indexOf(g) === -1) genres.push(g);
    }

    return {
      item: {
        id: vkey,
        title: title,
        url: targetUrl,
        posterUrl: posterUrl,
        backdropUrl: posterUrl,
        type: "MOVIE",
        year: "",
        quality: "1080p · HLS",
        languages: ["English"],
        genres: genres.length ? genres : ["Pornhub"],
        rating: "",
        synopsis: title
      },
      episodes: [
        {
          id: vkey + "-ep-1",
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
      streams.push({
        url: u,
        quality: q + " · HLS",
        isHls: true,
        headers: {
          Referer: targetUrl,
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
      return qualityRank(b.quality) - qualityRank(a.quality);
    });

    return { streams: streams };
  }
};

if (typeof module !== "undefined" && module.exports) module.exports = provider;
if (typeof globalThis !== "undefined") globalThis.provider = provider;
provider;
