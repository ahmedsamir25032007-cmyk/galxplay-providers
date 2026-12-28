/**
 * GalxPlay Manga Provider: MangaDot (Ultra-Fast JSON API + Zero-Referer WebP)
 * Source: https://mangadot.net
 */

const DEFAULT_BASE_URL = "https://mangadot.net";
const DEFAULT_ICON_URL =
  "https://www.google.com/s2/favicons?domain=mangadot.net&sz=128";
const DEFAULT_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

const MULTI_CATEGORIES = [
  { id: "genre:Action", name: "Action" },
  { id: "genre:Adventure", name: "Adventure" },
  { id: "genre:Comedy", name: "Comedy" },
  { id: "genre:Drama", name: "Drama" },
  { id: "genre:Fantasy", name: "Fantasy" },
  { id: "genre:Horror", name: "Horror" },
  { id: "genre:Mystery", name: "Mystery" },
  { id: "genre:Psychological", name: "Psychological" },
  { id: "genre:Romance", name: "Romance" },
  { id: "genre:Sci-Fi", name: "Sci-Fi" },
  { id: "genre:Slice of Life", name: "Slice of Life" },
  { id: "genre:Sports", name: "Sports" },
  { id: "genre:Supernatural", name: "Supernatural" },
  { id: "genre:Thriller", name: "Thriller" },
  { id: "genre:Isekai", name: "Isekai" },
  { id: "genre:Martial Arts", name: "Martial Arts" },
  { id: "genre:School Life", name: "School Life" },
  { id: "genre:Seinen", name: "Seinen" },
  { id: "genre:Shoujo", name: "Shoujo" },
  { id: "genre:Shounen", name: "Shounen" }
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

function decodeHtml(str) {
  return String(str || "")
    .replace(/&#x([0-9a-fA-F]+);/g, function (_, h) { return String.fromCharCode(parseInt(h, 16)); })
    .replace(/&#(\d+);/g, function (_, d) { return String.fromCharCode(parseInt(d, 10)); })
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function resolveUrl(rawUrl, base) {
  const u = String(rawUrl || "").trim();
  if (!u) return "";
  if (u.indexOf("//") === 0) return "https:" + u;
  if (/^https?:\/\//i.test(u)) return u;
  if (u.charAt(0) === "/") return base + u;
  return base + "/" + u;
}

async function fetchRaw(url, accept) {
  const raw = await host.httpGet(url, JSON.stringify({
    "User-Agent": DEFAULT_UA,
    Accept: accept || "application/json, text/html, */*;q=0.8"
  }));
  const res = parseHostResponse(raw, url);
  return res && res.body ? String(res.body) : "";
}

async function fetchJson(url) {
  const body = await fetchRaw(url, "application/json, text/plain, */*");
  if (!body) return null;
  try { return JSON.parse(body); } catch (e) { return null; }
}

function isSafeMangaObj(m) {
  if (!m || m.is_adult === true) return false;
  const rating = String(m.content_rating || "").toLowerCase();
  return rating !== "pornographic" && rating !== "erotica";
}

function mapQuality(m) {
  if (m && m.is_longstrip) return "MANHWA";
  const origin = String((m && m.country_of_origin) || "").toUpperCase();
  if (origin === "KR") return "MANHWA";
  if (origin === "CN") return "MANHUA";
  return "MANGA";
}

function mapItem(m, base) {
  return {
    id: String(m.id),
    title: String(m.title || m.title_romanized || "Manga").trim(),
    url: base + "/manga/" + encodeURIComponent(String(m.id)),
    posterUrl: m.photo ? resolveUrl(m.photo, base) : "",
    type: "SERIES",
    quality: mapQuality(m)
  };
}

function buildMultiCategoryCards(base, posterPool) {
  const pool = (posterPool || []).filter(Boolean);
  return MULTI_CATEGORIES.map(function (c, i) {
    return {
      id: c.id,
      title: c.name,
      url: base + "/search?genres=" + encodeURIComponent(c.id.slice(6)),
      posterUrl: pool.length > 0 ? pool[i % pool.length] : "",
      type: "SERIES",
      quality: "GENRE"
    };
  });
}

async function fetchSearchApi(base, params) {
  const data = await fetchJson(base + "/api/search?" + params);
  const raw = data && Array.isArray(data.manga_list) ? data.manga_list : [];
  const items = raw.filter(isSafeMangaObj).map(function (m) { return mapItem(m, base); });
  const pg = (data && data.pagination) || {};
  const hasNext = Boolean(
    pg.current_page && pg.total_pages && Number(pg.current_page) < Number(pg.total_pages)
  );
  return { items: items, hasNextPage: hasNext };
}

const provider = {
  meta: {
    id: "mangadot",
    name: "MangaDot",
    version: "1.0.0",
    baseUrl: DEFAULT_BASE_URL,
    iconUrl: DEFAULT_ICON_URL,
    nsfw: false,
    posterStyle: "portrait",
    contentType: "manga"
  },

  async getHome(page) {
    const base = getBaseUrl();
    const p = Math.max(1, Number(page) || 1);
    const categories = [];

    const action = await fetchSearchApi(base, "genres=Action&page=" + p);
    const fantasy = await fetchSearchApi(base, "genres=Fantasy&page=" + p);
    if (action.items.length > 0) categories.push({ title: "Action Picks", id: "genre:Action", items: action.items });
    if (fantasy.items.length > 0) categories.push({ title: "Fantasy Worlds", id: "genre:Fantasy", items: fantasy.items });

    if (p === 1) {
      const shounen = await fetchSearchApi(base, "genres=Shounen&page=1");
      if (shounen.items.length > 0) categories.push({ title: "Shounen Hits", id: "genre:Shounen", items: shounen.items });
      const posters = action.items.concat(fantasy.items).map(function (it) { return it.posterUrl; }).filter(Boolean);
      categories.push({ title: "Browse Genres", id: "genres", items: buildMultiCategoryCards(base, posters) });
    }
    return { categories: categories };
  },

  async getCategory(categoryId, page) {
    const base = getBaseUrl();
    const p = Math.max(1, Number(page) || 1);
    if (String(categoryId).indexOf("genre:") === 0) {
      const genre = String(categoryId).slice(6);
      return await fetchSearchApi(base, "genres=" + encodeURIComponent(genre) + "&page=" + p);
    }
    return await fetchSearchApi(base, "page=" + p);
  },

  async search(query, page) {
    const base = getBaseUrl();
    const q = String(query || "").trim();
    const p = Math.max(1, Number(page) || 1);
    if (!q) return { items: [], hasNextPage: false };
    return await fetchSearchApi(base, "search=" + encodeURIComponent(q) + "&page=" + p);
  },

  async getDetails(mediaUrl) {
    const base = getBaseUrl();
    const idM = String(mediaUrl || "").match(/\/manga\/(\d+)/);
    const mangaId = idM ? idM[1] : String(mediaUrl || "").replace(/[^0-9]/g, "");
    const url = base + "/manga/" + encodeURIComponent(mangaId);

    const apiData = await fetchJson(base + "/api/manga/" + encodeURIComponent(mangaId));
    const m = (apiData && apiData.manga) ? apiData.manga : {};
    const html = await fetchRaw(url, "text/html,application/xhtml+xml,*/*;q=0.8");

    // Extract chapter links, preferring labeled chapter rows over "Start Reading" duplicate
    const chMap = {};
    const order = [];
    const aRe = /<a\b([^>]*href="(\/chapter\/\d+[^"]*)"[^>]*)>([\s\S]*?)<\/a>/gi;
    let am;
    while ((am = aRe.exec(html)) !== null) {
      const attrs = am[1];
      const href = am[2];
      const innerText = decodeHtml(am[3].replace(/<[^>]+>/g, " "));
      const chIdM = href.match(/\/chapter\/(\d+)/);
      if (!chIdM) continue;
      const cid = chIdM[1];
      const ariaM = attrs.match(/aria-label="([^"]+)"/i);
      const aria = ariaM ? decodeHtml(ariaM[1]).replace(/,\s*(?:un)?read$/i, "").trim() : "";
      const label = aria || (innerText && innerText.toLowerCase() !== "start reading" ? innerText : "");
      if (!label) continue;

      if (!chMap[cid]) {
        order.push(cid);
        const nm = label.match(/(?:Ch\.?|Chapter)\s*(\d+(?:\.\d+)?)/i) || label.match(/(\d+(?:\.\d+)?)/);
        chMap[cid] = {
          id: cid,
          season: 1,
          number: nm ? Math.floor(parseFloat(nm[1]) || 0) : 0,
          title: label.replace(/^Ch\.\s*/i, "Chapter "),
          url: resolveUrl(href, base),
          airDate: ""
        };
      }
    }

    const episodes = order.map(function (cid) { return chMap[cid]; });
    const genres = Array.isArray(m.genres)
      ? m.genres.map(function (g) { return typeof g === "string" ? g : (g && g.name ? g.name : ""); }).filter(Boolean).slice(0, 12)
      : [];

    return {
      item: {
        id: mangaId,
        title: String(m.title || m.title_romanized || "Manga").trim(),
        url: url,
        posterUrl: m.photo ? resolveUrl(m.photo, base) : "",
        type: "SERIES",
        quality: mapQuality(m),
        genres: genres,
        synopsis: String(m.description || "").trim()
      },
      episodes: episodes
    };
  },

  async getPages(chapterUrl) {
    const base = getBaseUrl();
    const url = resolveUrl(chapterUrl, base);
    const html = await fetchRaw(url, "text/html,application/xhtml+xml,*/*;q=0.8");
    const raw = html.match(/\/chapters\/manga_\d+\/[^"'\s<>\\]+\.(?:webp|jpg|jpeg|png)/gi) || [];
    const seen = {};
    const list = [];

    for (let i = 0; i < raw.length; i++) {
      const full = resolveUrl(raw[i], base);
      if (seen[full]) continue;
      seen[full] = true;
      const numM = raw[i].match(/(\d+)\.(?:webp|jpg|jpeg|png)$/i);
      list.push({
        num: numM ? parseInt(numM[1], 10) : i,
        url: full
      });
    }

    list.sort(function (a, b) { return a.num - b.num; });
    return {
      pages: list.map(function (p) {
        return {
          imageUrl: p.url,
          headers: { "User-Agent": DEFAULT_UA }
        };
      })
    };
  }
};
