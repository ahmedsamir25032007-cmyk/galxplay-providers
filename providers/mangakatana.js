/**
 * GalxPlay Manga Provider: MangaKatana (SFW Full Manga & Manhwa Library)
 * Source: https://mangakatana.com
 */

const DEFAULT_BASE_URL = "https://mangakatana.com";
const DEFAULT_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

const MULTI_CATEGORIES = [
  { id: "genre:manhua", name: "Manhua" },
  { id: "genre:adventure", name: "Adventure" },
  { id: "genre:comedy", name: "Comedy" },
  { id: "genre:drama", name: "Drama" },
  { id: "genre:martial-arts", name: "Martial Arts" },
  { id: "genre:mystery", name: "Mystery" },
  { id: "genre:psychological", name: "Psychological" },
  { id: "genre:school-life", name: "School Life" },
  { id: "genre:sci-fi", name: "Sci-Fi" },
  { id: "genre:seinen", name: "Seinen" },
  { id: "genre:shounen", name: "Shounen" },
  { id: "genre:slice-of-life", name: "Slice of Life" },
  { id: "genre:sports", name: "Sports" },
  { id: "genre:supernatural", name: "Supernatural" },
  { id: "genre:thriller", name: "Thriller" },
  { id: "genre:webtoons", name: "Webtoons" }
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
    .replace(/&#x([0-9a-fA-F]+);/g, function (_, h) { return String.fromCharCode(parseInt(h, 16)); })
    .replace(/&#(\d+);/g, function (_, d) { return String.fromCharCode(parseInt(d, 10)); })
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&#x27;|&apos;/g, "'")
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

function parseBookList(html, base) {
  const items = [];
  const seen = {};
  const str = String(html || "");
  const listSection = str.split(/<div[^>]+id=["']book_list["'][^>]*>/i)[1] || str;
  const chunks = listSection.split(/<div[^>]+class=["'][^"']*\bitem\b[^"']*["'][^>]*data-id=/i);

  for (let i = 1; i < chunks.length; i++) {
    const block = chunks[i].slice(0, 2200);
    const linkM = block.match(/href=["'](https?:\/\/mangakatana\.com\/manga\/([a-z0-9._-]+))["']/i)
      || block.match(/href=["'](\/manga\/([a-z0-9._-]+))["']/i);
    if (!linkM) continue;
    const url = toAbsoluteUrl(base, linkM[1]);
    const id = linkM[2];
    if (seen[id]) continue;
    seen[id] = true;

    let poster = "";
    const imgM = block.match(/<img[^>]+(?:data-src|src)=["'](https?:\/\/[^"']+)["']/i);
    if (imgM) poster = imgM[1];

    let title = "";
    const titleM = block.match(/<h3[^>]*class=["'][^"']*title[^"']*["'][^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i)
      || block.match(/<h3[^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i);
    if (titleM) title = stripTags(titleM[1]);
    if (!title) title = id.replace(/\.\d+$/, "").replace(/-/g, " ");

    let quality = "MANGA";
    const stM = block.match(/<div[^>]*class=["'][^"']*status[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
    if (stM) {
      const q = stripTags(stM[1]).toUpperCase();
      if (q) quality = q;
    }

    items.push({
      id: id,
      title: title,
      url: url,
      posterUrl: poster,
      type: "SERIES",
      quality: quality
    });
  }
  return items;
}

function buildCategoryUrl(base, categoryId, page) {
  const key = String(categoryId || "latest").trim().toLowerCase();
  const p = Math.max(1, Number(page) || 1);
  if (key === "latest") return p > 1 ? base + "/latest/page/" + p : base + "/latest";
  if (key === "popular") return p > 1 ? base + "/manga/page/" + p : base + "/manga";
  if (key.indexOf("genre:") === 0) {
    const slug = key.slice(6).trim();
    return p > 1 ? base + "/genre/" + slug + "/page/" + p : base + "/genre/" + slug;
  }
  return p > 1 ? base + "/latest/page/" + p : base + "/latest";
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
    return parseBookList(res.body, base);
  } catch (e) {
    return [];
  }
}

const provider = {
  meta: {
    id: "mangakatana",
    name: "MangaKatana",
    version: "1.0.1",
    iconUrl: "https://www.google.com/s2/favicons?domain=mangakatana.com&sz=128",
    baseUrl: DEFAULT_BASE_URL,
    nsfw: false,
    posterStyle: "portrait",
    contentType: "manga"
  },

  async getHome(page) {
    const base = getBaseUrl();
    const p = Math.max(1, Number(page) || 1);
    const defs = [
      { title: "Latest Updates", id: "latest" },
      { title: "Popular Manga", id: "popular" },
      { title: "Manhwa", id: "genre:manhwa" },
      { title: "Action", id: "genre:action" },
      { title: "Fantasy", id: "genre:fantasy" },
      { title: "Romance", id: "genre:romance" },
      { title: "Isekai", id: "genre:isekai" }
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
    const key = String(categoryId || "latest").trim().toLowerCase();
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
    const url = (p > 1 ? base + "/page/" + p : base) + "/?search=" + encodeURIComponent(q) + "&search_by=book_name";
    const res = await httpGet(url, base + "/");
    const items = parseBookList(res.body, base);
    if (items.length) return { items: items };

    // Handle direct redirect to single manga page on exact match
    if (res.url && /\/manga\/[a-z0-9._-]+$/i.test(res.url)) {
      const html = res.body || "";
      const h1M = html.match(/<h1[^>]*class=["'][^"']*heading[^"']*["'][^>]*>([\s\S]*?)<\/h1>/i)
        || html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
      const covM = html.match(/<div[^>]*class=["'][^"']*cover[^"']*["'][^>]*>[\s\S]*?<img[^>]+src=["'](https?:\/\/[^"']+)["']/i);
      const idM = res.url.match(/\/manga\/([a-z0-9._-]+)/i);
      if (h1M && idM) {
        return {
          items: [{
            id: idM[1],
            title: stripTags(h1M[1]),
            url: res.url,
            posterUrl: covM ? covM[1] : "",
            type: "SERIES",
            quality: "MANGA"
          }]
        };
      }
    }
    return { items: [] };
  },

  async getDetails(mediaUrl) {
    const base = getBaseUrl();
    const url = toAbsoluteUrl(base, mediaUrl);
    const res = await httpGet(url, base + "/");
    const html = res.body || "";

    const h1M = html.match(/<h1[^>]*class=["'][^"']*heading[^"']*["'][^>]*>([\s\S]*?)<\/h1>/i)
      || html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const title = h1M ? stripTags(h1M[1]) : "Manga";

    const covM = html.match(/<div[^>]*class=["'][^"']*cover[^"']*["'][^>]*>[\s\S]*?<img[^>]+src=["'](https?:\/\/[^"']+)["']/i)
      || html.match(/property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
    const posterUrl = covM ? covM[1] : "";

    const genres = [];
    const gBlockM = html.match(/<div[^>]*class=["'][^"']*genres[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
    if (gBlockM) {
      const aRe = /<a[^>]*>([\s\S]*?)<\/a>/gi;
      let am;
      while ((am = aRe.exec(gBlockM[1])) !== null) {
        const g = stripTags(am[1]);
        if (g && genres.indexOf(g) === -1) genres.push(g);
      }
    }

    const synM = html.match(/<div[^>]*class=["'][^"']*summary[^"']*["'][^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i);
    const synopsis = synM ? stripTags(synM[1]) : "";

    const rawChapters = [];
    const seenCh = {};
    const chRe = /<div[^>]*class=["'][^"']*chapter[^"']*["'][^>]*>\s*<a[^>]+href=["'](https?:\/\/mangakatana\.com\/manga\/[^"']+\/c([0-9.]+))["'][^>]*>([\s\S]*?)<\/a>/gi;
    let cm;
    while ((cm = chRe.exec(html)) !== null) {
      const chUrl = cm[1];
      if (seenCh[chUrl]) continue;
      seenCh[chUrl] = true;
      rawChapters.push({
        id: "c" + cm[2],
        num: parseFloat(cm[2]) || 0,
        title: stripTags(cm[3]) || ("Chapter " + cm[2]),
        url: chUrl
      });
    }

    rawChapters.reverse();
    const episodes = rawChapters.map(function (c, idx) {
      return {
        id: c.id + "_" + (idx + 1),
        season: 1,
        number: c.num || (idx + 1),
        title: c.title,
        url: c.url
      };
    });

    const idM = url.match(/\/manga\/([a-z0-9._-]+)/i);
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

    const arrM = html.match(/var\s+thzq\s*=\s*\[([\s\S]*?)\]/i)
      || html.match(/var\s+htnc\s*=\s*\[([\s\S]*?)\]/i)
      || html.match(/var\s+ytaw\s*=\s*\[([\s\S]*?)\]/i);

    const pages = [];
    if (arrM) {
      const urlRe = /['"](https?:\/\/[^'"]+)['"]/g;
      let um;
      while ((um = urlRe.exec(arrM[1])) !== null) {
        pages.push({
          imageUrl: um[1],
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
