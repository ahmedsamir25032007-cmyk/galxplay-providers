/**
 * GalxPlay Manga Provider: ManhuaPlus (Zero-CF, Zero-Referer Manhua/Manhwa via Liliana AJAX)
 * Source: https://manhuaplus.org
 */

const DEFAULT_BASE_URL = "https://manhuaplus.org";
const DEFAULT_ICON_URL = "https://manhuaplus.org/uploads/images/favicon.png";
const DEFAULT_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

const MULTI_CATEGORIES = [
  { id: "genre:action", name: "Action" },
  { id: "genre:fantasy", name: "Fantasy" },
  { id: "genre:adventure", name: "Adventure" },
  { id: "genre:comedy", name: "Comedy" },
  { id: "genre:drama", name: "Drama" },
  { id: "genre:romance", name: "Romance" },
  { id: "genre:martial-arts", name: "Martial Arts" },
  { id: "genre:mystery", name: "Mystery" },
  { id: "genre:supernatural", name: "Supernatural" },
  { id: "genre:historical", name: "Historical" },
  { id: "genre:sci-fi", name: "Sci-Fi" },
  { id: "genre:harem", name: "Harem" },
  { id: "genre:school-life", name: "School Life" },
  { id: "genre:horror", name: "Horror" },
  { id: "genre:psychological", name: "Psychological" },
  { id: "genre:slice-of-life", name: "Slice of Life" }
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

function stripTags(html) {
  return decodeHtml(String(html || "").replace(/<!--[\s\S]*?-->/g, " ").replace(/<[^>]+>/g, " "));
}

function resolveUrl(rawUrl, base) {
  const u = String(rawUrl || "").trim();
  if (!u) return "";
  if (u.indexOf("//") === 0) return "https:" + u;
  if (/^https?:\/\//i.test(u)) return u;
  if (u.charAt(0) === "/") return base + u;
  return base + "/" + u;
}

function getAttr(tag, name) {
  const re = new RegExp(name + '\\s*=\\s*(?:"([\\s\\S]*?)"|\'([\\s\\S]*?)\')', "i");
  const m = String(tag || "").match(re);
  return m ? decodeHtml(m[1] !== undefined ? m[1] : m[2]) : "";
}

function isPlaceholderImg(u) {
  const low = String(u || "").toLowerCase();
  return !low || low.indexOf("loading.gif") !== -1 || low.indexOf("data:image") === 0 || low.indexOf(".svg") !== -1;
}

async function fetchText(url, extraHeaders) {
  const headers = {
    "User-Agent": DEFAULT_UA,
    Accept: "application/json, text/html, */*;q=0.8"
  };
  if (extraHeaders) {
    const keys = Object.keys(extraHeaders);
    for (let i = 0; i < keys.length; i++) headers[keys[i]] = extraHeaders[keys[i]];
  }
  const raw = await host.httpGet(url, JSON.stringify(headers));
  const res = parseHostResponse(raw, url);
  return res && res.body ? String(res.body) : "";
}

function parseMangaLinks(html, base) {
  const out = [];
  const seen = {};
  const aRe = /<a\b[^>]*href="(https?:\/\/[^"]*manhuaplus[^"]*\/manga\/[^"/#?]+|\/manga\/[^"/#?]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = aRe.exec(String(html || ""))) !== null) {
    const url = stripTrailingSlash(resolveUrl(m[1], base));
    const inner = m[2];
    const openTag = m[0].slice(0, m[0].indexOf(">") + 1);
    const imgMatch = inner.match(/<img\b[^>]*>/i);
    let poster = "";
    let title = "";

    if (imgMatch) {
      const ds = getAttr(imgMatch[0], "data-src");
      const sr = getAttr(imgMatch[0], "src");
      if (ds && !isPlaceholderImg(ds)) poster = resolveUrl(ds, base);
      else if (sr && !isPlaceholderImg(sr)) poster = resolveUrl(sr, base);
      title = getAttr(imgMatch[0], "alt");
    }
    if (!title) title = getAttr(openTag, "title");
    if (!title) title = stripTags(inner);
    title = title.replace(/\s+/g, " ").trim();

    if (!url || !title || title.length < 2) continue;
    if (/^(read now|continue|home|all manga|chapter)/i.test(title)) continue;

    if (seen[url]) {
      const prev = seen[url];
      if (!prev.posterUrl && poster) prev.posterUrl = poster;
      if (prev.title.length < 3 && title.length >= 3) prev.title = title;
      continue;
    }

    const entry = {
      id: url.split("/").pop() || url,
      title: title,
      url: url,
      posterUrl: poster,
      type: "SERIES",
      quality: "MANHUA"
    };
    seen[url] = entry;
    out.push(entry);
  }
  return out.filter(function (it) { return Boolean(it.posterUrl); });
}

function buildMultiCategoryCards(base, posterPool) {
  const pool = (posterPool || []).filter(Boolean);
  return MULTI_CATEGORIES.map(function (c, idx) {
    return {
      id: c.id,
      title: c.name,
      url: base + "/galx-category/" + encodeURIComponent(c.id),
      posterUrl: pool.length ? pool[idx % pool.length] : "",
      type: "SERIES",
      quality: "SFW"
    };
  });
}

async function fetchCategoryItems(base, categoryId, page) {
  const p = Math.max(1, Number(page) || 1);
  const key = String(categoryId || "latest").trim();
  try {
    if (key === "multi_category") {
      return buildMultiCategoryCards(base, []);
    }
    if (key === "latest" || key === "views" || key === "rating") {
      return parseMangaLinks(
        await fetchText(base + "/all-manga/" + p + "/?sort=" + encodeURIComponent(key), { Referer: base + "/" }),
        base
      );
    }
    if (key.indexOf("genre:") === 0) {
      const slug = key.slice(6).replace(/[^a-z0-9-]/gi, "").toLowerCase();
      return parseMangaLinks(
        await fetchText(base + "/genres/" + slug + "/" + p + "/", { Referer: base + "/" }),
        base
      );
    }
    return parseMangaLinks(
      await fetchText(base + "/all-manga/" + p + "/?sort=latest", { Referer: base + "/" }),
      base
    );
  } catch (e) {
    return [];
  }
}

const provider = {
  meta: {
    id: "manhuaplus",
    name: "ManhuaPlus",
    version: "1.0.1",
    baseUrl: DEFAULT_BASE_URL,
    iconUrl: DEFAULT_ICON_URL,
    nsfw: false,
    posterStyle: "portrait",
    contentType: "manga"
  },

  async getHome(page) {
    const base = getBaseUrl();
    const p = Math.max(1, Number(page) || 1);
    const defs = [
      { title: "Latest Updates", id: "latest" },
      { title: "Most Viewed", id: "views" },
      { title: "Action", id: "genre:action" },
      { title: "Fantasy", id: "genre:fantasy" },
      { title: "Martial Arts", id: "genre:martial-arts" },
      { title: "Adventure", id: "genre:adventure" },
      { title: "Romance", id: "genre:romance" }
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
    const p = Math.max(1, Number(page) || 1);
    const items = await fetchCategoryItems(base, String(categoryId || "latest"), p);
    return {
      items: items,
      hasNextPage: items.length >= 12
    };
  },

  async search(query, page) {
    const base = getBaseUrl();
    const q = String(query || "").trim();
    const p = Math.max(1, Number(page) || 1);
    if (!q) return { items: [], hasNextPage: false };
    const url = p <= 1
      ? base + "/search?keyword=" + encodeURIComponent(q)
      : base + "/search?keyword=" + encodeURIComponent(q) + "&page=" + p;
    const items = parseMangaLinks(await fetchText(url, { Referer: base + "/" }), base);
    return {
      items: items,
      hasNextPage: items.length >= 15
    };
  },

  async getDetails(mediaUrl) {
    const base = getBaseUrl();
    const url = stripTrailingSlash(resolveUrl(mediaUrl, base));
    const html = await fetchText(url, { Referer: base + "/" });

    const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const title = h1 ? stripTags(h1[1]) : "Manhua";

    const ogImg = html.match(/property="og:image"\s+content="([^"]+)"/i) ||
                  html.match(/content="([^"]+)"\s+property="og:image"/i);
    let posterUrl = ogImg ? resolveUrl(decodeHtml(ogImg[1]), base) : "";
    if (!posterUrl) {
      const covM = html.match(/\/uploads\/covers\/[^"'\s<>]+\.(?:jpg|jpeg|png|webp)/i);
      if (covM) posterUrl = resolveUrl(covM[0], base);
    }

    const cleanHtml = html.replace(/<!--[\s\S]*?-->/g, " ");
    const synM = cleanHtml.match(/<div[^>]+class="[^"]*(?:description-summary|summary-content|manga-summary|synops|description)[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
    const synopsis = synM ? stripTags(synM[1]) : "";

    const genres = [];
    const seenG = {};
    const gRe = /\/genres\/([a-z0-9-]+)\/?/gi;
    let gm;
    while ((gm = gRe.exec(cleanHtml)) !== null) {
      const slug = gm[1].toLowerCase();
      if (slug === "adult" || slug === "smut") continue;
      const label = slug.replace(/-/g, " ").replace(/\b\w/g, function (ch) { return ch.toUpperCase(); });
      if (!seenG[label] && genres.length < 12) {
        seenG[label] = true;
        genres.push(label);
      }
    }

    const episodes = [];
    const seenC = {};
    const liRe = /<li[^>]*class="[^"]*\bchapter\b[^"]*"[^>]*>([\s\S]*?)<\/li>/gi;
    let lm;
    while ((lm = liRe.exec(cleanHtml)) !== null) {
      const body = lm[1];
      const am = body.match(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
      if (!am) continue;
      const chUrl = stripTrailingSlash(resolveUrl(am[1], base));
      if (!chUrl || seenC[chUrl]) continue;
      const chTitle = stripTags(am[2]);
      if (!chTitle) continue;
      const tm = body.match(/<time[^>]*>([\s\S]*?)<\/time>/i);
      const nm = chTitle.match(/(\d+(?:\.\d+)?)/);
      seenC[chUrl] = true;
      episodes.push({
        id: chUrl.split("/").pop() || chUrl,
        season: 1,
        number: nm ? Math.floor(parseFloat(nm[1]) || 0) : 0,
        title: chTitle,
        url: chUrl,
        airDate: tm ? stripTags(tm[1]) : ""
      });
    }

    return {
      item: {
        id: url.split("/").pop() || url,
        title: title,
        url: url,
        posterUrl: posterUrl,
        type: "SERIES",
        quality: "MANHUA",
        genres: genres,
        synopsis: synopsis
      },
      episodes: episodes
    };
  },

  async getPages(chapterUrl) {
    const base = getBaseUrl();
    const url = stripTrailingSlash(resolveUrl(chapterUrl, base));
    const chHtml = await fetchText(url, { Referer: base + "/" });
    const cidM = chHtml.match(/CHAPTER_ID\s*=\s*(\d+)/);
    if (!cidM) return { pages: [] };

    const ajaxUrl = base + "/ajax/image/list/chap/" + cidM[1] + "?mode=vertical&quality=high";
    const ajaxRaw = await fetchText(ajaxUrl, {
      Referer: url,
      "X-Requested-With": "XMLHttpRequest",
      Accept: "application/json, text/plain, */*"
    });

    let innerHtml = ajaxRaw;
    try {
      const parsed = JSON.parse(ajaxRaw);
      if (parsed && typeof parsed.html === "string") innerHtml = parsed.html;
    } catch (e) {}
    innerHtml = String(innerHtml || "").replace(/\\\//g, "/");

    const entries = [];
    const seen = {};
    const divRe = /<div[^>]*data-index="(\d+)"[^>]*>([\s\S]*?)<\/div>/gi;
    let dm;
    while ((dm = divRe.exec(innerHtml)) !== null) {
      const orderIdx = parseInt(dm[1], 10);
      const seg = dm[2];
      let chosen = "";
      const imgM = seg.match(/<img\b[^>]*>/i);
      if (imgM) {
        const sr = getAttr(imgM[0], "src");
        const ds = getAttr(imgM[0], "data-src");
        if (sr && !isPlaceholderImg(sr) && /^https?:\/\//i.test(sr)) chosen = sr;
        else if (ds && !isPlaceholderImg(ds) && /^https?:\/\//i.test(ds)) chosen = ds;
      }
      if (!chosen) {
        const hrefM = seg.match(/<a[^>]+href="(https?:\/\/[^"]+\.(?:jpg|jpeg|png|webp)[^"]*)"/i);
        if (hrefM && !isPlaceholderImg(hrefM[1])) chosen = hrefM[1];
      }
      if (chosen && !seen[chosen]) {
        seen[chosen] = true;
        entries.push({ idx: orderIdx, url: chosen });
      }
    }

    if (entries.length === 0) {
      const all = innerHtml.match(/https?:\/\/[^"'\s<>]+\.(?:webp|jpg|jpeg|png)(?:\?[^"'\s<>]*)?/gi) || [];
      for (let i = 0; i < all.length; i++) {
        const u = all[i];
        if (isPlaceholderImg(u) || seen[u] || u.toLowerCase().indexOf("/covers/") !== -1) continue;
        seen[u] = true;
        const fnM = u.match(/(\d+)\.(?:webp|jpg|jpeg|png)/i);
        entries.push({ idx: fnM ? parseInt(fnM[1], 10) : i, url: u });
      }
    }

    entries.sort(function (a, b) { return a.idx - b.idx; });
    return {
      pages: entries.map(function (e) {
        return {
          imageUrl: e.url,
          headers: { "User-Agent": DEFAULT_UA }
        };
      })
    };
  }
};
