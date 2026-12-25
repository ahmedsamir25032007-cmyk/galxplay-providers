/**
 * GalxPlay Manga Provider: Hentai20 (18+ Full-Color Manhwa & Manga)
 * Source: https://hentai20.io
 */

const DEFAULT_BASE_URL = "https://hentai20.io";
const DEFAULT_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

const MULTI_CATEGORIES = [
  { id: "genre:manhwa-hentai-26", name: "Manhwa Hentai" },
  { id: "genre:manga-hentai-902", name: "Manga Hentai" },
  { id: "genre:uncensored", name: "Uncensored" },
  { id: "genre:romance", name: "Romance" },
  { id: "genre:harem", name: "Harem" },
  { id: "genre:drama", name: "Drama" },
  { id: "genre:ecchi", name: "Ecchi" },
  { id: "genre:fantasy", name: "Fantasy" },
  { id: "genre:action", name: "Action" },
  { id: "genre:adventure", name: "Adventure" },
  { id: "genre:comedy", name: "Comedy" },
  { id: "genre:doujinshi", name: "Doujinshi" },
  { id: "genre:adult", name: "Adult" },
  { id: "genre:school-life", name: "School Life" },
  { id: "genre:historical", name: "Historical" },
  { id: "genre:gl", name: "GL / Yuri" }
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
    .replace(/&#39;|&#x27;|&#8217;/g, "'")
    .replace(/&#038;/g, "&")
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

function parseMangaStreamCards(html, base) {
  const items = [];
  const seen = {};
  const str = String(html || "");

  let chunks = str.split(/<div[^>]*class=["'][^"']*\bbsx\b[^"']*["'][^>]*>/i);
  if (chunks.length <= 1) {
    chunks = str.split(/<div[^>]*class=["'][^"']*\buta\b[^"']*["'][^>]*>/i);
  }

  for (let i = 1; i < chunks.length; i++) {
    const block = chunks[i].slice(0, 1800);
    const linkM = block.match(/href=["'](https?:\/\/[^"']+\/manga\/([^"'/?#]+)\/?)["']/i);
    if (!linkM) continue;
    const url = linkM[1];
    const slug = linkM[2];
    if (!slug || seen[slug]) continue;
    seen[slug] = true;

    let title = "";
    const ttM = block.match(/class=["'][^"']*\btt\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
    const titleAttrM = block.match(/title=["']([^"']+)["']/i);
    if (ttM) title = stripTags(ttM[1]);
    else if (titleAttrM) title = decodeHtml(titleAttrM[1]).trim();
    if (!title) title = slug.replace(/-/g, " ");

    let poster = "";
    const dsM = block.match(/data-src=["'](https?:\/\/[^"']+)["']/i);
    const srcM = block.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i);
    if (dsM && dsM[1].indexOf("data:image") !== 0) poster = dsM[1];
    else if (srcM && srcM[1].indexOf("data:image") !== 0) poster = srcM[1];

    const typeM = block.match(/class=["'][^"']*type\s+(Manhwa|Manga|Manhua|Comic|Doujinshi)[^"']*["']/i);
    items.push({
      id: slug,
      title: title,
      url: url,
      posterUrl: poster,
      type: "SERIES",
      quality: typeM ? typeM[1].toUpperCase() : "MANHWA"
    });
  }
  return items;
}

function buildCategoryUrl(base, categoryId, page) {
  const key = String(categoryId || "popular").trim().toLowerCase();
  const p = Math.max(1, Number(page) || 1);
  if (key === "popular") return base + "/manga/?page=" + p + "&order=popular";
  if (key === "latest") return base + "/manga/?page=" + p + "&order=update";
  if (key === "new") return base + "/manga/?page=" + p + "&order=latest";
  if (key === "completed") return base + "/manga/?page=" + p + "&status=completed&order=popular";
  if (key.indexOf("genre:") === 0) {
    const slug = key.slice(6).trim();
    return p > 1 ? base + "/genres/" + slug + "/page/" + p + "/" : base + "/genres/" + slug + "/";
  }
  return base + "/manga/?page=" + p + "&order=popular";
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
    const parsed = parseMangaStreamCards(res.body, base);
    return maxItems ? parsed.slice(0, maxItems) : parsed;
  } catch (e) {
    return [];
  }
}

const provider = {
  meta: {
    id: "hentai20",
    name: "Hentai20",
    version: "1.0.0",
    baseUrl: DEFAULT_BASE_URL,
    nsfw: true,
    posterStyle: "portrait",
    contentType: "manga"
  },

  async getHome(page) {
    const base = getBaseUrl();
    const p = Math.max(1, Number(page) || 1);
    const defs = [
      { title: "Popular 18+ Manhwa", id: "popular" },
      { title: "Latest Updates", id: "latest" },
      { title: "New Releases", id: "new" },
      { title: "Uncensored", id: "genre:uncensored" },
      { title: "Manhwa Hentai", id: "genre:manhwa-hentai-26" },
      { title: "Manga Hentai", id: "genre:manga-hentai-902" },
      { title: "Completed", id: "completed" }
    ];

    const batches = await Promise.all(
      defs.map(function (d) {
        return fetchCategoryItems(base, d.id, p, 18);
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
      items: buildMultiCategoryCards(base, posterPool)
    });
    return { sections: sections };
  },

  async getCategory(categoryId, page) {
    const base = getBaseUrl();
    const key = String(categoryId || "popular").trim().toLowerCase();
    const p = Math.max(1, Number(page) || 1);
    if (key === "multi_category") {
      if (p > 1) return { items: [] };
      const sample = await fetchCategoryItems(base, "popular", 1, 20);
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
    const url = p > 1
      ? base + "/page/" + p + "/?s=" + encodeURIComponent(q)
      : base + "/?s=" + encodeURIComponent(q);
    const res = await httpGet(url, base + "/");
    return { items: parseMangaStreamCards(res.body, base) };
  },

  async getDetails(mediaUrl) {
    const base = getBaseUrl();
    const url = toAbsoluteUrl(base, mediaUrl);
    const res = await httpGet(url, base + "/");
    const html = res.body || "";

    const h1M = html.match(/<h1[^>]*class=["'][^"']*entry-title[^"']*["'][^>]*>([\s\S]*?)<\/h1>/i)
      || html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const title = h1M ? stripTags(h1M[1]) : "Manhwa";

    let posterUrl = "";
    const thumbM = html.match(/class=["'][^"']*thumb[^"']*["'][^>]*>[\s\S]{0,400}?<img[^>]+(?:data-src|src)=["'](https?:\/\/[^"']+)["']/i);
    const ogM = html.match(/property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
    if (thumbM) posterUrl = thumbM[1];
    else if (ogM) posterUrl = ogM[1];

    let synopsis = "";
    const synM = html.match(/class=["'][^"']*entry-content[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
    if (synM) synopsis = stripTags(synM[1]);

    const genres = [];
    const genreRe = /href=["'][^"']*\/genres\/[^"']+["'][^>]*>([\s\S]*?)<\/a>/gi;
    let gm;
    while ((gm = genreRe.exec(html)) !== null) {
      const g = stripTags(gm[1]);
      if (g && genres.indexOf(g) === -1) genres.push(g);
      if (genres.length >= 10) break;
    }

    const episodes = [];
    const seen = {};
    const chBoxM = html.match(/id=["']chapterlist["'][\s\S]*?<\/ul>/i);
    const scopeHtml = chBoxM ? chBoxM[0] : html;
    const chRe = /<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let cm;
    while ((cm = chRe.exec(scopeHtml)) !== null) {
      const chUrl = cm[1];
      if (!/chapter/i.test(chUrl) || seen[chUrl]) continue;
      seen[chUrl] = true;
      const numSpan = cm[2].match(/class=["'][^"']*chapternum[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);
      const chTitle = numSpan ? stripTags(numSpan[1]) : stripTags(cm[2]) || "Chapter " + (episodes.length + 1);
      const numM = chTitle.match(/(\d+)/);
      episodes.push({
        id: "ch_" + episodes.length,
        season: 1,
        number: numM ? parseInt(numM[1], 10) : episodes.length + 1,
        title: chTitle,
        url: chUrl
      });
    }

    const slugM = url.match(/\/manga\/([^/?#]+)/i);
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

    const pages = [];
    const seen = {};

    const tsM = html.match(/ts_reader\.run\(\s*(\{[\s\S]*?\})\s*\);?/);
    if (tsM) {
      try {
        const cfg = JSON.parse(tsM[1]);
        const sources = Array.isArray(cfg.sources) ? cfg.sources : [];
        const imgs = sources[0] && Array.isArray(sources[0].images) ? sources[0].images : [];
        for (let i = 0; i < imgs.length; i++) {
          const u = String(imgs[i] || "").trim();
          if (!u || seen[u]) continue;
          seen[u] = true;
          pages.push({
            imageUrl: u,
            headers: {
              Referer: base + "/",
              "User-Agent": DEFAULT_UA
            }
          });
        }
      } catch (e) {}
    }

    if (!pages.length) {
      const readerM = html.match(/id=["']readerarea["'][^>]*>([\s\S]*?)<\/div>/i);
      const scopeHtml = readerM ? readerM[1] : html;
      const imgRe = /<img[^>]+(?:data-src|src)=["'](https?:\/\/[^"']+\.(?:jpe?g|png|webp)(?:\?[^"']*)?)["']/gi;
      let m;
      while ((m = imgRe.exec(scopeHtml)) !== null) {
        const u = m[1];
        if (seen[u] || /logo|icon|avatar|banner/i.test(u)) continue;
        seen[u] = true;
        pages.push({
          imageUrl: u,
          headers: {
            Referer: base + "/",
            "User-Agent": DEFAULT_UA
          }
        });
      }
    }

    return { pages: pages };
  }
};
