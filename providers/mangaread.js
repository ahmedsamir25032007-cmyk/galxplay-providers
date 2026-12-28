/**
 * GalxPlay Manga Provider: MangaRead (Zero-CF, Zero-Referer Manga/Manhwa/Manhua)
 * Source: https://www.mangaread.org
 */

const DEFAULT_BASE_URL = "https://www.mangaread.org";
const DEFAULT_ICON_URL =
  "https://www.google.com/s2/favicons?domain=mangaread.org&sz=128";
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
  { id: "genre:school-life", name: "School Life" },
  { id: "genre:psychological", name: "Psychological" },
  { id: "genre:sci-fi", name: "Sci-Fi" },
  { id: "genre:slice-of-life", name: "Slice of Life" },
  { id: "genre:historical", name: "Historical" },
  { id: "genre:horror", name: "Horror" },
  { id: "genre:seinen", name: "Seinen" },
  { id: "genre:shoujo", name: "Shoujo" },
  { id: "genre:shounen", name: "Shounen" },
  { id: "genre:sports", name: "Sports" },
  { id: "genre:manhwa", name: "Manhwa" },
  { id: "genre:manhua", name: "Manhua" },
  { id: "genre:manga", name: "Manga" }
];

const STATUS_SLUGS = {
  completed: true,
  ongoing: true,
  "on-hold": true,
  canceled: true,
  cancelled: true
};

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

function extractBestImg(chunk, base) {
  const imgs = String(chunk || "").match(/<img\b[^>]*>/gi) || [];
  for (let i = 0; i < imgs.length; i++) {
    const tag = imgs[i];
    const dataSrc = getAttr(tag, "data-src").trim();
    const lazySrc = getAttr(tag, "data-lazy-src").trim();
    const srcSet = getAttr(tag, "srcset").trim();
    const src = getAttr(tag, "src").trim();

    let bestFromSet = "";
    if (srcSet) {
      const parts = srcSet.split(",");
      let bestW = -1;
      for (let k = 0; k < parts.length; k++) {
        const seg = parts[k].trim().split(/\s+/);
        if (!seg[0]) continue;
        const w = seg[1] ? parseInt(seg[1], 10) || 0 : 0;
        if (w >= bestW) {
          bestW = w;
          bestFromSet = seg[0];
        }
      }
    }

    const candidates = [dataSrc, lazySrc, bestFromSet, src];
    for (let j = 0; j < candidates.length; j++) {
      const c = String(candidates[j] || "").trim();
      if (!c) continue;
      const low = c.toLowerCase();
      if (low.indexOf("data:image") === 0 || low.indexOf(".svg") !== -1 || low.indexOf("loading") !== -1) continue;
      return resolveUrl(c, base);
    }
  }
  return "";
}

async function fetchHtml(url, referer) {
  const headers = {
    "User-Agent": DEFAULT_UA,
    Accept: "text/html,application/xhtml+xml,*/*;q=0.8"
  };
  if (referer) headers.Referer = referer;
  const raw = await host.httpGet(url, JSON.stringify(headers));
  const res = parseHostResponse(raw, url);
  return res && res.body ? String(res.body) : "";
}

function parseGridCards(html, base) {
  const out = [];
  const seen = {};
  const parts = String(html || "").split(/<div[^>]+class="[^"]*\bpage-item-detail\b[^"]*"[^>]*>/i);
  for (let i = 1; i < parts.length; i++) {
    const block = parts[i].slice(0, 3200);
    const aMatch = block.match(/<a\b[^>]*href="([^"]*\/manga\/[^"/#?]+\/?)"[^>]*>/i);
    if (!aMatch) continue;
    const url = resolveUrl(aMatch[1], base);
    if (!url || seen[url]) continue;

    let title = getAttr(aMatch[0], "title");
    if (!title) {
      const h = block.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i);
      title = h ? stripTags(h[1]) : "";
    }
    if (!title) continue;

    const poster = extractBestImg(block, base);
    const id = stripTrailingSlash(url).split("/").pop() || url;
    let quality = "MANGA";
    if (/\bmanhwa\b/i.test(block.slice(0, 120))) quality = "MANHWA";
    else if (/\bmanhua\b/i.test(block.slice(0, 120))) quality = "MANHUA";

    seen[url] = true;
    out.push({
      id: id,
      title: title,
      url: url,
      posterUrl: poster,
      type: "SERIES",
      quality: quality
    });
  }
  return out;
}

function parseSearchCards(html, base) {
  const out = [];
  const seen = {};
  const parts = String(html || "").split(/<div[^>]+class="[^"]*\bc-tabs-item__content\b[^"]*"[^>]*>/i);
  for (let i = 1; i < parts.length; i++) {
    const block = parts[i].slice(0, 3500);
    const aMatch = block.match(/<a\b[^>]*href="([^"]*\/manga\/[^"/#?]+\/?)"[^>]*>/i);
    if (!aMatch) continue;
    const url = resolveUrl(aMatch[1], base);
    if (!url || seen[url]) continue;

    let title = getAttr(aMatch[0], "title");
    if (!title) {
      const h = block.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i);
      title = h ? stripTags(h[1]) : "";
    }
    if (!title) continue;

    const poster = extractBestImg(block, base);
    const id = stripTrailingSlash(url).split("/").pop() || url;
    seen[url] = true;
    out.push({
      id: id,
      title: title,
      url: url,
      posterUrl: poster,
      type: "SERIES",
      quality: "MANGA"
    });
  }
  return out;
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
    if (key === "latest" || key === "views" || key === "trending" || key === "rating" || key === "new-manga") {
      const url = base + "/manga/page/" + p + "/?m_orderby=" + encodeURIComponent(key);
      return parseGridCards(await fetchHtml(url, base + "/"), base);
    }
    if (key.indexOf("genre:") === 0) {
      const slug = key.slice(6).replace(/[^a-z0-9-]/gi, "").toLowerCase();
      const url = p <= 1
        ? base + "/genres/" + slug + "/"
        : base + "/genres/" + slug + "/page/" + p + "/";
      return parseGridCards(await fetchHtml(url, base + "/"), base);
    }
    return parseGridCards(await fetchHtml(base + "/manga/page/" + p + "/?m_orderby=latest", base + "/"), base);
  } catch (e) {
    return [];
  }
}

const provider = {
  meta: {
    id: "mangaread",
    name: "MangaRead",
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
      { title: "Trending Now", id: "trending" },
      { title: "Top Rated", id: "rating" },
      { title: "Action", id: "genre:action" },
      { title: "Fantasy", id: "genre:fantasy" },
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
      hasNextPage: items.length >= 10
    };
  },

  async search(query, page) {
    const base = getBaseUrl();
    const q = String(query || "").trim();
    const p = Math.max(1, Number(page) || 1);
    if (!q) return { items: [], hasNextPage: false };
    const url = p <= 1
      ? base + "/?s=" + encodeURIComponent(q) + "&post_type=wp-manga"
      : base + "/page/" + p + "/?s=" + encodeURIComponent(q) + "&post_type=wp-manga";
    const html = await fetchHtml(url, base + "/");
    let items = parseSearchCards(html, base);
    if (items.length === 0) items = parseGridCards(html, base);
    return {
      items: items,
      hasNextPage: items.length >= 10
    };
  },

  async getDetails(mediaUrl) {
    const base = getBaseUrl();
    const url = resolveUrl(mediaUrl, base);
    const html = await fetchHtml(url, base + "/");

    const h1 = html.match(/<div[^>]+class="[^"]*post-title[^"]*"[^>]*>[\s\S]*?<h1[^>]*>([\s\S]*?)<\/h1>/i) ||
               html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const title = h1 ? stripTags(h1[1]) : "Manga";

    const ogImg = html.match(/property="og:image"\s+content="([^"]+)"/i) ||
                  html.match(/content="([^"]+)"\s+property="og:image"/i);
    let posterUrl = ogImg ? resolveUrl(decodeHtml(ogImg[1]), base) : "";
    if (!posterUrl) {
      const sumImg = html.match(/<div[^>]+class="[^"]*summary_image[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
      if (sumImg) posterUrl = extractBestImg(sumImg[1], base);
    }

    const synM = html.match(/<div[^>]+class="[^"]*(?:summary__content|manga-excerpt)[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
    const synopsis = synM ? stripTags(synM[1]) : "";

    const genres = [];
    const seenG = {};
    const gRe = /\/genres\/([a-z0-9-]+)\/?/gi;
    let gm;
    while ((gm = gRe.exec(html)) !== null) {
      const slug = gm[1].toLowerCase();
      if (STATUS_SLUGS[slug]) continue;
      const label = slug.replace(/-/g, " ").replace(/\b\w/g, function (ch) { return ch.toUpperCase(); });
      if (!seenG[label] && genres.length < 12) {
        seenG[label] = true;
        genres.push(label);
      }
    }

    let quality = "MANGA";
    const gLow = genres.map(function (x) { return x.toLowerCase(); });
    if (gLow.indexOf("manhwa") !== -1) quality = "MANHWA";
    else if (gLow.indexOf("manhua") !== -1) quality = "MANHUA";

    function parseChapterLis(chHtml) {
      const list = [];
      const seenC = {};
      const liRe = /<li[^>]*class="[^"]*\bwp-manga-chapter\b[^"]*"[^>]*>([\s\S]*?)<\/li>/gi;
      let lm;
      while ((lm = liRe.exec(chHtml)) !== null) {
        const body = lm[1];
        const am = body.match(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
        if (!am) continue;
        const chUrl = resolveUrl(am[1], base);
        if (!chUrl || seenC[chUrl]) continue;
        const chTitle = stripTags(am[2]);
        if (!chTitle) continue;
        const dm = body.match(/class="[^"]*chapter-release-date[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
        const nm = chTitle.match(/(\d+(?:\.\d+)?)/);
        seenC[chUrl] = true;
        list.push({
          id: stripTrailingSlash(chUrl).split("/").pop() || chUrl,
          season: 1,
          number: nm ? Math.floor(parseFloat(nm[1]) || 0) : 0,
          title: chTitle,
          url: chUrl,
          airDate: dm ? stripTags(dm[1]) : ""
        });
      }
      return list;
    }

    let episodes = parseChapterLis(html);
    if (episodes.length === 0 && typeof host.httpPost === "function") {
      try {
        const ajaxUrl = stripTrailingSlash(url) + "/ajax/chapters/";
        const raw = await host.httpPost(ajaxUrl, "", JSON.stringify({
          "User-Agent": DEFAULT_UA,
          Referer: url,
          "X-Requested-With": "XMLHttpRequest"
        }));
        const res = parseHostResponse(raw, ajaxUrl);
        if (res && res.body) episodes = parseChapterLis(String(res.body));
      } catch (e) {}
    }

    return {
      item: {
        id: stripTrailingSlash(url).split("/").pop() || url,
        title: title,
        url: url,
        posterUrl: posterUrl,
        type: "SERIES",
        quality: quality,
        genres: genres,
        synopsis: synopsis
      },
      episodes: episodes
    };
  },

  async getPages(chapterUrl) {
    const base = getBaseUrl();
    const url = resolveUrl(chapterUrl, base);
    const html = await fetchHtml(url, base + "/");
    const imgs = [];
    const seen = {};

    const rcIdx = html.indexOf("reading-content");
    const chunk = rcIdx !== -1 ? html.slice(rcIdx, rcIdx + 180000) : html;
    const imgTags = chunk.match(/<img\b[^>]*>/gi) || [];
    for (let i = 0; i < imgTags.length; i++) {
      const tag = imgTags[i];
      const u = resolveUrl(
        (getAttr(tag, "data-src") || getAttr(tag, "data-lazy-src") || getAttr(tag, "src")).trim(),
        base
      );
      if (!u || seen[u]) continue;
      if (u.toLowerCase().indexOf("wp-manga/data/") === -1 && rcIdx === -1) continue;
      const low = u.toLowerCase();
      if (low.indexOf("logo") !== -1 || low.indexOf("banner") !== -1 || low.indexOf("cropped-unnamed") !== -1) continue;
      seen[u] = true;
      imgs.push(u);
    }

    if (imgs.length === 0) {
      const rawUrls = html.match(/https?:\/\/[^"'\s<>]+WP-manga\/data\/[^"'\s<>]+\.(?:jpg|jpeg|png|webp)/gi) || [];
      for (let i = 0; i < rawUrls.length; i++) {
        const u = rawUrls[i].trim();
        if (!seen[u]) {
          seen[u] = true;
          imgs.push(u);
        }
      }
    }

    return {
      pages: imgs.map(function (u) {
        return {
          imageUrl: u,
          headers: { "User-Agent": DEFAULT_UA }
        };
      })
    };
  }
};
