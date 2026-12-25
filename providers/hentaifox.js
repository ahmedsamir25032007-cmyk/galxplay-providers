/**
 * GalxPlay Manga Provider: HentaiFox (18+ Manga & Doujinshi)
 * Source: https://hentaifox.com
 */

const DEFAULT_BASE_URL = "https://hentaifox.com";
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

function parseGalleries(html, base) {
  const items = [];
  const seen = {};
  const chunks = String(html || "").split(/<div\s+class=["']thumb["']/i);
  for (let i = 1; i < chunks.length; i++) {
    const block = chunks[i].slice(0, 1400);
    const linkM = block.match(/href=["'](\/gallery\/(\d+)\/)["']/i);
    if (!linkM) continue;
    const id = linkM[2];
    if (seen[id]) continue;
    seen[id] = true;

    let poster = "";
    const dsM = block.match(/data-src=["'](https?:\/\/[^"']+)["']/i);
    const srcM = block.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i);
    if (dsM) poster = dsM[1];
    else if (srcM) poster = srcM[1];

    let title = "";
    const titleM = block.match(/<h2[^>]*class=["'][^"']*g_title[^"']*["'][^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i);
    if (titleM) title = stripTags(titleM[1]);
    if (!title) title = "Gallery #" + id;

    const catM = block.match(/class=["']t_cat["'][^>]*>([\s\S]*?)<\/a>/i);
    items.push({
      id: id,
      title: title,
      url: toAbsoluteUrl(base, linkM[1]),
      posterUrl: poster,
      type: "SERIES",
      quality: catM ? stripTags(catM[1]).toUpperCase() : "18+"
    });
  }
  return items;
}

const provider = {
  meta: {
    id: "hentaifox",
    name: "HentaiFox",
    version: "1.0.0",
    baseUrl: DEFAULT_BASE_URL,
    nsfw: true,
    posterStyle: "portrait",
    contentType: "manga"
  },

  async getHome(page) {
    const base = getBaseUrl();
    const p = Math.max(1, Number(page) || 1);
    const latestUrl = p > 1 ? base + "/pag/" + p + "/" : base + "/";
    const popUrl = p > 1 ? base + "/popular/pag/" + p + "/" : base + "/popular/";

    const resList = await Promise.all([httpGet(latestUrl, base + "/"), httpGet(popUrl, base + "/")]);
    const latest = parseGalleries(resList[0].body, base);
    const popular = parseGalleries(resList[1].body, base);

    const sections = [];
    if (latest.length) sections.push({ title: "Latest 18+ Doujin & Manga", categoryId: "latest", items: latest });
    if (popular.length) sections.push({ title: "Popular Right Now", categoryId: "popular", items: popular });
    return { sections: sections };
  },

  async search(query, page) {
    const base = getBaseUrl();
    const q = String(query || "").trim();
    if (!q) return { items: [] };
    const p = Math.max(1, Number(page) || 1);
    const url = base + "/search/?q=" + encodeURIComponent(q) + (p > 1 ? "&page=" + p : "");
    const res = await httpGet(url, base + "/");
    return { items: parseGalleries(res.body, base) };
  },

  async getDetails(mediaUrl) {
    const base = getBaseUrl();
    const url = toAbsoluteUrl(base, mediaUrl);
    const res = await httpGet(url, base + "/");
    const html = res.body || "";

    const h1M = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const title = h1M ? stripTags(h1M[1]) : "Gallery";

    let posterUrl = "";
    const covM = html.match(/<div[^>]*class=["'][^"']*cover[^"']*["'][^>]*>[\s\S]{0,400}?<img[^>]+(?:data-src|src)=["'](https?:\/\/[^"']+)["']/i);
    const ogM = html.match(/property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
    if (covM) posterUrl = covM[1];
    else if (ogM) posterUrl = ogM[1];

    const genres = [];
    const tagRe = /href=["']\/tag\/[^"']+["'][^>]*>([\s\S]*?)<\/a>/gi;
    let tm;
    while ((tm = tagRe.exec(html)) !== null) {
      const g = stripTags(tm[1]).replace(/\s*\d+\s*$/, "").trim();
      if (g && genres.indexOf(g) === -1) genres.push(g);
      if (genres.length >= 10) break;
    }

    let pageCount = 0;
    const pagesM = html.match(/Pages:\s*(\d+)/i);
    if (pagesM) pageCount = parseInt(pagesM[1], 10) || 0;
    if (!pageCount) {
      const gthM = html.match(/g_th\s*=\s*\$\.parseJSON\('([^']+)'\)/);
      if (gthM) {
        try {
          pageCount = Object.keys(JSON.parse(gthM[1])).length;
        } catch (e) {}
      }
    }

    const idM = url.match(/\/gallery\/(\d+)/i);
    return {
      item: {
        id: idM ? idM[1] : url,
        title: title,
        url: url,
        posterUrl: posterUrl,
        type: "SERIES",
        genres: genres,
        synopsis: pageCount ? "Full Gallery (" + pageCount + " pages)" : ""
      },
      episodes: [
        {
          id: "full_" + (idM ? idM[1] : "1"),
          season: 1,
          number: 1,
          title: pageCount ? "Read Full Gallery (" + pageCount + " Pages)" : "Read Full Gallery",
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

    const gthM = html.match(/g_th\s*=\s*\$\.parseJSON\('([^']+)'\)/);
    const dirM = html.match(/id=["']load_dir["'][^>]*value=["']([^"']+)["']/i)
      || html.match(/value=["']([^"']+)["'][^>]*id=["']load_dir["']/i);
    const idM = html.match(/id=["']load_id["'][^>]*value=["']([^"']+)["']/i)
      || html.match(/value=["']([^"']+)["'][^>]*id=["']load_id["']/i);

    if (!gthM || !dirM || !idM) return { pages: [] };

    const dir = dirM[1];
    const gid = idM[1];
    const cdnRe = new RegExp("(https?:\\/\\/i\\d*\\.hentaifox[^\"']+\\/" + dir + "\\/" + gid + "\\/)", "i");
    const cdnM = html.match(cdnRe);
    const baseCdn = cdnM ? cdnM[1] : "https://i3.hentaifoxcd.com/" + dir + "/" + gid + "/";

    let mapObj = {};
    try {
      mapObj = JSON.parse(gthM[1]);
    } catch (e) {
      return { pages: [] };
    }

    const extMap = { j: ".jpg", p: ".png", w: ".webp", g: ".gif" };
    const keys = Object.keys(mapObj).sort(function (a, b) {
      return Number(a) - Number(b);
    });

    const pages = [];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const spec = String(mapObj[k] || "j");
      const ext = extMap[spec.charAt(0).toLowerCase()] || ".jpg";
      pages.push({
        imageUrl: baseCdn + k + ext,
        headers: {
          Referer: base + "/",
          "User-Agent": DEFAULT_UA
        }
      });
    }
    return { pages: pages };
  }
};
