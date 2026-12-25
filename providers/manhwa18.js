/**
 * GalxPlay Manga Provider: Manhwa18 (18+ Full-Color Korean Manhwa)
 * Source: https://manhwa18.cc
 */

const DEFAULT_BASE_URL = "https://manhwa18.cc";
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

function parseManhwaItems(html, base) {
  const items = [];
  const seen = {};
  const chunks = String(html || "").split(/<div[^>]*class=["'][^"']*manga-item[^"']*["'][^>]*>/i);
  for (let i = 1; i < chunks.length; i++) {
    const block = chunks[i].slice(0, 1600);
    const linkM = block.match(/<a[^>]+href=["']((?:https?:\/\/[^"']+)?\/webtoon\/([^"'\/?#]+))["'][^>]*>/i);
    if (!linkM) continue;
    const url = toAbsoluteUrl(base, linkM[1]);
    const slug = linkM[2];
    if (seen[slug]) continue;
    seen[slug] = true;

    let title = "";
    const titleAttrM = linkM[0].match(/title=["']([^"']+)["']/i);
    if (titleAttrM) title = decodeHtml(titleAttrM[1]).trim();
    if (!title) {
      const h3M = block.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i);
      if (h3M) title = stripTags(h3M[1]);
    }
    if (!title) title = slug.replace(/-/g, " ");

    let poster = "";
    const dsM = block.match(/data-src=["']([^"']+)["']/i);
    const srcM = block.match(/<img[^>]+src=["']([^"']+)["']/i);
    if (dsM && dsM[1].indexOf("data:image") !== 0) poster = toAbsoluteUrl(base, dsM[1]);
    else if (srcM && srcM[1].indexOf("data:image") !== 0) poster = toAbsoluteUrl(base, srcM[1]);

    items.push({
      id: slug,
      title: title,
      url: url,
      posterUrl: poster,
      type: "SERIES",
      quality: "18+"
    });
  }
  return items;
}

const provider = {
  meta: {
    id: "manhwa18",
    name: "Manhwa18",
    version: "1.0.0",
    baseUrl: DEFAULT_BASE_URL,
    nsfw: true,
    posterStyle: "portrait",
    contentType: "manga"
  },

  async getHome(page) {
    const base = getBaseUrl();
    const p = Math.max(1, Number(page) || 1);
    const latestUrl = p > 1 ? base + "/webtoons/" + p : base + "/webtoons";
    const trendUrl = base + "/webtoons/" + p + "?orderby=trending";
    const resList = await Promise.all([httpGet(latestUrl, base + "/"), httpGet(trendUrl, base + "/")]);

    const latest = parseManhwaItems(resList[0].body, base);
    const trending = parseManhwaItems(resList[1].body, base);

    const sections = [];
    if (latest.length) sections.push({ title: "Latest 18+ Manhwa", categoryId: "latest", items: latest });
    if (trending.length) sections.push({ title: "Trending Now", categoryId: "trending", items: trending });
    return { sections: sections };
  },

  async search(query, page) {
    const base = getBaseUrl();
    const q = String(query || "").trim();
    if (!q) return { items: [] };
    const p = Math.max(1, Number(page) || 1);
    const url = base + "/search?q=" + encodeURIComponent(q) + (p > 1 ? "&page=" + p : "");
    const res = await httpGet(url, base + "/");
    return { items: parseManhwaItems(res.body, base) };
  },

  async getDetails(mediaUrl) {
    const base = getBaseUrl();
    const url = toAbsoluteUrl(base, mediaUrl);
    const res = await httpGet(url, base + "/");
    const html = res.body || "";

    const h1M = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const title = h1M ? stripTags(h1M[1]).replace(/^18\+\s*/i, "").trim() : "Manhwa";

    let posterUrl = "";
    const sumImgM = html.match(/summary_image[\s\S]{0,400}?<img[^>]+(?:data-src|src)=["']([^"']+)["']/i);
    const ogImgM = html.match(/property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
    if (sumImgM && sumImgM[1].indexOf("data:image") !== 0) posterUrl = toAbsoluteUrl(base, sumImgM[1]);
    else if (ogImgM) posterUrl = toAbsoluteUrl(base, ogImgM[1]);

    let synopsis = "";
    const synM = html.match(/class=["'][^"']*panel-story-description[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)
      || html.match(/class=["'][^"']*description-summary[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
    if (synM) synopsis = stripTags(synM[1]).replace(/^Summary\s*:?\s*/i, "").trim();

    const genres = [];
    const genreRe = /href=["'][^"']*\/webtoon-genre\/[^"']+["'][^>]*>([\s\S]*?)<\/a>/gi;
    let gm;
    while ((gm = genreRe.exec(html)) !== null) {
      const g = stripTags(gm[1]);
      if (g && genres.indexOf(g) === -1) genres.push(g);
    }

    const episodes = [];
    const seen = {};
    const chRe = /<a[^>]+class=["'][^"']*chapter-name[^"']*["'][^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let cm;
    while ((cm = chRe.exec(html)) !== null) {
      const chUrl = toAbsoluteUrl(base, cm[1]);
      if (seen[chUrl]) continue;
      seen[chUrl] = true;
      const chTitle = stripTags(cm[2]) || "Chapter " + (episodes.length + 1);
      const numM = chTitle.match(/(\d+)/);
      episodes.push({
        id: "ch_" + episodes.length,
        season: 1,
        number: numM ? parseInt(numM[1], 10) : episodes.length + 1,
        title: chTitle,
        url: chUrl
      });
    }

    const slugM = url.match(/\/webtoon\/([^\/?#]+)/i);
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

    const contentM = html.match(/<div[^>]*class=["'][^"']*read-content[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
    const scopeHtml = contentM ? contentM[1] : html;

    const pages = [];
    const seen = {};
    const imgRe = /<img[^>]+(?:data-src|src)=["'](https?:\/\/[^"']+\.(?:jpe?g|png|webp)(?:\?[^"']*)?)["']/gi;
    let m;
    while ((m = imgRe.exec(scopeHtml)) !== null) {
      const u = m[1].trim();
      if (seen[u] || /logo|banner|avatar|icon|favicon/i.test(u)) continue;
      seen[u] = true;
      pages.push({
        imageUrl: u,
        headers: {
          Referer: base + "/",
          "User-Agent": DEFAULT_UA
        }
      });
    }
    return { pages: pages };
  }
};
