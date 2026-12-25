/**
 * GalxPlay Manga Provider: WeebCentral (SFW Manga & Manhwa)
 * Source: https://weebcentral.com
 */

const DEFAULT_BASE_URL = "https://weebcentral.com";
const DEFAULT_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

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
    .replace(/&#x2F;/g, "/")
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
    .replace(/\s+/g, " ")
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

function parseSearchArticles(html, base) {
  const items = [];
  const seen = {};
  const raw = String(html || "");
  let chunks = raw.split(/<article[^>]*class=["'][^"']*bg-base-300[^"']*["'][^>]*>/i);
  if (chunks.length <= 1) chunks = raw.split(/<article\b/i);
  for (let i = 1; i < chunks.length; i++) {
    const block = chunks[i];
    const linkM = block.match(/href=["']((?:https?:\/\/[^"']+)?\/series\/([A-Za-z0-9]+)\/([^"'?#]+))["']/i);
    if (!linkM) continue;
    const url = toAbsoluteUrl(base, linkM[1]);
    const seriesId = linkM[2];
    const slug = linkM[3];
    if (seen[seriesId]) continue;
    seen[seriesId] = true;

    let poster = "";
    const srcSetM = block.match(/srcset=["'](https?:\/\/[^"'\s]+)/i);
    const imgM = block.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i);
    if (srcSetM) poster = srcSetM[1];
    else if (imgM) poster = imgM[1];
    else poster = "https://temp.compsci88.com/cover/normal/" + seriesId + ".webp";

    let title = "";
    const titleM = block.match(/<a[^>]+href=["'][^"']*\/series\/[^"']+["'][^>]*class=["'][^"']*link[^"']*["'][^>]*>([\s\S]*?)<\/a>/i);
    if (titleM) title = stripTags(titleM[1]);
    if (!title) {
      const altM = block.match(/alt=["']([^"']+)["']/i);
      if (altM) title = decodeHtml(altM[1]).replace(/\s+cover$/i, "").trim();
    }
    if (!title) title = slugToTitle(slug);

    const typeM =
      block.match(/Type\s*:\s*<[^>]*>\s*(Manhwa|Manhua|Manga|OEL|One-shot)\s*</i) ||
      block.match(/>\s*(Manhwa|Manhua|OEL|One-shot|Manga)\s*</i);
    items.push({
      id: seriesId,
      title: title,
      url: url,
      posterUrl: poster,
      type: "SERIES",
      quality: typeM ? typeM[1].toUpperCase() : "MANGA"
    });
  }
  return items;
}

const provider = {
  meta: {
    id: "weebcentral",
    name: "WeebCentral",
    version: "1.0.1",
    baseUrl: DEFAULT_BASE_URL,
    nsfw: false,
    posterStyle: "portrait",
    contentType: "manga"
  },

  async getHome(page) {
    const base = getBaseUrl();
    const p = Math.max(1, Number(page) || 1);
    const offset = (p - 1) * 20;
    const popUrl =
      base +
      "/search/data?sort=Popularity&order=Descending&official=Any&anime=Any&adult=False&display_mode=Full+Display&limit=20&offset=" +
      offset;
    const latestUrl =
      base +
      "/search/data?sort=Latest+Updates&order=Descending&official=Any&anime=Any&adult=False&display_mode=Full+Display&limit=20&offset=" +
      offset;

    const results = await Promise.all([httpGet(popUrl, base + "/"), httpGet(latestUrl, base + "/")]);
    const popItems = parseSearchArticles(results[0].body, base);
    const latestItems = parseSearchArticles(results[1].body, base);

    const sections = [];
    if (popItems.length) {
      sections.push({ title: "Popular Manga & Manhwa", categoryId: "popular", items: popItems });
    }
    if (latestItems.length) {
      sections.push({ title: "Latest Updates", categoryId: "latest", items: latestItems });
    }
    return { sections: sections };
  },

  async search(query, page) {
    const base = getBaseUrl();
    const q = String(query || "").trim();
    if (!q) return { items: [] };
    const p = Math.max(1, Number(page) || 1);
    const offset = (p - 1) * 24;
    const url =
      base +
      "/search/data?text=" +
      encodeURIComponent(q) +
      "&sort=Best+Match&order=Descending&official=Any&anime=Any&adult=False&display_mode=Full+Display&limit=24&offset=" +
      offset;
    const res = await httpGet(url, base + "/");
    return { items: parseSearchArticles(res.body, base) };
  },

  async getDetails(mediaUrl) {
    const base = getBaseUrl();
    const url = toAbsoluteUrl(base, mediaUrl);
    const idM = url.match(/\/series\/([A-Za-z0-9]+)/i);
    const seriesId = idM ? idM[1] : "";
    const chListUrl = seriesId ? base + "/series/" + seriesId + "/full-chapter-list" : "";

    const reqs = [httpGet(url, base + "/")];
    if (chListUrl) reqs.push(httpGet(chListUrl, url));
    const resList = await Promise.all(reqs);
    const html = resList[0].body || "";
    const chHtml = resList[1] ? resList[1].body || "" : html;

    const h1M = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const ogTitleM = html.match(/property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
    const title = h1M ? stripTags(h1M[1]) : ogTitleM ? decodeHtml(ogTitleM[1]).replace(/\s*\|\s*Weeb Central/i, "").trim() : "Manga";

    const ogImgM = html.match(/property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
    const coverSrcM = html.match(/srcset=["'](https?:\/\/[^"'\s]*cover[^"'\s]*)/i);
    const posterUrl = coverSrcM
      ? coverSrcM[1]
      : ogImgM
      ? ogImgM[1]
      : seriesId
      ? "https://temp.compsci88.com/cover/normal/" + seriesId + ".webp"
      : "";

    let synopsis = "";
    const synM = html.match(/<p[^>]*class=["'][^"']*whitespace-pre-line[^"']*["'][^>]*>([\s\S]*?)<\/p>/i);
    if (synM) synopsis = stripTags(synM[1]);
    if (!synopsis) {
      const descM = html.match(/name=["']description["'][^>]+content=["']([^"']+)["']/i);
      if (descM) synopsis = decodeHtml(descM[1]).trim();
    }

    const genres = [];
    const genreRe = /included_tag=[^"']+["'][^>]*>([\s\S]*?)<\/a>/gi;
    let gm;
    while ((gm = genreRe.exec(html)) !== null) {
      const g = stripTags(gm[1]);
      if (g && genres.indexOf(g) === -1) genres.push(g);
      if (genres.length >= 8) break;
    }

    const episodes = [];
    const seenCh = {};
    const chRe = /<a[^>]+href=["']((?:https?:\/\/[^"']+)?\/chapters\/([A-Za-z0-9]+))["'][^>]*>([\s\S]*?)<\/a>/gi;
    let cm;
    while ((cm = chRe.exec(chHtml)) !== null) {
      const chUrl = toAbsoluteUrl(base, cm[1]);
      const chId = cm[2];
      if (seenCh[chId]) continue;
      seenCh[chId] = true;

      const inner = cm[3];
      let chTitle = "";
      const spanMatches = inner.match(/<span[^>]*class=["'][^"']*["'][^>]*>([\s\S]*?)<\/span>/gi) || [];
      for (let s = 0; s < spanMatches.length; s++) {
        const txt = stripTags(spanMatches[s]);
        if (txt && /(chapter|episode|ch\.|ep\.|prologue|extra|side|vol\.|#\d|\d)/i.test(txt) && !/^\d{4}-\d{2}-\d{2}/.test(txt)) {
          chTitle = txt;
          break;
        }
      }
      if (!chTitle) {
        chTitle = stripTags(inner)
          .replace(/\d{4}-\d{2}-\d{2}T[\d:.]+Z/g, "")
          .replace(/\s+/g, " ")
          .trim();
      }
      if (!chTitle) chTitle = "Chapter " + (episodes.length + 1);

      const numM = chTitle.match(/(\d+)/);
      episodes.push({
        id: chId,
        season: 1,
        number: numM ? parseInt(numM[1], 10) : episodes.length + 1,
        title: chTitle,
        url: chUrl
      });
    }

    return {
      item: {
        id: seriesId || url,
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
    const cleanUrl = stripTrailingSlash(toAbsoluteUrl(base, chapterUrl));
    const imgListUrl = cleanUrl + "/images?is_prev=False&current_page=1&reading_style=long_strip";
    const res = await httpGet(imgListUrl, cleanUrl);
    const html = res.body || "";

    const pages = [];
    const seen = {};
    const imgRe = /<img[^>]+src=["'](https?:\/\/[^"']+\.(?:png|jpe?g|webp)(?:\?[^"']*)?)["']/gi;
    let m;
    while ((m = imgRe.exec(html)) !== null) {
      const imgUrl = m[1];
      if (seen[imgUrl] || /\/static\/|avatar|logo|icon|badge/i.test(imgUrl)) continue;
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
