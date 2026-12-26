/**
 * GalxPlay Manga Provider: HentaiEra (18+ Japanese Manga, Doujinshi & Comics)
 * Source: https://hentaiera.com
 */

const DEFAULT_BASE_URL = "https://hentaiera.com";
const DEFAULT_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

const EXT_MAP = { j: "jpg", p: "png", g: "gif", w: "webp" };

const MULTI_CATEGORIES = [
  { id: "tag:milf", name: "MILF" },
  { id: "tag:big-breasts", name: "Big Breasts" },
  { id: "tag:schoolgirl-uniform", name: "Schoolgirl" },
  { id: "tag:harem", name: "Harem" },
  { id: "tag:stockings", name: "Stockings" },
  { id: "tag:cheating", name: "Cheating" },
  { id: "tag:netorare", name: "Netorare" },
  { id: "tag:teacher", name: "Teacher" },
  { id: "tag:glasses", name: "Glasses" },
  { id: "tag:yuri", name: "Yuri" },
  { id: "tag:ahegao", name: "Ahegao" },
  { id: "tag:femdom", name: "Femdom" },
  { id: "tag:paizuri", name: "Paizuri" },
  { id: "tag:lingerie", name: "Lingerie" },
  { id: "tag:sole-female", name: "Sole Female" },
  { id: "cat:artist-cg", name: "Artist CG" }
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

function getHiddenInput(html, idName) {
  const r1 = new RegExp('<input[^>]*id=["\']' + idName + '["\'][^>]*value=["\']([^"\']+)["\']', "i");
  const r2 = new RegExp('<input[^>]*value=["\']([^"\']+)["\'][^>]*id=["\']' + idName + '["\']', "i");
  const m = String(html || "").match(r1) || String(html || "").match(r2);
  return m ? m[1].trim() : "";
}

function parseGalleries(html, base) {
  const items = [];
  const seen = {};
  const str = String(html || "");
  const chunks = str.split(/<div[^>]*class=["'][^"']*\binner_thumb\b[^"']*["'][^>]*>/i);

  for (let i = 1; i < chunks.length; i++) {
    const prevTail = chunks[i - 1].slice(-280);
    const block = chunks[i].slice(0, 1500);
    const linkM = block.match(/href=["'](\/gallery\/(\d+)\/?)["']/i);
    if (!linkM) continue;
    const id = linkM[2];
    if (seen[id]) continue;
    seen[id] = true;

    let poster = "";
    const dsM = block.match(/data-src=["'](https?:\/\/[^"']+)["']/i);
    const srcM = block.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i);
    if (dsM && dsM[1].indexOf("data:image") !== 0) poster = upgradeToHiResCover(dsM[1]);
    else if (srcM && srcM[1].indexOf("data:image") !== 0) poster = upgradeToHiResCover(srcM[1]);

    let title = "";
    const titleM = block.match(/<h2[^>]*class=["'][^"']*gallery_title[^"']*["'][^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i)
      || block.match(/<h2[^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i);
    const altM = block.match(/<img[^>]+alt=["']([^"']+)["']/i);
    if (titleM) title = stripTags(titleM[1]);
    else if (altM) title = decodeHtml(altM[1]).trim();
    if (!title) title = "Gallery #" + id;

    let quality = "MANGA";
    const catM = prevTail.match(/class=["'][^"']*gallery_cat[^"']*["'][^>]*>([\s\S]*?)<\/h3>/i);
    if (catM) {
      const q = stripTags(catM[1]).toUpperCase();
      if (q) quality = q;
    }

    items.push({
      id: id,
      title: title,
      url: toAbsoluteUrl(base, linkM[1]),
      posterUrl: poster,
      type: "SERIES",
      quality: quality
    });
  }
  return items;
}

function buildCategoryUrl(base, categoryId, page) {
  const key = String(categoryId || "latest").trim();
  const p = Math.max(1, Number(page) || 1);
  if (key.indexOf("cat:") === 0) {
    const slug = key.slice(4).trim();
    return p > 1 ? base + "/category/" + slug + "/?page=" + p : base + "/category/" + slug + "/";
  }
  if (key.indexOf("lang:") === 0) {
    const slug = key.slice(5).trim();
    return p > 1 ? base + "/language/" + slug + "/?page=" + p : base + "/language/" + slug + "/";
  }
  if (key.indexOf("tag:") === 0) {
    const slug = key.slice(4).trim();
    return p > 1 ? base + "/tag/" + slug + "/?page=" + p : base + "/tag/" + slug + "/";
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
    id: "hentaiera",
    name: "HentaiEra",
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
      { title: "Latest 18+ Manga", id: "latest" },
      { title: "Manga", id: "cat:manga" },
      { title: "Doujinshi", id: "cat:doujinshi" },
      { title: "English Translated", id: "lang:english" },
      { title: "Uncensored", id: "tag:uncensored" },
      { title: "Full Color", id: "tag:full-color" },
      { title: "Western Comics", id: "cat:western" }
    ];

    const b1 = await Promise.all(defs.slice(0, 4).map(function (d) { return fetchCategoryItems(base, d.id, p); }));
    const b2 = await Promise.all(defs.slice(4).map(function (d) { return fetchCategoryItems(base, d.id, p); }));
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
    const url = base + "/search/?key=" + encodeURIComponent(q) + (p > 1 ? "&page=" + p : "");
    const res = await httpGet(url, base + "/");
    return { items: parseGalleries(res.body, base) };
  },

  async getDetails(mediaUrl) {
    const base = getBaseUrl();
    const url = toAbsoluteUrl(base, mediaUrl);
    const res = await httpGet(url, base + "/");
    const html = res.body || "";

    const h1M = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const title = h1M ? stripTags(h1M[1]) : "Manga";

    let posterUrl = "";
    const covM = html.match(/(?:data-src|src)=["'](https?:\/\/[^"']+\/cover\.(?:jpe?g|png|webp))["']/i);
    const ogM = html.match(/property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
    if (covM) posterUrl = covM[1];
    else if (ogM) posterUrl = upgradeToHiResCover(ogM[1]);

    const genres = [];
    const tagRe = /href=["']\/tag\/[^"']+["'][^>]*>([\s\S]*?)<\/a>/gi;
    let tm;
    while ((tm = tagRe.exec(html)) !== null) {
      const g = stripTags(tm[1]).replace(/\s*\d+[kKmM]?\s*$/, "").trim();
      if (g && genres.indexOf(g) === -1) genres.push(g);
      if (genres.length >= 10) break;
    }

    const totalPages = parseInt(getHiddenInput(html, "load_pages"), 10) || 0;
    const idM = url.match(/\/gallery\/(\d+)/i);
    return {
      item: {
        id: idM ? idM[1] : url,
        title: title,
        url: url,
        posterUrl: posterUrl,
        type: "SERIES",
        quality: "MANGA",
        genres: genres,
        synopsis: totalPages ? "Full Japanese Manga / Doujinshi (" + totalPages + " pages)" : ""
      },
      episodes: [
        {
          id: "full_" + (idM ? idM[1] : "1"),
          season: 1,
          number: 1,
          title: totalPages ? "Read Full Gallery (" + totalPages + " Pages)" : "Read Full Gallery",
          url: url
        }
      ]
    };
  },

  async getPages(chapterUrl) {
    const base = getBaseUrl();
    const url = toAbsoluteUrl(base, chapterUrl);
    const res = await httpGet(url, base + "/");
    const html = res.body || "";

    const server = getHiddenInput(html, "load_server");
    const dir = getHiddenInput(html, "load_dir");
    const loadId = getHiddenInput(html, "load_id");
    const totalPages = parseInt(getHiddenInput(html, "load_pages"), 10) || 0;

    let cdnBase = "";
    const covHostM = html.match(/(https?:\/\/m\d*\.hentaiera\.com\/[^"'\s<>]+?)\/(?:cover|thumb|\d+t?)\.(?:jpe?g|png|webp|gif)/i);
    if (covHostM) {
      cdnBase = stripTrailingSlash(covHostM[1]);
    } else if (server && dir && loadId) {
      cdnBase = "https://m" + server + ".hentaiera.com/" + dir + "/" + loadId;
    }

    const pages = [];
    const gthM = html.match(/g_th\s*=\s*\$\.parseJSON\(\s*'([^']+)'\s*\)/)
      || html.match(/g_th\s*=\s*\$\.parseJSON\(\s*"([^"]+)"\s*\)/);

    if (cdnBase && gthM) {
      try {
        const map = JSON.parse(gthM[1]);
        const nums = Object.keys(map).map(Number).filter(function (n) { return n > 0; }).sort(function (a, b) { return a - b; });
        for (let i = 0; i < nums.length; i++) {
          const n = nums[i];
          const spec = String(map[String(n)] || "j");
          const code = spec.charAt(0).toLowerCase();
          const ext = EXT_MAP[code] || "jpg";
          pages.push({
            imageUrl: cdnBase + "/" + n + "." + ext,
            headers: {
              Referer: base + "/",
              "User-Agent": DEFAULT_UA
            }
          });
        }
      } catch (e) {}
    }

    if (!pages.length && cdnBase && totalPages > 0 && totalPages <= 500) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push({
          imageUrl: cdnBase + "/" + i + ".jpg",
          headers: { Referer: base + "/", "User-Agent": DEFAULT_UA }
        });
      }
    }

    return { pages: pages };
  }
};
