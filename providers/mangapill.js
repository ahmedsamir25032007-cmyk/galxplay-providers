/**
 * GalxPlay Manga Provider: MangaPill (SFW Manga)
 * Source: https://mangapill.com
 */

const DEFAULT_BASE_URL = "https://mangapill.com";
const DEFAULT_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

const MULTI_CATEGORIES = [
  { id: "genre:Adventure", name: "Adventure" },
  { id: "genre:Drama", name: "Drama" },
  { id: "genre:Horror", name: "Horror" },
  { id: "genre:Mystery", name: "Mystery" },
  { id: "genre:Psychological", name: "Psychological" },
  { id: "genre:Sci-Fi", name: "Sci-Fi" },
  { id: "genre:Seinen", name: "Seinen" },
  { id: "genre:Shounen", name: "Shounen" },
  { id: "genre:Slice of Life", name: "Slice of Life" },
  { id: "genre:Sports", name: "Sports" },
  { id: "genre:Supernatural", name: "Supernatural" },
  { id: "genre:Thriller", name: "Thriller" },
  { id: "genre:Martial Arts", name: "Martial Arts" },
  { id: "genre:Historical", name: "Historical" },
  { id: "genre:School", name: "School" },
  { id: "genre:Mecha", name: "Mecha" }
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

function slugToTitle(slug) {
  return decodeURIComponent(String(slug || ""))
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, function (c) {
      return c.toUpperCase();
    })
    .trim();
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

/**
 * Exact ID-bound parser: maps every /i/{id}.webp poster directly to its manga ID,
 * and strictly bounds title/type windows between consecutive manga links so covers NEVER shift.
 */
function parseMangaCards(html, base) {
  const str = String(html || "");
  const posterById = {};
  const idImgRe = /(?:data-src|src)=["'](https?:\/\/[^"']+\/i\/(\d+)\.[a-z0-9]+(?:\?[^"']*)?)["']/gi;
  let im;
  while ((im = idImgRe.exec(str)) !== null) {
    if (!posterById[im[2]]) posterById[im[2]] = im[1];
  }

  const matches = [];
  const linkRe = /href=["'](\/manga\/(\d+)\/([^"'?#]+))["']/gi;
  let m;
  while ((m = linkRe.exec(str)) !== null) {
    matches.push({ index: m.index, relPath: m[1], id: m[2], slug: m[3] });
  }

  const items = [];
  const seen = {};
  for (let i = 0; i < matches.length; i++) {
    const cur = matches[i];
    if (seen[cur.id]) continue;
    seen[cur.id] = true;

    // Find next DIFFERENT manga link boundary so we never bleed into the neighbor card
    let nextDiffIdx = str.length;
    for (let k = i + 1; k < matches.length; k++) {
      if (matches[k].id !== cur.id) {
        nextDiffIdx = matches[k].index;
        break;
      }
    }
    let prevDiffIdx = 0;
    for (let k = i - 1; k >= 0; k--) {
      if (matches[k].id !== cur.id) {
        prevDiffIdx = matches[k].index;
        break;
      }
    }

    const fwdWin = str.slice(cur.index, Math.min(nextDiffIdx, cur.index + 1400));
    const backWin = str.slice(Math.max(prevDiffIdx, cur.index - 700), cur.index + 250);

    let poster = posterById[cur.id] || "";
    if (!poster) {
      const dsFwd = fwdWin.match(/data-src=["'](https?:\/\/[^"']+)["']/i);
      const dsBack = backWin.match(/data-src=["'](https?:\/\/[^"']+)["']/i);
      if (dsFwd) poster = dsFwd[1];
      else if (dsBack) poster = dsBack[1];
    }

    let title = "";
    const titleDivM = fwdWin.match(/class=["'][^"']*line-clamp-2[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
    if (titleDivM) title = stripTags(titleDivM[1]);
    if (!title) {
      const altM = fwdWin.match(/alt=["']([^"']+)["']/i);
      if (altM) title = decodeHtml(altM[1]).trim();
    }
    if (!title) title = slugToTitle(cur.slug);

    const typeM =
      fwdWin.match(/bg-purple-500[^>]*>\s*(manhwa|manhua|manga|novel|one-shot)\s*</i) ||
      fwdWin.match(/>\s*(manhwa|manhua|one-shot|novel|manga)\s*</i);

    items.push({
      id: cur.id,
      title: title,
      url: toAbsoluteUrl(base, cur.relPath),
      posterUrl: poster,
      type: "SERIES",
      quality: typeM ? typeM[1].toUpperCase() : "MANGA"
    });
  }
  return items;
}

function buildCategoryUrl(base, categoryId, page) {
  const key = String(categoryId || "recent").trim();
  const p = Math.max(1, Number(page) || 1);
  if (key === "recent") return p === 1 ? base + "/" : base + "/search?page=" + p;
  if (key === "new") return p === 1 ? base + "/mangas/new" : base + "/search?page=" + p;
  if (key === "publishing") return base + "/search?status=publishing&page=" + p;
  if (key === "completed") return base + "/search?status=finished&page=" + p;
  if (key.indexOf("genre:") === 0) {
    const g = key.slice(6).trim();
    return base + "/search?genre=" + encodeURIComponent(g) + "&page=" + p;
  }
  return base + "/search?page=" + p;
}

function buildMultiCategoryCards(base, posterPool) {
  return MULTI_CATEGORIES.map(function (c, idx) {
    return {
      id: c.id,
      title: c.name,
      url: base + "/galx-category/" + encodeURIComponent(c.id),
      posterUrl: posterPool.length ? posterPool[idx % posterPool.length] : "",
      type: "SERIES",
      quality: "GENRE"
    };
  });
}

async function fetchCategoryItems(base, categoryId, page, maxItems) {
  try {
    const res = await httpGet(buildCategoryUrl(base, categoryId, page), base + "/");
    const parsed = parseMangaCards(res.body, base);
    return maxItems ? parsed.slice(0, maxItems) : parsed;
  } catch (e) {
    return [];
  }
}

const provider = {
  meta: {
    id: "mangapill",
    name: "MangaPill",
    version: "1.1.0",
    baseUrl: DEFAULT_BASE_URL,
    nsfw: false,
    posterStyle: "portrait",
    contentType: "manga"
  },

  async getHome(page) {
    const base = getBaseUrl();
    const p = Math.max(1, Number(page) || 1);
    const defs = [
      { title: "Featured & Recent", id: "recent" },
      { title: "New Additions", id: "new" },
      { title: "Publishing Now", id: "publishing" },
      { title: "Action", id: "genre:Action" },
      { title: "Fantasy", id: "genre:Fantasy" },
      { title: "Romance", id: "genre:Romance" },
      { title: "Comedy", id: "genre:Comedy" },
      { title: "Completed Manga", id: "completed" }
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
    const key = String(categoryId || "recent").trim();
    const p = Math.max(1, Number(page) || 1);
    if (key === "multi_category") {
      if (p > 1) return { items: [] };
      const sample = await fetchCategoryItems(base, "recent", 1, 20);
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
    const url = base + "/search?q=" + encodeURIComponent(q) + "&page=" + p;
    const res = await httpGet(url, base + "/");
    return { items: parseMangaCards(res.body, base) };
  },

  async getDetails(mediaUrl) {
    const base = getBaseUrl();
    const url = toAbsoluteUrl(base, mediaUrl);
    const res = await httpGet(url, base + "/");
    const html = res.body || "";

    const h1M = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const title = h1M ? stripTags(h1M[1]) : "Manga";

    let posterUrl = "";
    const dsM = html.match(/<img[^>]+data-src=["'](https?:\/\/[^"']+\.(?:jpe?g|png|webp)[^"']*)["']/i);
    const ogM = html.match(/property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
    if (dsM) posterUrl = dsM[1];
    else if (ogM) posterUrl = ogM[1];

    const synM = html.match(/<p[^>]*class=["'][^"']*text-sm[^"']*["'][^>]*>([\s\S]*?)<\/p>/i);
    const synopsis = synM ? stripTags(synM[1]) : "";

    const genres = [];
    const genreRe = /href=["']\/search\?genre=[^"']+["'][^>]*>([\s\S]*?)<\/a>/gi;
    let gm;
    while ((gm = genreRe.exec(html)) !== null) {
      const g = stripTags(gm[1]);
      if (g && genres.indexOf(g) === -1) genres.push(g);
    }

    const episodes = [];
    const seen = {};
    const chRe = /<a[^>]+href=["'](\/chapters\/([^"']+))["'][^>]*>([\s\S]*?)<\/a>/gi;
    let cm;
    while ((cm = chRe.exec(html)) !== null) {
      const chUrl = toAbsoluteUrl(base, cm[1]);
      if (seen[chUrl]) continue;
      seen[chUrl] = true;
      const chTitle = stripTags(cm[3]) || "Chapter " + (episodes.length + 1);
      const numM = chTitle.match(/(\d+)/);
      episodes.push({
        id: cm[2].split("/")[0] || "ch_" + episodes.length,
        season: 1,
        number: numM ? parseInt(numM[1], 10) : episodes.length + 1,
        title: chTitle,
        url: chUrl
      });
    }

    const idM = url.match(/\/manga\/(\d+)/i);
    return {
      item: {
        id: idM ? idM[1] : url,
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
    const imgRe = /<img[^>]+class=["'][^"']*js-page[^"']*["'][^>]*>/gi;
    let m;
    while ((m = imgRe.exec(html)) !== null) {
      const tag = m[0];
      const uM = tag.match(/(?:data-src|src)=["'](https?:\/\/[^"']+)["']/i);
      if (!uM || seen[uM[1]]) continue;
      seen[uM[1]] = true;
      pages.push({
        imageUrl: uM[1],
        headers: {
          Referer: base + "/",
          "User-Agent": DEFAULT_UA
        }
      });
    }

    if (!pages.length) {
      const fallbackRe = /(?:data-src|src)=["'](https?:\/\/[^"']+\.(?:jpe?g|png|webp)(?:\?[^"']*)?)["']/gi;
      let fm;
      while ((fm = fallbackRe.exec(html)) !== null) {
        const u = fm[1];
        if (seen[u] || /logo|icon|favicon/i.test(u)) continue;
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
