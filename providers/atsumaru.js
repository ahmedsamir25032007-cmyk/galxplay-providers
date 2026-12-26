/**
 * GalxPlay Manga Provider: Atsumaru (SFW High-Speed JSON API Manga & Manhwa)
 * Source: https://atsu.moe | CDN: https://cdn.atsu.moe
 */

const DEFAULT_BASE_URL = "https://atsu.moe";
const CDN_BASE_URL = "https://cdn.atsu.moe";
const DEFAULT_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

const MULTI_CATEGORIES = [
  { id: "q:adventure", name: "Adventure" },
  { id: "q:comedy", name: "Comedy" },
  { id: "q:drama", name: "Drama" },
  { id: "q:isekai", name: "Isekai" },
  { id: "q:martial", name: "Martial Arts" },
  { id: "q:mystery", name: "Mystery" },
  { id: "q:psychological", name: "Psychological" },
  { id: "q:school", name: "School Life" },
  { id: "q:sci-fi", name: "Sci-Fi" },
  { id: "q:seinen", name: "Seinen" },
  { id: "q:shounen", name: "Shounen" },
  { id: "q:slice", name: "Slice of Life" },
  { id: "q:sports", name: "Sports" },
  { id: "q:supernatural", name: "Supernatural" },
  { id: "q:thriller", name: "Thriller" },
  { id: "q:manhwa", name: "Manhwa" }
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
    if (provider && provider.meta && provider.meta.baseUrl) {
      return stripTrailingSlash(provider.meta.baseUrl);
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

async function apiGetJson(path) {
  const base = getBaseUrl();
  const url = base + path;
  const headers = {
    "User-Agent": DEFAULT_UA,
    Accept: "application/json, text/plain, */*",
    Referer: base + "/"
  };
  const raw = await host.httpGet(url, JSON.stringify(headers));
  const res = parseHostResponse(raw, url);
  if (!res || !res.body) return null;
  try {
    return JSON.parse(res.body);
  } catch (e) {
    return null;
  }
}

function buildCdnUrl(rawPath) {
  let p = String(rawPath || "").trim();
  if (!p) return "";
  if (/^https?:\/\//i.test(p)) return p;
  if (p.indexOf("/static/") === 0) return CDN_BASE_URL + p;
  if (p.indexOf("static/") === 0) return CDN_BASE_URL + "/" + p;
  if (p.charAt(0) === "/") return CDN_BASE_URL + "/static" + p;
  return CDN_BASE_URL + "/static/" + p;
}

function extractPosterFromObj(obj) {
  if (!obj) return "";
  if (typeof obj.image === "string" && obj.image) return buildCdnUrl(obj.image);
  if (typeof obj.poster === "string" && obj.poster) return buildCdnUrl(obj.poster);
  if (obj.poster && typeof obj.poster === "object") {
    return buildCdnUrl(obj.poster.image || obj.poster.mediumImage || obj.poster.smallImage || "");
  }
  return buildCdnUrl(obj.mediumImage || obj.smallImage || "");
}

function mapSeriesToItem(s, base) {
  if (!s || !s.id) return null;
  const id = String(s.id).trim();
  const title = String(s.englishTitle || s.title || "Manga").trim();
  const typeLabel = String(s.type || s.medium || "MANGA").toUpperCase();
  return {
    id: id,
    title: title,
    url: base + "/manga/" + id,
    posterUrl: extractPosterFromObj(s),
    type: "SERIES",
    quality: typeLabel
  };
}

function mapItemsList(data, base) {
  const arr = (data && Array.isArray(data.items)) ? data.items : (Array.isArray(data) ? data : []);
  const out = [];
  const seen = {};
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] && arr[i].isAdult) continue;
    const item = mapSeriesToItem(arr[i], base);
    if (!item || seen[item.id]) continue;
    seen[item.id] = true;
    out.push(item);
  }
  return out;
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

async function fetchCategoryItems(base, categoryId, page) {
  const key = String(categoryId || "popular").trim();
  const p = Math.max(1, Number(page) || 1);
  try {
    if (key === "popular" || key === "recentlyUpdated" || key === "bingeWorthy") {
      if (p > 1) return [];
      const data = await apiGetJson("/api/home2/" + key);
      return mapItemsList(data, base);
    }
    if (key === "views") {
      const data = await apiGetJson("/api/rs/search/series?sort=views&page=" + p);
      return mapItemsList(data, base);
    }
    if (key.indexOf("q:") === 0) {
      const q = key.slice(2).trim();
      const data = await apiGetJson("/api/rs/search/series?q=" + encodeURIComponent(q) + "&page=" + p);
      return mapItemsList(data, base);
    }
    const data = await apiGetJson("/api/home2/popular");
    return mapItemsList(data, base);
  } catch (e) {
    return [];
  }
}

function extractMangaId(mediaUrl) {
  const s = String(mediaUrl || "").trim();
  const m = s.match(/\/manga\/([^/?#]+)/i);
  if (m) return m[1];
  return s.replace(/^.*\/+/, "").split(/[?#]/)[0];
}

const provider = {
  meta: {
    id: "atsumaru",
    name: "Atsumaru",
    version: "1.0.0",
    baseUrl: DEFAULT_BASE_URL,
    nsfw: false,
    posterStyle: "portrait",
    contentType: "manga"
  },

  async getHome(page) {
    const base = getBaseUrl();
    const p = Math.max(1, Number(page) || 1);
    const defs = [
      { title: "Popular Now", id: "popular" },
      { title: "Recently Updated", id: "recentlyUpdated" },
      { title: "Binge-Worthy", id: "bingeWorthy" },
      { title: "Most Viewed", id: "views" },
      { title: "Action", id: "q:action" },
      { title: "Fantasy", id: "q:fantasy" },
      { title: "Romance", id: "q:romance" }
    ];

    const batches = await Promise.all(
      defs.map(function (d) { return fetchCategoryItems(base, d.id, p); })
    );

    const sections = [];
    const posterPool = [];
    for (let i = 0; i < defs.length; i++) {
      const list = batches[i];
      if (list && list.length) {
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
    const key = String(categoryId || "popular").trim();
    const p = Math.max(1, Number(page) || 1);
    if (key === "multi_category") {
      if (p > 1) return { items: [] };
      const sample = await fetchCategoryItems(base, "popular", 1);
      const pool = sample.map(function (x) { return x.posterUrl; }).filter(Boolean);
      return { items: buildMultiCategoryCards(base, pool) };
    }
    return { items: await fetchCategoryItems(base, key, p) };
  },

  async search(query, page) {
    const base = getBaseUrl();
    const q = String(query || "").trim();
    if (!q) return { items: [] };
    const p = Math.max(1, Number(page) || 1);
    const data = await apiGetJson("/api/rs/search/series?q=" + encodeURIComponent(q) + "&page=" + p);
    return { items: mapItemsList(data, base) };
  },

  async getDetails(mediaUrl) {
    const base = getBaseUrl();
    const mangaId = extractMangaId(mediaUrl);
    const url = base + "/manga/" + mangaId;

    const results = await Promise.all([
      apiGetJson("/api/manga/page?id=" + encodeURIComponent(mangaId)),
      apiGetJson("/api/manga/allChapters?mangaId=" + encodeURIComponent(mangaId))
    ]);

    const mp = (results[0] && results[0].mangaPage) || {};
    const rawChapters = (results[1] && Array.isArray(results[1].chapters))
      ? results[1].chapters.slice()
      : (Array.isArray(mp.chapters) ? mp.chapters.slice() : []);

    rawChapters.sort(function (a, b) {
      return (Number(a.number) || 0) - (Number(b.number) || 0);
    });

    const episodes = [];
    const seenNum = {};
    for (let i = 0; i < rawChapters.length; i++) {
      const ch = rawChapters[i];
      if (!ch || !ch.id) continue;
      const numKey = String(ch.number);
      if (seenNum[numKey]) continue;
      seenNum[numKey] = true;
      episodes.push({
        id: String(ch.id),
        season: 1,
        number: Number(ch.number) || (i + 1),
        title: String(ch.title || ("Chapter " + (ch.number || (i + 1)))).trim(),
        url: base + "/read/" + mangaId + "/" + ch.id
      });
    }

    const genres = [];
    if (Array.isArray(mp.genres)) {
      for (let i = 0; i < mp.genres.length; i++) {
        const g = typeof mp.genres[i] === "string" ? mp.genres[i] : (mp.genres[i] && mp.genres[i].name);
        if (g && genres.indexOf(g) === -1) genres.push(g);
      }
    }

    return {
      item: {
        id: mangaId,
        title: String(mp.englishTitle || mp.title || "Manga").trim(),
        url: url,
        posterUrl: extractPosterFromObj(mp),
        type: "SERIES",
        quality: String(mp.type || mp.medium || "MANGA").toUpperCase(),
        genres: genres.slice(0, 12),
        synopsis: String(mp.synopsis || "").trim()
      },
      episodes: episodes
    };
  },

  async getPages(chapterUrl) {
    const base = getBaseUrl();
    const s = String(chapterUrl || "").trim();
    const m = s.match(/\/read\/([^/?#]+)\/([^/?#]+)/i);
    if (!m) return { pages: [] };
    const mangaId = m[1];
    const chapterId = m[2];

    const data = await apiGetJson(
      "/api/read/chapter?mangaId=" + encodeURIComponent(mangaId) + "&chapterId=" + encodeURIComponent(chapterId)
    );
    const rawPages = (data && data.readChapter && Array.isArray(data.readChapter.pages))
      ? data.readChapter.pages
      : [];

    const pages = [];
    for (let i = 0; i < rawPages.length; i++) {
      const p = rawPages[i];
      const imgPath = typeof p === "string" ? p : (p && p.image);
      if (!imgPath) continue;
      pages.push({
        imageUrl: buildCdnUrl(imgPath),
        headers: {
          Referer: base + "/",
          "User-Agent": DEFAULT_UA
        }
      });
    }
    return { pages: pages };
  }
};
