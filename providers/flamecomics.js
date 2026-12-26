/**
 * GalxPlay Manga Provider: FlameComics (SFW High-Res Manhwa & Manga)
 * Source: https://flamecomics.xyz
 */

const DEFAULT_BASE_URL = "https://flamecomics.xyz";
const CDN_BASE_URL = "https://cdn.flamecomics.xyz/uploads/images/series";
const DEFAULT_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

const MULTI_CATEGORIES = [
  { id: "genre:action", name: "Action" },
  { id: "genre:fantasy", name: "Fantasy" },
  { id: "genre:adventure", name: "Adventure" },
  { id: "genre:comedy", name: "Comedy" },
  { id: "genre:drama", name: "Drama" },
  { id: "genre:romance", name: "Romance" },
  { id: "genre:martial arts", name: "Martial Arts" },
  { id: "genre:mystery", name: "Mystery" },
  { id: "genre:supernatural", name: "Supernatural" },
  { id: "genre:school life", name: "School Life" },
  { id: "genre:academy", name: "Academy" },
  { id: "genre:psychological", name: "Psychological" },
  { id: "genre:sci-fi", name: "Sci-Fi" },
  { id: "genre:slice of life", name: "Slice of Life" },
  { id: "genre:harem", name: "Harem" },
  { id: "genre:historical", name: "Historical" }
];

let _catalogCache = { ts: 0, items: [] };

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

function decodeHtml(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&nbsp;/g, " ");
}

function stripTags(html) {
  return decodeHtml(String(html || "").replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function toAbsoluteUrl(base, raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return s;
  if (s.indexOf("//") === 0) return "https:" + s;
  if (s.charAt(0) === "/") return stripTrailingSlash(base) + s;
  return stripTrailingSlash(base) + "/" + s;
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

async function httpGet(url, referer) {
  const headers = {
    "User-Agent": DEFAULT_UA,
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9"
  };
  if (referer) headers.Referer = referer;
  const raw = await host.httpGet(url, JSON.stringify(headers));
  return parseHostResponse(raw, url);
}

function extractNextData(html) {
  const m = String(html || "").match(/<script[^>]+id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i);
  if (!m) return null;
  try {
    return JSON.parse(m[1]);
  } catch (e) {
    return null;
  }
}

function buildCoverUrl(seriesId, coverName) {
  const c = String(coverName || "").trim();
  if (!c) return "";
  if (/^https?:\/\//i.test(c)) return c;
  return CDN_BASE_URL + "/" + seriesId + "/" + c.replace(/ /g, "%20");
}

function mapSeriesToCard(s, base) {
  const sid = s && (s.series_id || s.id);
  if (!sid) return null;
  const cover = s.cover || s.image || "";
  const cats = Array.isArray(s.categories) ? s.categories : [];
  return {
    id: String(sid),
    title: String(s.title || "Series #" + sid).trim(),
    url: base + "/series/" + sid,
    posterUrl: buildCoverUrl(sid, cover),
    type: "SERIES",
    quality: String(s.type || "MANHWA").toUpperCase(),
    _cats: cats.map(function (c) { return String(c || "").toLowerCase(); }),
    _desc: stripTags(s.description || ""),
    _views: Number(s.views) || 0,
    _updated: Number(s.last_edit || s.edit_time || 0)
  };
}

function toPublicItem(x) {
  return {
    id: x.id,
    title: x.title,
    url: x.url,
    posterUrl: x.posterUrl,
    type: x.type,
    quality: x.quality
  };
}

async function fetchCatalog(base) {
  const now = Date.now();
  if (_catalogCache.items.length && now - _catalogCache.ts < 60000) {
    return _catalogCache.items;
  }
  const res = await httpGet(base + "/browse", base + "/");
  const nd = extractNextData(res.body);
  const arr = (nd && nd.props && nd.props.pageProps && nd.props.pageProps.series) || [];
  const items = [];
  const seen = {};
  for (let i = 0; i < arr.length; i++) {
    const mapped = mapSeriesToCard(arr[i], base);
    if (!mapped || seen[mapped.id]) continue;
    seen[mapped.id] = true;
    items.push(mapped);
  }
  if (items.length) {
    _catalogCache = { ts: now, items: items };
  }
  return items;
}

function filterCatalog(items, categoryId) {
  const key = String(categoryId || "all").trim().toLowerCase();
  if (key === "all" || key === "latest") {
    return items.slice().sort(function (a, b) { return (b._updated || 0) - (a._updated || 0); });
  }
  if (key === "popular") {
    return items.slice().sort(function (a, b) { return (b._views || 0) - (a._views || 0); });
  }
  if (key === "manhwa") {
    return items.filter(function (x) { return x.quality === "MANHWA"; });
  }
  if (key === "manga") {
    return items.filter(function (x) { return x.quality === "MANGA"; });
  }
  if (key.indexOf("genre:") === 0) {
    const g = key.slice(6).trim();
    return items.filter(function (x) {
      return x._cats.indexOf(g) !== -1;
    });
  }
  return items;
}

function paginate(list, page, perPage) {
  const p = Math.max(1, Number(page) || 1);
  const size = perPage || 24;
  const start = (p - 1) * size;
  return list.slice(start, start + size).map(toPublicItem);
}

function buildMultiCategoryCards(base, posterPool) {
  return MULTI_CATEGORIES.map(function (c, idx) {
    return {
      id: c.id,
      title: c.name,
      url: base + "/galx-category/" + encodeURIComponent(c.id),
      posterUrl: posterPool.length ? posterPool[idx % posterPool.length] : "",
      type: "SERIES",
      quality: "SFW"
    };
  });
}

function formatChapterNum(raw) {
  const s = String(raw || "").trim();
  const n = parseFloat(s);
  if (isNaN(n)) return s;
  return n % 1 === 0 ? String(Math.round(n)) : String(n);
}

const provider = {
  meta: {
    id: "flamecomics",
    name: "FlameComics",
    version: "1.0.0",
    baseUrl: DEFAULT_BASE_URL,
    nsfw: false,
    posterStyle: "portrait",
    contentType: "manga"
  },

  async getHome(page) {
    const base = getBaseUrl();
    const p = Math.max(1, Number(page) || 1);
    const catalog = await fetchCatalog(base);
    if (!catalog.length) return { sections: [] };

    const defs = [
      { title: "Latest Updates", id: "latest" },
      { title: "Popular Series", id: "popular" },
      { title: "Top Manhwa", id: "manhwa" },
      { title: "Action", id: "genre:action" },
      { title: "Fantasy", id: "genre:fantasy" },
      { title: "Adventure", id: "genre:adventure" },
      { title: "Comedy", id: "genre:comedy" }
    ];

    const sections = [];
    const posterPool = [];
    for (let i = 0; i < defs.length; i++) {
      const filtered = filterCatalog(catalog, defs[i].id);
      const list = paginate(filtered, p, 20);
      if (list.length) {
        sections.push({ title: defs[i].title, categoryId: defs[i].id, items: list });
        for (let j = 0; j < Math.min(4, list.length); j++) {
          if (list[j].posterUrl && posterPool.indexOf(list[j].posterUrl) === -1) {
            posterPool.push(list[j].posterUrl);
          }
        }
      }
    }

    sections.push({
      title: "Multi-Category",
      categoryId: "multi_category",
      items: buildMultiCategoryCards(base, posterPool)
    });
    return { sections: sections };
  },

  async getCategory(categoryId, page) {
    const base = getBaseUrl();
    const key = String(categoryId || "latest").trim().toLowerCase();
    const p = Math.max(1, Number(page) || 1);
    const catalog = await fetchCatalog(base);
    if (key === "multi_category") {
      if (p > 1) return { items: [] };
      const pool = catalog.slice(0, 20).map(function (x) { return x.posterUrl; }).filter(Boolean);
      return { items: buildMultiCategoryCards(base, pool) };
    }
    const filtered = filterCatalog(catalog, key);
    return { items: paginate(filtered, p, 24) };
  },

  async search(query, page) {
    const base = getBaseUrl();
    const q = String(query || "").trim().toLowerCase();
    if (!q) return { items: [] };
    const catalog = await fetchCatalog(base);
    const matched = catalog.filter(function (x) {
      if (x.title.toLowerCase().indexOf(q) !== -1) return true;
      if (x._desc.toLowerCase().indexOf(q) !== -1) return true;
      for (let i = 0; i < x._cats.length; i++) {
        if (x._cats[i].indexOf(q) !== -1) return true;
      }
      return false;
    });
    return { items: paginate(matched, page, 24) };
  },

  async getDetails(mediaUrl) {
    const base = getBaseUrl();
    const url = toAbsoluteUrl(base, mediaUrl);
    const res = await httpGet(url, base + "/");
    const nd = extractNextData(res.body);
    const pp = (nd && nd.props && nd.props.pageProps) || {};
    const s = pp.series || {};
    const sid = String(s.series_id || (url.match(/\/series\/(\d+)/i) || [])[1] || "");
    const rawChapters = Array.isArray(pp.chapters) ? pp.chapters.slice() : [];

    rawChapters.sort(function (a, b) {
      return (parseFloat(a.chapter) || 0) - (parseFloat(b.chapter) || 0);
    });

    const episodes = [];
    for (let i = 0; i < rawChapters.length; i++) {
      const ch = rawChapters[i];
      if (!ch || !ch.token) continue;
      const chNum = formatChapterNum(ch.chapter);
      const chTitle = String(ch.title || "").trim();
      episodes.push({
        id: String(ch.chapter_id || ch.token),
        season: 1,
        number: parseFloat(ch.chapter) || (i + 1),
        title: chTitle ? "Ch. " + chNum + " - " + chTitle : "Chapter " + chNum,
        url: base + "/series/" + sid + "/" + ch.token
      });
    }

    return {
      item: {
        id: sid || url,
        title: String(s.title || "Series").trim(),
        url: url,
        posterUrl: buildCoverUrl(sid, s.cover),
        type: "SERIES",
        quality: String(s.type || "MANHWA").toUpperCase(),
        genres: Array.isArray(s.categories) ? s.categories.slice(0, 12) : [],
        synopsis: stripTags(s.description || "")
      },
      episodes: episodes
    };
  },

  async getPages(chapterUrl) {
    const base = getBaseUrl();
    const url = toAbsoluteUrl(base, chapterUrl);
    const res = await httpGet(url, base + "/");
    const nd = extractNextData(res.body);
    const ch = nd && nd.props && nd.props.pageProps && nd.props.pageProps.chapter;
    if (!ch || !ch.images) return { pages: [] };

    const sid = ch.series_id || (url.match(/\/series\/(\d+)/i) || [])[1];
    const token = ch.token || (url.match(/\/series\/\d+\/([^/?#]+)/i) || [])[1];
    const imgsObj = ch.images;
    const keys = Object.keys(imgsObj).sort(function (a, b) { return Number(a) - Number(b); });

    const pages = [];
    for (let i = 0; i < keys.length; i++) {
      const entry = imgsObj[keys[i]];
      const name = typeof entry === "string" ? entry : (entry && entry.name);
      if (!name) continue;
      const imgUrl = /^https?:\/\//i.test(name)
        ? name
        : CDN_BASE_URL + "/" + sid + "/" + token + "/" + String(name).replace(/ /g, "%20");
      pages.push({
        imageUrl: imgUrl,
        headers: {
          Referer: base + "/",
          "User-Agent": DEFAULT_UA
        }
      });
    }
    return { pages: pages };
  }
};
