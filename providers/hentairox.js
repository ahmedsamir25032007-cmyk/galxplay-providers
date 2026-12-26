/**
 * GalxPlay Manga Provider: HentaiRox (18+ Manga, Doujinshi & Western)
 * Source: https://hentairox.com
 */

const DEFAULT_BASE_URL = "https://hentairox.com";
const DEFAULT_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

const MULTI_CATEGORIES = [
  { id: "q:full color", name: "Full Color" },
  { id: "q:uncensored", name: "Uncensored" },
  { id: "q:milf", name: "MILF" },
  { id: "q:big breasts", name: "Big Breasts" },
  { id: "q:schoolgirl", name: "Schoolgirl" },
  { id: "q:harem", name: "Harem" },
  { id: "q:stockings", name: "Stockings" },
  { id: "q:cheating", name: "Cheating" },
  { id: "q:teacher", name: "Teacher" },
  { id: "q:glasses", name: "Glasses" },
  { id: "q:yuri", name: "Yuri" },
  { id: "q:ahegao", name: "Ahegao" },
  { id: "q:femdom", name: "Femdom" },
  { id: "q:paizuri", name: "Paizuri" },
  { id: "q:romance", name: "Romance" },
  { id: "q:netorare", name: "Netorare" }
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

function upgradeToHiResCover(url) {
  return String(url || "").replace(/\/thumb\.(jpe?g|png|webp)(\?.*)?$/i, "/cover.$1$2");
}

function parseGalleries(html, base) {
  const items = [];
  const seen = {};
  const str = String(html || "");
  let chunks = str.split(/<article[^>]*class=["'][^"']*hr-home-card[^"']*["'][^>]*>/i);
  if (chunks.length <= 1) chunks = str.split(/<div[^>]*class=["'][^"']*\bthumb\b[^"']*["'][^>]*>/i);

  for (let i = 1; i < chunks.length; i++) {
    const block = chunks[i].slice(0, 1600);
    const linkM = block.match(/href=["'](\/gallery\/(\d+)\/?)["']/i);
    if (!linkM) continue;
    const id = linkM[2];
    if (seen[id]) continue;
    seen[id] = true;

    let poster = "";
    const dsM = block.match(/data-src=["'](https?:\/\/[^"']+)["']/i);
    const srcM = block.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i);
    if (dsM) poster = upgradeToHiResCover(dsM[1]);
    else if (srcM) poster = upgradeToHiResCover(srcM[1]);

    let title = "";
    const titleM = block.match(/<h2[^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i);
    const ariaM = block.match(/aria-label=["']Open\s+([^"']+)["']/i);
    if (titleM) title = stripTags(titleM[1]);
    else if (ariaM) title = decodeHtml(ariaM[1]).trim();
    if (!title) title = "Gallery #" + id;

    const catM = block.match(/\/category\/([^/"']+)\/["'][^>]*>([\s\S]*?)<\/a>/i);
    items.push({
      id: id,
      title: title,
      url: toAbsoluteUrl(base, linkM[1]),
      posterUrl: poster,
      type: "SERIES",
      quality: catM ? stripTags(catM[2]).toUpperCase() : "18+"
    });
  }
  return items;
}

function buildCategoryUrl(base, categoryId, page) {
  const key = String(categoryId || "latest").trim();
  const p = Math.max(1, Number(page) || 1);
  if (key === "popular") return p > 1 ? base + "/popular/?page=" + p : base + "/popular/";
  if (key.indexOf("cat:") === 0) {
    const slug = key.slice(4).trim();
    return p > 1 ? base + "/category/" + slug + "/?page=" + p : base + "/category/" + slug + "/";
  }
  if (key.indexOf("lang:") === 0) {
    const slug = key.slice(5).trim();
    return p > 1 ? base + "/language/" + slug + "/?page=" + p : base + "/language/" + slug + "/";
  }
  if (key.indexOf("q:") === 0) {
    const term = key.slice(2).trim();
    return base + "/search/?q=" + encodeURIComponent(term) + (p > 1 ? "&page=" + p : "");
  }
  return p > 1 ? base + "/?page=" + p : base + "/";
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

async function fetchCategoryItems(base, categoryId, page) {
  try {
    const res = await httpGet(buildCategoryUrl(base, categoryId, page), base + "/");
    return parseGalleries(res.body, base);
  } catch (e) {
    return [];
  }
}

const provider = {
  meta: {
    id: "hentairox",
    name: "HentaiRox",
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
      { title: "Latest 18+ Releases", id: "latest" },
      { title: "Manga", id: "cat:manga" },
      { title: "Doujinshi", id: "cat:doujinshi" },
      { title: "Western Comics", id: "cat:western" },
      { title: "English Translated", id: "lang:english" },
      { title: "Full Color", id: "q:full color" },
      { title: "Uncensored", id: "q:uncensored" }
    ];

    const batches = await Promise.all(
      defs.map(function (d) {
        return fetchCategoryItems(base, d.id, p);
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
    const key = String(categoryId || "latest").trim();
    const p = Math.max(1, Number(page) || 1);
    if (key === "multi_category") {
      if (p > 1) return { items: [] };
      const sample = await fetchCategoryItems(base, "latest", 1);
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
    const url = base + "/search/?q=" + encodeURIComponent(q) + (p > 1 ? "&page=" + p : "");
    const res = await httpGet(url, base + "/");
    return { items: parseGalleries(res.body, base) };
  },

  async getDetails(mediaUrl) {
    const base = getBaseUrl();
    const url = toAbsoluteUrl(base, mediaUrl);
    const res = await httpGet(url, base + "/");
    const html = res.body || "";

    const h1M = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const title = h1M ? stripTags(h1M[1]) : "Gallery";

    let posterUrl = "";
    const covM = html.match(/(?:data-src|src)=["'](https?:\/\/[^"']+\/cover\.(?:jpe?g|png|webp))["']/i);
    const ogM = html.match(/property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
    if (covM) posterUrl = covM[1];
    else if (ogM) posterUrl = upgradeToHiResCover(ogM[1]);

    const genres = [];
    const tagRe = /href=["']\/tag\/[^"']+["'][^>]*>([\s\S]*?)<\/a>/gi;
    let tm;
    while ((tm = tagRe.exec(html)) !== null) {
      const g = stripTags(tm[1]).replace(/\s*\d+\s*$/, "").trim();
      if (g && genres.indexOf(g) === -1) genres.push(g);
      if (genres.length >= 10) break;
    }

    let pageCount = 0;
    const pM = html.match(/Pages\s*:?\s*<[^>]*>\s*(\d+)/i) || html.match(/(\d+)\s+Pages/i);
    if (pM) pageCount = parseInt(pM[1], 10) || 0;

    const idM = url.match(/\/gallery\/(\d+)/i);
    return {
      item: {
        id: idM ? idM[1] : url,
        title: title,
        url: url,
        posterUrl: posterUrl,
        type: "SERIES",
        genres: genres,
        synopsis: pageCount ? "Full Gallery (" + pageCount + " pages)" : ""
      },
      episodes: [
        {
          id: "full_" + (idM ? idM[1] : "1"),
          season: 1,
          number: 1,
          title: pageCount ? "Read Full Gallery (" + pageCount + " Pages)" : "Read Full Gallery",
          url: url
        }
      ]
    };
  },

  async getPages(chapterUrl) {
    const base = getBaseUrl();
    const url = toAbsoluteUrl(base, chapterUrl);
    const idM = url.match(/\/(?:gallery|g)\/(\d+)/i);
    const galleryId = idM ? idM[1] : "";

    const pages = [];
    if (galleryId) {
      try {
        const viewerUrl = base + "/g/" + galleryId + "/1/";
        const vRes = await httpGet(viewerUrl, url);
        const vHtml = vRes.body || "";

        const cdnM = vHtml.match(/(https?:\/\/[^"'\s<>]+\/\d+\/[a-z0-9_-]+)\/\d+\.(?:webp|jpe?g|png|gif)/i)
          || vHtml.match(/(https?:\/\/m\d*\.hentairox[^"'\s<>]+\/\d+\/[a-z0-9_-]+)/i);
        const cdnBase = cdnM ? stripTrailingSlash(cdnM[1]) : "";

        const jsonM = vHtml.match(/\[\s*\{\s*"page"\s*:\s*\d+\s*,\s*"ext"\s*:\s*"[^"]+"[\s\S]*?\}\s*\]/);
        if (cdnBase && jsonM) {
          const list = JSON.parse(jsonM[0]);
          if (Array.isArray(list) && list.length) {
            list.sort(function (a, b) { return Number(a.page) - Number(b.page); });
            for (let i = 0; i < list.length; i++) {
              const pg = list[i];
              if (!pg || !pg.page) continue;
              const ext = String(pg.ext || "webp").replace(/^\./, "").toLowerCase();
              pages.push({
                imageUrl: cdnBase + "/" + pg.page + "." + ext,
                headers: {
                  Referer: base + "/",
                  "User-Agent": DEFAULT_UA
                }
              });
            }
          }
        }
      } catch (e) {}
    }

    if (pages.length) return { pages: pages };

    // Fallback: derive from gallery thumbnails if viewer manifest is unavailable
    const res = await httpGet(url, base + "/");
    const html = res.body || "";
    const byNum = {};
    const thumbRe = /(?:data-src|src)=["'](https?:\/\/[^"']+\/)(\d+)t\.(jpe?g|png|webp)["']/gi;
    let m;
    while ((m = thumbRe.exec(html)) !== null) {
      const num = parseInt(m[2], 10);
      if (!byNum[num]) byNum[num] = m[1] + num + ".webp";
    }
    const nums = Object.keys(byNum).map(Number).sort(function (a, b) { return a - b; });
    return {
      pages: nums.map(function (n) {
        return {
          imageUrl: byNum[n],
          headers: { Referer: base + "/", "User-Agent": DEFAULT_UA }
        };
      })
    };
  }
};
