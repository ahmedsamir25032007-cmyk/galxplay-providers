/**
 * GalxPlay Manga Provider: MangaFreak (SFW Fast Backup Manga Library)
 * Source: https://ww2.mangafreak.me
 */

const DEFAULT_BASE_URL = "https://ww2.mangafreak.me";
const DEFAULT_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

const MULTI_CATEGORIES = [
  { id: "genre:Comedy", name: "Comedy" },
  { id: "genre:Drama", name: "Drama" },
  { id: "genre:Horror", name: "Horror" },
  { id: "genre:Martial_Arts", name: "Martial Arts" },
  { id: "genre:Mystery", name: "Mystery" },
  { id: "genre:Psychological", name: "Psychological" },
  { id: "genre:School_Life", name: "School Life" },
  { id: "genre:Sci_Fi", name: "Sci-Fi" },
  { id: "genre:Seinen", name: "Seinen" },
  { id: "genre:Shoujo", name: "Shoujo" },
  { id: "genre:Slice_Of_Life", name: "Slice of Life" },
  { id: "genre:Sports", name: "Sports" },
  { id: "genre:Supernatural", name: "Supernatural" },
  { id: "genre:Tragedy", name: "Tragedy" },
  { id: "genre:Historical", name: "Historical" },
  { id: "genre:Magic", name: "Magic" }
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

function upgradePosterUrl(rawUrl) {
  const s = String(rawUrl || "").trim();
  if (!s) return "";
  const m = s.match(/^https?:\/\/images\.mangafreak\.me\/mini_images\/([^/"'?#]+)\/\d+x\d+/i);
  if (m) return "https://images.mangafreak.me/manga_images/" + m[1] + ".jpg";
  return s;
}

function parseMangaCards(html, base) {
  const str = String(html || "");
  const items = [];
  const seen = {};
  const linkRe = /<a[^>]+href=["'](\/Manga\/([^"'#?]+))["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;

  while ((m = linkRe.exec(str)) !== null) {
    const relUrl = m[1];
    const slug = m[2];
    if (!slug || seen[slug]) continue;

    const start = Math.max(0, m.index - 260);
    const end = Math.min(str.length, m.index + m[0].length + 260);
    const windowHtml = str.slice(start, end);

    const imgM = m[3].match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i)
      || windowHtml.match(/<img[^>]+src=["'](https?:\/\/images\.mangafreak\.me\/[^"']+)["']/i);
    const posterUrl = upgradePosterUrl(imgM ? imgM[1] : "");

    let title = "";
    const altM = m[3].match(/alt=["']([^"']+)["']/i);
    const innerText = stripTags(m[3]);
    if (innerText && innerText.length >= 2) title = innerText;
    else if (altM && altM[1]) title = decodeHtml(altM[1]).trim();
    else title = slug.replace(/_/g, " ");

    if (!posterUrl && !innerText) continue;
    seen[slug] = true;

    items.push({
      id: slug,
      title: title,
      url: toAbsoluteUrl(base, relUrl),
      posterUrl: posterUrl,
      type: "SERIES",
      quality: "MANGA"
    });
  }
  return items;
}

function buildCategoryUrl(base, categoryId, page) {
  const key = String(categoryId || "latest").trim();
  const p = Math.max(1, Number(page) || 1);
  if (key === "latest") return base + "/Latest_Releases/" + p;
  if (key === "all") return base + "/Mangalist/All/" + p;
  if (key.indexOf("genre:") === 0) {
    const g = key.slice(6).trim();
    return base + "/Genre/" + encodeURIComponent(g) + "/" + p;
  }
  return base + "/Latest_Releases/" + p;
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
  try {
    const res = await httpGet(buildCategoryUrl(base, categoryId, page), base + "/");
    return parseMangaCards(res.body, base);
  } catch (e) {
    return [];
  }
}

const provider = {
  meta: {
    id: "mangafreak",
    name: "MangaFreak",
    version: "1.0.1",
    baseUrl: DEFAULT_BASE_URL,
    nsfw: false,
    posterStyle: "portrait",
    contentType: "manga"
  },

  async getHome(page) {
    const base = getBaseUrl();
    const p = Math.max(1, Number(page) || 1);
    const defs = [
      { title: "Latest Releases", id: "latest" },
      { title: "All Manga", id: "all" },
      { title: "Action", id: "genre:Action" },
      { title: "Adventure", id: "genre:Adventure" },
      { title: "Fantasy", id: "genre:Fantasy" },
      { title: "Romance", id: "genre:Romance" },
      { title: "Shounen", id: "genre:Shounen" }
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
      const sample = await fetchCategoryItems(base, "genre:Action", 1);
      const pool = sample.map(function (x) { return x.posterUrl; }).filter(Boolean);
      return { items: buildMultiCategoryCards(base, pool) };
    }
    return { items: await fetchCategoryItems(base, key, p) };
  },

  async search(query, page) {
    const base = getBaseUrl();
    const q = String(query || "").trim();
    const p = Math.max(1, Number(page) || 1);
    if (!q || p > 1) return { items: [] };
    const res = await httpGet(base + "/Find/" + encodeURIComponent(q), base + "/");
    return { items: parseMangaCards(res.body, base) };
  },

  async getDetails(mediaUrl) {
    const base = getBaseUrl();
    const url = toAbsoluteUrl(base, mediaUrl);
    const res = await httpGet(url, base + "/");
    const html = res.body || "";

    const h1M = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const title = h1M ? stripTags(h1M[1]) : "Manga";

    const covM = html.match(/<div[^>]*class=["'][^"']*manga_series_image[^"']*["'][^>]*>[\s\S]*?<img[^>]+src=["'](https?:\/\/[^"']+)["']/i)
      || html.match(/<img[^>]+src=["'](https?:\/\/images\.mangafreak\.me\/manga_images\/[^"']+)["']/i);
    const posterUrl = covM ? covM[1] : "";

    const synM = html.match(/<div[^>]*class=["'][^"']*manga_series_description[^"']*["'][^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i);
    const synopsis = synM ? stripTags(synM[1]) : "";

    const genres = [];
    const gRe = /href=["']\/Genre\/([^"'/]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let gm;
    while ((gm = gRe.exec(html)) !== null) {
      const g = stripTags(gm[2]);
      if (g && genres.indexOf(g) === -1) genres.push(g);
    }

    const episodes = [];
    const seenCh = {};
    const chRe = /<a[^>]+href=["'](\/Read1_([^"'#?]+))["'][^>]*>([\s\S]*?)<\/a>/gi;
    let cm;
    while ((cm = chRe.exec(html)) !== null) {
      const chUrl = toAbsoluteUrl(base, cm[1]);
      if (seenCh[chUrl]) continue;
      seenCh[chUrl] = true;
      const chText = stripTags(cm[3]);
      const numM = cm[2].match(/_([0-9]+(?:\.[0-9]+)?)$/) || chText.match(/([0-9]+(?:\.[0-9]+)?)/);
      const num = numM ? parseFloat(numM[1]) : (episodes.length + 1);
      episodes.push({
        id: cm[2],
        season: 1,
        number: num,
        title: chText || ("Chapter " + num),
        url: chUrl
      });
    }

    episodes.sort(function (a, b) { return a.number - b.number; });

    const idM = url.match(/\/Manga\/([^/?#]+)/i);
    return {
      item: {
        id: idM ? idM[1] : url,
        title: title,
        url: url,
        posterUrl: posterUrl,
        type: "SERIES",
        quality: "MANGA",
        genres: genres.slice(0, 12),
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
    const imgRe = /<img[^>]+id=["']gohere["'][^>]+src=["'](https?:\/\/[^"']+)["']|<img[^>]+src=["'](https?:\/\/images\.mangafreak\.me\/mangas\/[^"']+)["']/gi;
    let im;
    while ((im = imgRe.exec(html)) !== null) {
      const imgUrl = im[1] || im[2];
      if (!imgUrl || seen[imgUrl]) continue;
      seen[imgUrl] = true;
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
