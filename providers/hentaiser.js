/**
 * GalxPlay Manga Provider: Hentaiser (High-Speed 18+ JSON API Manga & Doujinshi)
 * App: https://app.hentaiser.app | API: https://api.hentaiser.app/v1
 */

const DEFAULT_API_URL = "https://api.hentaiser.app/v1";
const APP_ORIGIN = "https://app.hentaiser.app";
const DEFAULT_MEDIA_HOST = "https://media.hentaiser.app";
const DEFAULT_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

const MULTI_CATEGORIES = [
  { id: "tag:english", name: "English" },
  { id: "tag:uncensored", name: "Uncensored" },
  { id: "tag:korean", name: "Korean" },
  { id: "tag:chinese", name: "Chinese" },
  { id: "tag:3d", name: "3D" },
  { id: "tag:ahegao", name: "Ahegao" },
  { id: "tag:bigbreasts", name: "Big Breasts" },
  { id: "tag:bigass", name: "Big Ass" },
  { id: "tag:bikini", name: "Bikini" },
  { id: "tag:bondage", name: "Bondage" },
  { id: "tag:bunny", name: "Bunny" },
  { id: "tag:catgirl", name: "Catgirl" },
  { id: "tag:cheating", name: "Cheating" },
  { id: "tag:darkskin", name: "Dark Skin" },
  { id: "tag:elf", name: "Elf" },
  { id: "tag:femdom", name: "Femdom" }
];

function stripTrailingSlash(url) {
  return String(url || "").trim().replace(/\/+$/, "");
}

function getApiBase() {
  let raw = "";
  try {
    if (typeof BASE_URL_OVERRIDE === "string" && BASE_URL_OVERRIDE.trim()) {
      raw = stripTrailingSlash(BASE_URL_OVERRIDE);
    }
  } catch (e) {}
  if (!raw) {
    try {
      if (provider && provider.meta && provider.meta.baseUrl) {
        raw = stripTrailingSlash(provider.meta.baseUrl);
      }
    } catch (e) {}
  }
  if (!raw) return DEFAULT_API_URL;
  if (/\/v\d+$/i.test(raw)) return raw;
  return raw + "/v1";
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
  const url = getApiBase() + path;
  const headers = {
    "User-Agent": DEFAULT_UA,
    Accept: "application/json, text/plain, */*",
    Origin: APP_ORIGIN,
    Referer: APP_ORIGIN + "/"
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

function toFastCdnUrl(url) {
  const clean = String(url || "").trim();
  if (!clean || !/^https?:\/\//i.test(clean)) return clean;
  if (clean.indexOf("i0.wp.com/") !== -1) return clean;
  const noScheme = clean.replace(/^https?:\/\//i, "");
  return "https://i0.wp.com/" + noScheme + "?strip=all&quality=82";
}

function buildMediaUrl(hostUrl, path, hiRes) {
  const p = String(path || "").trim();
  if (!p) return "";
  let full = /^https?:\/\//i.test(p)
    ? p
    : stripTrailingSlash(hostUrl || DEFAULT_MEDIA_HOST) + (p.charAt(0) === "/" ? p : "/" + p);
  if (hiRes) {
    full = full.replace(/-xs(\.[a-z0-9]+)(\?.*)?$/i, "$1$2");
  }
  return toFastCdnUrl(full);
}

function extractGid(mediaUrl) {
  const s = String(mediaUrl || "").trim();
  const m = s.match(/\/book\/([a-z0-9_-]+)/i) || s.match(/\/books\/([a-z0-9_-]+)/i);
  if (m) return m[1];
  return s.replace(/^.*\/+/, "").split(/[?#]/)[0];
}

function mapBookToItem(book) {
  if (!book || !book.gid) return null;
  const gid = String(book.gid).trim();
  const rate = book.rates && String(book.rates) !== "0" ? "★ " + book.rates : "MANGA";
  return {
    id: gid,
    title: String(book.title || "Gallery").trim(),
    url: APP_ORIGIN + "/book/" + gid,
    posterUrl: buildMediaUrl(book.host, book.cover, false),
    type: "SERIES",
    quality: rate
  };
}

function mapBooksList(data, limit) {
  const arr = Array.isArray(data)
    ? data
    : (data && Array.isArray(data.books) ? data.books : []);
  const items = [];
  const seen = {};
  const max = limit && limit > 0 ? Math.min(arr.length, limit) : arr.length;
  for (let i = 0; i < arr.length && items.length < max; i++) {
    const mapped = mapBookToItem(arr[i]);
    if (!mapped || seen[mapped.id]) continue;
    seen[mapped.id] = true;
    items.push(mapped);
  }
  return items;
}

function buildCategoryApiPath(categoryId, page) {
  const key = String(categoryId || "sort:dt").trim().toLowerCase();
  const p = Math.max(1, Number(page) || 1);
  if (key === "hot") return "/books/hot";
  if (key.indexOf("sort:") === 0) {
    const field = key.slice(5).trim() || "dt";
    return "/books?sort=" + encodeURIComponent(field) + "&page=" + p;
  }
  if (key.indexOf("tag:") === 0) {
    const slug = key.slice(4).trim();
    return "/books?tags=" + encodeURIComponent(slug) + "&field=dt&order=desc&page=" + p;
  }
  return "/books?sort=dt&page=" + p;
}

function buildMultiCategoryCards(posterPool) {
  return MULTI_CATEGORIES.map(function (c, idx) {
    return {
      id: c.id,
      title: c.name,
      url: APP_ORIGIN + "/galx-category/" + encodeURIComponent(c.id),
      posterUrl: posterPool.length ? posterPool[idx % posterPool.length] : "",
      type: "SERIES",
      quality: "18+"
    };
  });
}

async function fetchCategoryItems(categoryId, page, limit) {
  try {
    const key = String(categoryId || "sort:dt").trim().toLowerCase();
    const p = Math.max(1, Number(page) || 1);
    if (key === "hot" && p > 1) return [];
    const data = await apiGetJson(buildCategoryApiPath(key, p));
    return mapBooksList(data, limit);
  } catch (e) {
    return [];
  }
}

const provider = {
  meta: {
    id: "hentaiser",
    name: "Hentaiser",
    version: "1.0.2",
    baseUrl: DEFAULT_API_URL,
    nsfw: true,
    posterStyle: "portrait",
    contentType: "manga"
  },

  async getHome(page) {
    const p = Math.max(1, Number(page) || 1);
    const defs = [
      { title: "Hot Right Now", id: "hot" },
      { title: "Latest Releases", id: "sort:dt" },
      { title: "Most Viewed", id: "sort:views" },
      { title: "Top Rated", id: "sort:rates" },
      { title: "Most Liked", id: "sort:likes" },
      { title: "English Translated", id: "tag:english" },
      { title: "Uncensored", id: "tag:uncensored" }
    ];

    const batches = await Promise.all(
      defs.map(function (d) {
        return fetchCategoryItems(d.id, p, 20);
      })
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
      items: buildMultiCategoryCards(posterPool)
    });
    return { sections: sections };
  },

  async getCategory(categoryId, page) {
    const key = String(categoryId || "sort:dt").trim().toLowerCase();
    const p = Math.max(1, Number(page) || 1);
    if (key === "multi_category") {
      if (p > 1) return { items: [] };
      const sample = await fetchCategoryItems("hot", 1, 20);
      const pool = sample.map(function (x) { return x.posterUrl; }).filter(Boolean);
      return { items: buildMultiCategoryCards(pool) };
    }
    return { items: await fetchCategoryItems(key, p, 0) };
  },

  async search(query, page) {
    const q = String(query || "").trim();
    if (q.length < 2) return { items: [] };
    const p = Math.max(1, Number(page) || 1);
    const data = await apiGetJson(
      "/books?field=title&query=" + encodeURIComponent(q) + "&page=" + p + "&sort=dt&order=desc"
    );
    return { items: mapBooksList(data, 0) };
  },

  async getDetails(mediaUrl) {
    const gid = extractGid(mediaUrl);
    const url = APP_ORIGIN + "/book/" + gid;
    const data = await apiGetJson("/books/" + encodeURIComponent(gid));
    if (!data || !data.gid) {
      return {
        item: { id: gid, title: "Gallery", url: url, posterUrl: "", type: "SERIES", quality: "MANGA", genres: [], synopsis: "" },
        episodes: []
      };
    }

    const genres = String(data.tags || "")
      .split("|")
      .map(function (t) { return t.trim(); })
      .filter(function (t) { return t && t.toLowerCase() !== "untagged"; })
      .slice(0, 12);

    const totalPages = Number(data.pages) || 0;
    const statsParts = [];
    if (data.lang) statsParts.push("Language: " + data.lang);
    if (totalPages) statsParts.push(totalPages + " pages");
    if (data.rates) statsParts.push("Rating: " + data.rates + "/5");
    if (data.views) statsParts.push(data.views + " views");
    const desc = String(data.description || "").trim();
    const synopsis = desc ? desc + (statsParts.length ? "\n\n" + statsParts.join(" · ") : "") : statsParts.join(" · ");

    return {
      item: {
        id: String(data.gid),
        title: String(data.title || "Gallery").trim(),
        url: url,
        posterUrl: buildMediaUrl(data.host, data.cover, false),
        type: "SERIES",
        quality: "MANGA",
        genres: genres,
        synopsis: synopsis
      },
      episodes: [
        {
          id: "full_" + data.gid,
          season: 1,
          number: 1,
          title: totalPages ? "Read Full Gallery (" + totalPages + " Pages)" : "Read Full Gallery",
          url: url
        }
      ]
    };
  },

  async getPages(chapterUrl) {
    const gid = extractGid(chapterUrl);
    const data = await apiGetJson("/books/" + encodeURIComponent(gid) + "/pages");
    if (!data || !Array.isArray(data.pages)) return { pages: [] };
    const mediaHost = data.host || DEFAULT_MEDIA_HOST;
    const pages = [];
    for (let i = 0; i < data.pages.length; i++) {
      const img = buildMediaUrl(mediaHost, data.pages[i], false);
      if (!img) continue;
      pages.push({
        imageUrl: img,
        headers: {
          "User-Agent": DEFAULT_UA
        }
      });
    }
    return { pages: pages };
  }
};
