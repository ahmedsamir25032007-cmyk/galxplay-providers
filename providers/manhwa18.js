/**
 * GalxPlay Manga Provider: Manhwa18 (18+ Full-Color Korean Manhwa)
 * Source: https://manhwa18.cc
 */

const DEFAULT_BASE_URL = "https://manhwa18.cc";
const DEFAULT_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

const MULTI_CATEGORIES = [
  { id: "genre:drama", name: "Drama" },
  { id: "genre:harem", name: "Harem" },
  { id: "genre:action", name: "Action" },
  { id: "genre:adult", name: "Adult" },
  { id: "genre:adventure", name: "Adventure" },
  { id: "genre:comedy", name: "Comedy" },
  { id: "genre:doujinshi", name: "Doujinshi" },
  { id: "genre:ecchi", name: "Ecchi" },
  { id: "genre:family", name: "Family" },
  { id: "genre:fantasy", name: "Fantasy" },
  { id: "genre:historical", name: "Historical" },
  { id: "genre:horror", name: "Horror" },
  { id: "genre:isekai", name: "Isekai" },
  { id: "genre:josei", name: "Josei" },
  { id: "genre:magic", name: "Magic" },
  { id: "genre:hentai", name: "Hentai" },
  { id: "genre:bl", name: "BL" },
  { id: "genre:gl", name: "GL" }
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

function parseManhwaItems(html, base) {
  const items = [];
  const seen = {};
  const chunks = String(html || "").split(/<div[^>]*class=["'][^"']*manga-item[^"']*["'][^>]*>/i);
  for (let i = 1; i < chunks.length; i++) {
    const block = chunks[i].slice(0, 1600);
    const linkM = block.match(/<a[^>]+href=["']((?:https?:\/\/[^"']+)?\/webtoon\/([^"'\/?#]+))["'][^>]*>/i);
    if (!linkM) continue;
    const url = toAbsoluteUrl(base, linkM[1]);
    const slug = linkM[2];
    if (seen[slug]) continue;
    seen[slug] = true;

    let title = "";
    const titleAttrM = linkM[0].match(/title=["']([^"']+)["']/i);
    if (titleAttrM) title = decodeHtml(titleAttrM[1]).trim();
    if (!title) {
      const h3M = block.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i);
      if (h3M) title = stripTags(h3M[1]);
    }
    if (!title) title = slug.replace(/-/g, " ");

    let poster = "";
    const dsM = block.match(/data-src=["']([^"']+)["']/i);
    const srcM = block.match(/<img[^>]+src=["']([^"']+)["']/i);
    if (dsM && dsM[1].indexOf("data:image") !== 0) poster = toAbsoluteUrl(base, dsM[1]);
    else if (srcM && srcM[1].indexOf("data:image") !== 0) poster = toAbsoluteUrl(base, srcM[1]);

    items.push({
      id: slug,
      title: title,
      url: url,
      posterUrl: poster,
      type: "SERIES",
      quality: "MANHWA"
    });
  }
  return items;
}

function buildCategoryUrl(base, categoryId, page) {
  const key = String(categoryId || "latest").trim().toLowerCase();
  const p = Math.max(1, Number(page) || 1);
  if (key === "trending") return base + "/webtoons/" + p + "?orderby=trending";
  if (key === "views") return base + "/webtoons/" + p + "?orderby=views";
  if (key === "completed") return p > 1 ? base + "/completed/" + p : base + "/completed";
  if (key.indexOf("genre:") === 0) {
    const slug = key.slice(6).trim();
    return p > 1 ? base + "/webtoon-genre/" + slug + "/" + p : base + "/webtoon-genre/" + slug;
  }
  return p > 1 ? base + "/webtoons/" + p : base + "/webtoons";
}

function buildMultiCategoryCards(base, posterPool) {
  return MULTI_CATEGORIES.map(function (c, idx) {
    return {
      id: c.id,
      title: c.name,
      url: base + "/galx-category/" + encodeURIComponent(c.id),
      posterUrl: posterPool.length ? posterPool[idx % posterPool.length] : "",
      type: "SERIES",
      quality: "18+"
    };
  });
}

async function fetchCategoryItems(base, categoryId, page, maxItems) {
  try {
    const res = await httpGet(buildCategoryUrl(base, categoryId, page), base + "/");
    const parsed = parseManhwaItems(res.body, base);
    return maxItems ? parsed.slice(0, maxItems) : parsed;
  } catch (e) {
    return [];
  }
}

const provider = {
  meta: {
    id: "manhwa18",
    name: "Manhwa18",
    version: "1.1.0",
    baseUrl: DEFAULT_BASE_URL,
    nsfw: true,
    posterStyle: "portrait",
    contentType: "manga"
  },

  async getHome(page) {
    const base = getBaseUrl();
    const p = Math.max(1, Number(page) || 1);
    const defs = [
      { title: "Latest 18+ Manhwa", id: "latest" },
      { title: "Trending Now", id: "trending" },
      { title: "Most Viewed", id: "views" },
      { title: "Uncensored", id: "genre:uncensored" },
      { title: "Romance", id: "genre:romance" },
      { title: "Completed", id: "completed" }
    ];

    const b1 = await Promise.all(
      defs.slice(0, 3).map(function (d) {
        return fetchCategoryItems(base, d.id, p, 18);
      })
    );
    const b2 = await Promise.all(
      defs.slice(3).map(function (d) {
        return fetchCategoryItems(base, d.id, p, 18);
      })
    );
    const batches = b1.concat(b2);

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
    const key = String(categoryId || "latest").trim().toLowerCase();
    const p = Math.max(1, Number(page) || 1);
    if (key === "multi_category") {
      if (p > 1) return { items: [] };
      const sample = await fetchCategoryItems(base, "trending", 1, 20);
      const pool = sample.map(function (x) { return x.posterUrl; }).filter(Boolean);
      return { items: buildMultiCategoryCards(base, pool) };
    }
    return { items: await fetchCategoryItems(base, key, p, 0) };
  },

  async search(query, page) {
    const base = getBaseUrl();
    const q = String(query || "").trim();
    if (!q) return { items: [] };
    const p = Math.max(1, Number(page) || 1);
    const url = base + "/search?q=" + encodeURIComponent(q) + (p > 1 ? "&page=" + p : "");
    const res = await httpGet(url, base + "/");
    return { items: parseManhwaItems(res.body, base) };
  },

  async getDetails(mediaUrl) {
    const base = getBaseUrl();
    const url = toAbsoluteUrl(base, mediaUrl);
    const res = await httpGet(url, base + "/");
    const html = res.body || "";

    const h1M = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const title = h1M ? stripTags(h1M[1]).replace(/^18\+\s*/i, "").trim() : "Manhwa";

    let posterUrl = "";
    const sumImgM = html.match(/summary_image[\s\S]{0,400}?<img[^>]+(?:data-src|src)=["']([^"']+)["']/i);
    const ogImgM = html.match(/property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
    if (sumImgM && sumImgM[1].indexOf("data:image") !== 0) posterUrl = toAbsoluteUrl(base, sumImgM[1]);
    else if (ogImgM) posterUrl = toAbsoluteUrl(base, ogImgM[1]);

    let synopsis = "";
    const synM = html.match(/class=["'][^"']*panel-story-description[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)
      || html.match(/class=["'][^"']*description-summary[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
    if (synM) synopsis = stripTags(synM[1]).replace(/^Summary\s*:?\s*/i, "").trim();

    const genres = [];
    const genreRe = /href=["'][^"']*\/webtoon-genre\/[^"']+["'][^>]*>([\s\S]*?)<\/a>/gi;
    let gm;
    while ((gm = genreRe.exec(html)) !== null) {
      const g = stripTags(gm[1]);
      if (g && genres.indexOf(g) === -1) genres.push(g);
    }

    const episodes = [];
    const seen = {};
    const chRe = /<a[^>]+class=["'][^"']*chapter-name[^"']*["'][^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let cm;
    while ((cm = chRe.exec(html)) !== null) {
      const chUrl = toAbsoluteUrl(base, cm[1]);
      if (seen[chUrl]) continue;
      seen[chUrl] = true;
      const chTitle = stripTags(cm[2]) || "Chapter " + (episodes.length + 1);
      const numM = chTitle.match(/(\d+)/);
      episodes.push({
        id: "ch_" + episodes.length,
        season: 1,
        number: numM ? parseInt(numM[1], 10) : episodes.length + 1,
        title: chTitle,
        url: chUrl
      });
    }

    const slugM = url.match(/\/webtoon\/([^\/?#]+)/i);
    return {
      item: {
        id: slugM ? slugM[1] : url,
        title: title,
        url: url,
        posterUrl: posterUrl,
        type: "SERIES",
        genres: genres,
        synopsis: synopsis
      },
      episodes: episodes
    };
  },

  async getPages(chapterUrl) {
    const base = getBaseUrl();
    const url = toAbsoluteUrl(base, chapterUrl);
    const res = await httpGet(url, base + "/");
    const html = res.body || "";

    const contentM = html.match(/<div[^>]*class=["'][^"']*read-content[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
    const scopeHtml = contentM ? contentM[1] : html;

    const pages = [];
    const seen = {};
    const imgRe = /<img[^>]+(?:data-src|src)=["'](https?:\/\/[^"']+\.(?:jpe?g|png|webp)(?:\?[^"']*)?)["']/gi;
    let m;
    while ((m = imgRe.exec(scopeHtml)) !== null) {
      const u = m[1].trim();
      if (seen[u] || /logo|banner|avatar|icon|favicon/i.test(u)) continue;
      seen[u] = true;
      pages.push({
        imageUrl: u,
        headers: {
          Referer: base + "/",
          "User-Agent": DEFAULT_UA
        }
      });
    }
    return { pages: pages };
  }
};
