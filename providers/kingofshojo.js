/**
 * GalxPlay Manga Provider: King of Shojo (Zero-CF, Zero-Referer Manhwa/Manga)
 * Source: https://kingofshojo.com
 */

const DEFAULT_BASE_URL = "https://kingofshojo.com";
const DEFAULT_ICON_URL =
  "https://i1.wp.com/kingofshojo.com/wp-content/uploads/2024/03/cropped-adawewtyy-192x192.png";
const DEFAULT_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

const MULTI_CATEGORIES = [
  { id: "genre:action", name: "Action" },
  { id: "genre:fantasy", name: "Fantasy" },
  { id: "genre:romance", name: "Romance" },
  { id: "genre:drama", name: "Drama" },
  { id: "genre:comedy", name: "Comedy" },
  { id: "genre:shoujo", name: "Shoujo" },
  { id: "genre:historical", name: "Historical" },
  { id: "genre:manhwa-hot", name: "Manhwa Hot" },
  { id: "genre:adventure", name: "Adventure" },
  { id: "genre:mystery", name: "Mystery" },
  { id: "genre:supernatural", name: "Supernatural" },
  { id: "genre:school-life", name: "School Life" },
  { id: "genre:slice-of-life", name: "Slice of Life" },
  { id: "genre:psychological", name: "Psychological" },
  { id: "genre:isekai", name: "Isekai" },
  { id: "genre:martial-arts", name: "Martial Arts" }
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
  const re = new RegExp(name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')', "i");
  const m = String(tag || "").match(re);
  return m ? decodeHtml(m[1] !== undefined ? m[1] : m[2]) : "";
}

function extractImgFromHtml(chunk, base) {
  const imgs = String(chunk || "").match(/<img\b[^>]*>/gi) || [];
  for (let i = 0; i < imgs.length; i++) {
    const tag = imgs[i];
    const candidates = [
      getAttr(tag, "data-src"),
      getAttr(tag, "data-lazy-src"),
      getAttr(tag, "data-original"),
      getAttr(tag, "src")
    ];
    for (let j = 0; j < candidates.length; j++) {
      const c = candidates[j].trim();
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

function parseBsxCards(html, base) {
  const out = [];
  const seen = {};
  const parts = String(html || "").split(/<div[^>]+class="[^"]*\bbsx\b[^"]*"[^>]*>/i);
  for (let i = 1; i < parts.length; i++) {
    const block = parts[i].slice(0, 2600);
    const aMatch = block.match(/<a\b[^>]*href="([^"]*\/manga\/[^"]+)"[^>]*>/i);
    if (!aMatch) continue;
    const url = resolveUrl(aMatch[1], base);
    if (!url || seen[url]) continue;
    if (/\/manga\/?(\?|$)/i.test(url)) continue;

    let title = getAttr(aMatch[0], "title");
    if (!title) {
      const tt = block.match(/<div[^>]+class="[^"]*\btt\b[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
      title = tt ? stripTags(tt[1]) : "";
    }
    if (!title) continue;

    const poster = extractImgFromHtml(block, base);
    const typeMatch = block.match(/<span[^>]+class="[^"]*\btype\s+([A-Za-z]+)[^"]*"/i);
    const quality = typeMatch ? typeMatch[1].toUpperCase() : "MANHWA";
    const id = stripTrailingSlash(url).split("/").pop() || url;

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
  const key = String(categoryId || "popular").trim();
  try {
    if (key === "multi_category") {
      return buildMultiCategoryCards(base, []);
    }
    if (key === "popular") {
      return parseBsxCards(await fetchHtml(base + "/manga/?page=" + p + "&order=popular", base + "/"), base);
    }
    if (key === "latest" || key === "update") {
      return parseBsxCards(await fetchHtml(base + "/manga/?page=" + p + "&order=update", base + "/"), base);
    }
    if (key === "new") {
      return parseBsxCards(await fetchHtml(base + "/manga/?page=" + p + "&order=latest", base + "/"), base);
    }
    if (key.indexOf("genre:") === 0) {
      const slug = key.slice(6).replace(/[^a-z0-9-]/gi, "").toLowerCase();
      const gUrl = p <= 1
        ? base + "/genres/" + slug + "/"
        : base + "/genres/" + slug + "/page/" + p + "/";
      return parseBsxCards(await fetchHtml(gUrl, base + "/"), base);
    }
    return parseBsxCards(await fetchHtml(base + "/manga/?page=" + p + "&order=popular", base + "/"), base);
  } catch (e) {
    return [];
  }
}

const provider = {
  meta: {
    id: "kingofshojo",
    name: "King of Shojo",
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
      { title: "Popular Today", id: "popular" },
      { title: "Latest Updates", id: "update" },
      { title: "Newly Added", id: "new" },
      { title: "Romance", id: "genre:romance" },
      { title: "Fantasy", id: "genre:fantasy" },
      { title: "Action", id: "genre:action" },
      { title: "Drama", id: "genre:drama" }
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
    const items = await fetchCategoryItems(base, String(categoryId || "popular"), p);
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
      ? base + "/?s=" + encodeURIComponent(q)
      : base + "/page/" + p + "/?s=" + encodeURIComponent(q);
    const items = parseBsxCards(await fetchHtml(url, base + "/"), base);
    return {
      items: items,
      hasNextPage: items.length >= 10
    };
  },

  async getDetails(mediaUrl) {
    const base = getBaseUrl();
    const url = resolveUrl(mediaUrl, base);
    const html = await fetchHtml(url, base + "/");

    const h1 = html.match(/<h1[^>]*class="[^"]*entry-title[^"]*"[^>]*>([\s\S]*?)<\/h1>/i) ||
               html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const title = h1 ? stripTags(h1[1]) : "Manga";

    const ogImg = html.match(/property="og:image"\s+content="([^"]+)"/i) ||
                  html.match(/content="([^"]+)"\s+property="og:image"/i);
    let posterUrl = ogImg ? resolveUrl(decodeHtml(ogImg[1]), base) : "";
    if (!posterUrl) {
      const thumbBlock = html.match(/<div[^>]+class="[^"]*\bthumb\b[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
      if (thumbBlock) posterUrl = extractImgFromHtml(thumbBlock[1], base);
    }

    const synMatch = html.match(/itemprop="description"[^>]*>([\s\S]*?)<\/div>/i) ||
                     html.match(/<div[^>]+class="[^"]*entry-content[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
    const synopsis = synMatch ? stripTags(synMatch[1]) : "";

    const genres = [];
    const seenGenres = {};
    const gRe = /\/genres\/([a-z0-9-]+)\/?/gi;
    let gm;
    while ((gm = gRe.exec(html)) !== null) {
      const label = gm[1].replace(/-/g, " ").replace(/\b\w/g, function (ch) { return ch.toUpperCase(); });
      if (!seenGenres[label] && genres.length < 12) {
        seenGenres[label] = true;
        genres.push(label);
      }
    }

    let quality = "MANHWA";
    const infoType = html.match(/<div[^>]+class="[^"]*\bimptdt\b[^"]*"[^>]*>\s*Type\s*<a[^>]*>([^<]+)<\/a>/i);
    if (infoType) quality = stripTags(infoType[1]).toUpperCase();

    const episodes = [];
    const seenCh = {};
    const clIdx = html.indexOf('id="chapterlist"');
    const clChunk = clIdx !== -1 ? html.slice(clIdx) : html;
    const liRe = /<li\b([^>]*)>([\s\S]*?)<\/li>/gi;
    let lm;
    while ((lm = liRe.exec(clChunk)) !== null) {
      const liAttrs = lm[1];
      const liBody = lm[2];
      const hrefM = liBody.match(/<a[^>]+href="([^"]+)"[^>]*>/i);
      if (!hrefM) continue;
      const chUrl = resolveUrl(hrefM[1], base);
      if (!chUrl || seenCh[chUrl] || chUrl === url) continue;
      if (!/chapter/i.test(chUrl) && !/chapternum/i.test(liBody)) continue;

      const nameM = liBody.match(/class="[^"]*chapternum[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
      const chTitle = nameM ? stripTags(nameM[1]) : stripTags(liBody);
      if (!chTitle) continue;
      const dateM = liBody.match(/class="[^"]*chapterdate[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
      const dataNum = getAttr(liAttrs, "data-num");
      const numMatch = dataNum || (chTitle.match(/(\d+(?:\.\d+)?)/) || [])[1] || "0";
      const chNum = Math.floor(parseFloat(numMatch) || 0);

      seenCh[chUrl] = true;
      episodes.push({
        id: stripTrailingSlash(chUrl).split("/").pop() || chUrl,
        season: 1,
        number: chNum,
        title: chTitle,
        url: chUrl,
        airDate: dateM ? stripTags(dateM[1]) : ""
      });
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

    const tsMatch = html.match(/ts_reader\.run\(\s*(\{[\s\S]*?\})\s*\)\s*;/);
    if (tsMatch) {
      try {
        const parsed = JSON.parse(tsMatch[1]);
        const sources = parsed && Array.isArray(parsed.sources) ? parsed.sources : [];
        for (let i = 0; i < sources.length; i++) {
          const list = sources[i] && Array.isArray(sources[i].images) ? sources[i].images : [];
          if (list.length > 0) {
            for (let j = 0; j < list.length; j++) {
              const imgUrl = resolveUrl(String(list[j] || "").replace(/\\\//g, "/"), base);
              if (!imgUrl || seen[imgUrl]) continue;
              const low = imgUrl.toLowerCase();
              if (low.indexOf("loading") !== -1 || low.indexOf("noimage") !== -1 || low.indexOf("logo") !== -1) continue;
              seen[imgUrl] = true;
              imgs.push(imgUrl);
            }
            if (imgs.length > 0) break;
          }
        }
      } catch (e) {}
    }

    if (imgs.length === 0) {
      const raIdx = html.indexOf('id="readerarea"');
      const raChunk = raIdx !== -1 ? html.slice(raIdx, raIdx + 120000) : html;
      const imgTags = raChunk.match(/<img\b[^>]*>/gi) || [];
      for (let i = 0; i < imgTags.length; i++) {
        const u = extractImgFromHtml(imgTags[i], base);
        if (!u || seen[u]) continue;
        const low = u.toLowerCase();
        if (low.indexOf("logo") !== -1 || low.indexOf("avatar") !== -1 || low.indexOf("banner") !== -1) continue;
        seen[u] = true;
        imgs.push(u);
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
