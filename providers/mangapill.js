/**
 * GalxPlay Manga Provider: MangaPill (SFW Manga & Manhwa)
 * Source: https://mangapill.com
 */

const DEFAULT_BASE_URL = "https://mangapill.com";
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

function parseMangaCards(html, base) {
  const items = [];
  const seen = {};
  const str = String(html || "");
  const linkRe = /href=["'](\/manga\/(\d+)\/([^"'?#]+))["']/gi;
  let m;
  while ((m = linkRe.exec(str)) !== null) {
    const relPath = m[1];
    const id = m[2];
    const slug = m[3];
    if (seen[id]) continue;
    seen[id] = true;

    const start = Math.max(0, m.index - 220);
    const end = Math.min(str.length, m.index + 1500);
    const win = str.slice(start, end);

    let poster = "";
    const dsM = win.match(/data-src=["'](https?:\/\/[^"']+)["']/i);
    const srcM = win.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i);
    if (dsM) poster = dsM[1];
    else if (srcM) poster = srcM[1];

    let title = "";
    const titleDivM = win.match(/class=["'][^"']*line-clamp-2[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
    if (titleDivM) title = stripTags(titleDivM[1]);
    if (!title) {
      const altM = win.match(/alt=["']([^"']+)["']/i);
      if (altM) title = decodeHtml(altM[1]).trim();
    }
    if (!title) title = slugToTitle(slug);

    const typeM =
      win.match(/bg-purple-500[^>]*>\s*(manhwa|manhua|manga|novel|one-shot)\s*</i) ||
      win.match(/>\s*(manhwa|manhua|one-shot|novel|manga)\s*</i);
    items.push({
      id: id,
      title: title,
      url: toAbsoluteUrl(base, relPath),
      posterUrl: poster,
      type: "SERIES",
      quality: typeM ? typeM[1].toUpperCase() : "MANGA"
    });
  }
  return items;
}

const provider = {
  meta: {
    id: "mangapill",
    name: "MangaPill",
    version: "1.0.1",
    baseUrl: DEFAULT_BASE_URL,
    nsfw: false,
    posterStyle: "portrait",
    contentType: "manga"
  },

  async getHome(page) {
    const base = getBaseUrl();
    const p = Math.max(1, Number(page) || 1);
    const resList = await Promise.all([
      httpGet(base + "/", base + "/"),
      httpGet(base + "/mangas/new", base + "/"),
      httpGet(base + "/search?status=publishing&page=" + p, base + "/")
    ]);

    const latest = parseMangaCards(resList[0].body, base).slice(0, 24);
    const newest = parseMangaCards(resList[1].body, base).slice(0, 24);
    const ongoing = parseMangaCards(resList[2].body, base).slice(0, 24);

    const sections = [];
    if (latest.length) sections.push({ title: "Featured & Recent", categoryId: "recent", items: latest });
    if (newest.length) sections.push({ title: "New Additions", categoryId: "new", items: newest });
    if (ongoing.length) sections.push({ title: "Publishing Now", categoryId: "publishing", items: ongoing });
    return { sections: sections };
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
