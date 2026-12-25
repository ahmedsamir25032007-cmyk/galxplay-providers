/**
 * GalxPlay Provider: xHamster (18+)
 * Source: https://xhamster.com
 * Features: Latest Release, Top Rated (All Time), Most Watched (Week/Month/Best/All Time),
 * 36-Category Multi-Category Hub, Indian/MILF/4K rows, Search, and Adaptive HLS streams.
 */

const DEFAULT_BASE_URL = "https://xhamster.com";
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
  latest_release: { title: "Latest Release", path: "/newest" },
  top_rated_all: { title: "Top Rated (All Time)", path: "/best" },
  most_watched_week: { title: "Most Watched — This Week", path: "/most-viewed/weekly" },
  most_watched_month: { title: "Most Watched — This Month", path: "/most-viewed/monthly" },
  best_weekly: { title: "Best — This Week", path: "/best/weekly" },
  most_watched_all: { title: "Most Watched — All Time", path: "/most-viewed" },
  cat_indian: { title: "Indian", path: "/categories/indian" },
  cat_milf: { title: "MILF", path: "/categories/milf" },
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
    .replace(/\\\//g, "/")
    .replace(/\\"/g, '"')
    .trim();
}

function formatDuration(sec) {
  const s = Math.floor(Number(sec) || 0);
  if (s <= 0) return "";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const mm = m < 10 && h > 0 ? "0" + m : String(m);
  const rr = r < 10 ? "0" + r : String(r);
  return h > 0 ? h + ":" + mm + ":" + rr : mm + ":" + rr;
}

function parseInitialsJson(html) {
  const marker = "window.initials=";
  const altMarker = "window.initials = ";
  let idx = html.indexOf(marker);
  let start = -1;
  if (idx !== -1) start = idx + marker.length;
  else {
    idx = html.indexOf(altMarker);
    if (idx !== -1) start = idx + altMarker.length;
  }
  if (start === -1) return null;
  const endScript = html.indexOf("</script>", start);
  if (endScript === -1) return null;
  let raw = html.slice(start, endScript).trim();
  if (raw.charAt(raw.length - 1) === ";") raw = raw.slice(0, -1).trim();
  try {
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function collectVideoItemsFromInitials(obj) {
  const out = [];
  const seen = {};

  function walk(node, depth) {
    if (!node || typeof node !== "object" || depth > 9) return;
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) walk(node[i], depth + 1);
      return;
    }
    if (
      typeof node.pageURL === "string" &&
      node.pageURL.indexOf("/videos/") !== -1 &&
      typeof node.title === "string" &&
      node.title.length > 0
    ) {
      const pageUrl = node.pageURL.replace(/^https?:\/\/m\.xhamster\.com/i, DEFAULT_BASE_URL);
      if (!seen[pageUrl]) {
        seen[pageUrl] = true;
        const poster = node.thumbURL || node.imageURL || "";
        const dur = formatDuration(node.duration);
        const resLabel = node.isUHD ? "4K" : (node.isHD ? "HD" : "SD");
        const slug = pageUrl.split("/").filter(Boolean).pop() || String(node.id || out.length);
        out.push({
          id: slug,
          title: decodeEntities(node.title),
          url: pageUrl,
          posterUrl: poster,
          backdropUrl: poster,
          type: "MOVIE",
          year: "",
          quality: resLabel + (dur ? " · " + dur : ""),
          rating: "",
          languages: ["English"]
        });
      }
      return;
    }
    const keys = Object.keys(node);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (k === "xplayerSettings" || k === "translations" || k === "abTests") continue;
      walk(node[k], depth + 1);
    }
  }

  walk(obj, 0);
  return out;
}

function parseVideosFromHtml(html) {
  const init = parseInitialsJson(html);
  if (init) {
    const found = collectVideoItemsFromInitials(init);
    if (found.length) return found;
  }
  return [];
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

async function fetchSortOrSearch(key, page) {
  const p = Math.max(1, Number(page) || 1);
  const cfg = SORT_ROUTES[key];
  let url = DEFAULT_BASE_URL + "/newest" + (p > 1 ? "/" + p : "");

  if (cfg && cfg.path) {
    url = DEFAULT_BASE_URL + cfg.path + (p > 1 ? "/" + p : "");
  } else if (cfg && cfg.search) {
    url = DEFAULT_BASE_URL + "/search/" + encodeURIComponent(cfg.search) + "?sort=views&page=" + p;
  } else {
    const mc = MULTI_CATEGORIES.find(function (x) { return x.id === key; });
    if (mc) {
      url = DEFAULT_BASE_URL + "/search/" + encodeURIComponent(mc.query) + "?sort=views&page=" + p;
    }
  }

  const res = await httpGet(url, DEFAULT_BASE_URL + "/");
  if (!res || !res.ok || !res.body) return [];
  return parseVideosFromHtml(res.body);
}

function resolveRelativeUrl(baseUrl, rel) {
  if (/^https?:\/\//i.test(rel)) return rel;
  if (rel.indexOf("//") === 0) return "https:" + rel;
  const originM = baseUrl.match(/^(https?:\/\/[^/]+)/i);
  const origin = originM ? originM[1] : DEFAULT_BASE_URL;
  if (rel.charAt(0) === "/") return origin + rel;
  const dir = baseUrl.replace(/\?.*$/, "").replace(/[^/]*$/, "");
  return dir + rel;
}

const provider = {
  meta: {
    id: "xhamster",
    name: "xHamster",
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
      "best_weekly",
      "most_watched_all",
      "cat_indian",
      "cat_milf",
      "cat_4k"
    ];

    const settled = await Promise.all(
      keys.map(function (k) {
        return fetchSortOrSearch(k, 1).catch(function () { return []; });
      })
    );

    const fallbackPosters = [];
    for (let i = 0; i < keys.length; i++) {
      const list = settled[i] || [];
      for (let j = 0; j < list.length && fallbackPosters.length < 40; j++) {
        if (list[j].posterUrl) fallbackPosters.push(list[j].posterUrl);
      }
    }

    const sections = [];
    for (let i = 0; i < 6; i++) {
      const k = keys[i];
      const items = settled[i] || [];
      if (items.length) {
        sections.push({ title: SORT_ROUTES[k].title, categoryId: k, items: items.slice(0, 24) });
      }
    }

    sections.push({
      title: "Multi Category (36 Categories — Tap Any)",
      categoryId: "multi_category",
      items: buildMultiCategoryCards(fallbackPosters)
    });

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
      const sample = await fetchSortOrSearch("most_watched_week", 1);
      const pool = sample.map(function (x) { return x.posterUrl; }).filter(Boolean);
      return { items: buildMultiCategoryCards(pool) };
    }
    return { items: await fetchSortOrSearch(key, p) };
  },

  async search(query, page) {
    const q = String(query || "").trim();
    if (!q) return { items: [] };
    const p = Math.max(1, Number(page) || 1);
    const res = await httpGet(
      DEFAULT_BASE_URL + "/search/" + encodeURIComponent(q) + "?page=" + p,
      DEFAULT_BASE_URL + "/"
    );
    if (!res || !res.ok || !res.body) return { items: [] };
    return { items: parseVideosFromHtml(res.body) };
  },

  async getDetails(url) {
    const targetUrl = /^https?:\/\//i.test(url) ? url : DEFAULT_BASE_URL + "/" + String(url || "").replace(/^\/+/, "");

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
          genres: [cat.name, "xHamster"],
          rating: "",
          synopsis: "Tap any video below to stream or download from xHamster " + cat.name + " category."
        },
        episodes: episodes
      };
    }

    const res = await httpGet(targetUrl, DEFAULT_BASE_URL + "/");
    if (!res || !res.ok || !res.body) {
      throw new Error("Failed to load xHamster video (HTTP " + (res ? res.status : 0) + ")");
    }
    const html = res.body;
    const init = parseInitialsJson(html);
    const vm = init && init.videoModel ? init.videoModel : null;

    const ogTitleM = html.match(/property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
    const ogImgM = html.match(/property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
    const slug = targetUrl.split("/").filter(Boolean).pop() || "xh-video";
    const title = decodeEntities((vm && vm.title) || (ogTitleM && ogTitleM[1]) || slug);
    const posterUrl = (vm && (vm.thumbBig || vm.thumbURL)) || (ogImgM ? decodeEntities(ogImgM[1]) : "");
    const genres = [];
    if (vm && Array.isArray(vm.categories)) {
      for (let i = 0; i < vm.categories.length && genres.length < 8; i++) {
        if (vm.categories[i] && vm.categories[i].name) genres.push(decodeEntities(vm.categories[i].name));
      }
    }

    return {
      item: {
        id: slug,
        title: title,
        url: targetUrl,
        posterUrl: posterUrl,
        backdropUrl: posterUrl,
        type: "MOVIE",
        year: "",
        quality: "HD · HLS",
        languages: ["English"],
        genres: genres.length ? genres : ["xHamster"],
        rating: "",
        synopsis: decodeEntities((vm && vm.description) || title)
      },
      episodes: [
        {
          id: slug + "-ep-1",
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

    const unescaped = res.body.replace(/\\\//g, "/").replace(/&amp;/g, "&");
    const streams = [];
    const seen = {};

    const m3Re = /https?:\/\/[^\s"'<>\\)]+\.m3u8(?:\?[^\s"'<>\\)]*)?/gi;
    const masters = [];
    let m;
    while ((m = m3Re.exec(unescaped)) !== null) {
      const u = decodeEntities(m[0]);
      if (!seen[u]) {
        seen[u] = true;
        masters.push(u);
      }
    }

    if (masters.length) {
      const masterUrl = masters[0];
      streams.push({
        url: masterUrl,
        quality: "Auto (Adaptive HLS)",
        isHls: true,
        headers: {
          Referer: targetUrl,
          "User-Agent": DEFAULT_UA
        },
        audioLanguages: ["English"],
        subtitles: []
      });

      // Also expose direct quality variants from master playlist for manual selection
      const pl = await httpGet(masterUrl, targetUrl);
      if (pl && pl.ok && pl.body && pl.body.indexOf("#EXTM3U") !== -1) {
        const lines = pl.body.split(/\r?\n/);
        const variants = [];
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i].trim();
          if (line.indexOf("#EXT-X-STREAM-INF:") === 0 && lines[i + 1]) {
            const next = lines[i + 1].trim();
            if (!next || next.charAt(0) === "#") continue;
            const resM = line.match(/RESOLUTION=\d+x(\d+)/i);
            const h = resM ? parseInt(resM[1], 10) : 0;
            const vUrl = resolveRelativeUrl(masterUrl, next);
            if (!seen[vUrl]) {
              seen[vUrl] = true;
              variants.push({
                height: h,
                stream: {
                  url: vUrl,
                  quality: (h ? h + "p" : "HD") + " · HLS",
                  isHls: true,
                  headers: {
                    Referer: targetUrl,
                    "User-Agent": DEFAULT_UA
                  },
                  audioLanguages: ["English"],
                  subtitles: []
                }
              });
            }
          }
        }
        variants.sort(function (a, b) { return b.height - a.height; });
        variants.forEach(function (v) { streams.push(v.stream); });
      }
    }

    return { streams: streams };
  }
};

if (typeof module !== "undefined" && module.exports) module.exports = provider;
if (typeof globalThis !== "undefined") globalThis.provider = provider;
provider;
