/**
 * GalxPlay Provider: HentaiHaven (18+ Hentai)
 * Source: https://hentaihaven.xxx
 * Extracts series catalog from /watch/, WP REST search, and direct fMP4 HLS playlists.
 */

const DEFAULT_BASE_URL = "https://hentaihaven.xxx";
const DEFAULT_CMS_URL = "https://cms.hentaihaven.xxx";
const DEFAULT_IMG_BASE = "https://img.hentaihaven.xxx";
const DEFAULT_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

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
    Accept: "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9"
  };
  if (referer) headers.Referer = referer;
  const raw = await host.httpGet(url, JSON.stringify(headers));
  return parseHostResponse(raw, url);
}

function decodeEntities(str) {
  return String(str || "")
    .replace(/&#0*38;|&amp;/gi, "&")
    .replace(/&quot;|&#0*34;/gi, '"')
    .replace(/&#0*39;|&apos;|&#8217;|&#8216;/gi, "'")
    .replace(/&#8211;|&ndash;/gi, "-")
    .replace(/&#8230;|&hellip;/gi, "...")
    .replace(/\\\//g, "/")
    .replace(/\\"/g, '"')
    .trim();
}

function resolveThumb(raw) {
  const s = decodeEntities(raw).replace(/^\/+/, "");
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return s;
  return DEFAULT_IMG_BASE + "/" + s;
}

function parseWatchItemsFromHtml(html) {
  const unescaped = String(html || "").replace(/\\"/g, '"').replace(/\\\//g, "/");
  const items = [];
  const seen = {};

  const re = /\{"id":\d+,"date":"[^"]*","modified":"[^"]*","slug":"([a-z0-9-]+)"[\s\S]{0,600}?"title":\{"rendered":"([^"]+)"\}[\s\S]{0,400}?"vraven_remote_thumbnail":"([^"]*)"/gi;
  let m;
  while ((m = re.exec(unescaped)) !== null) {
    const slug = m[1];
    if (!slug || seen[slug]) continue;
    const title = decodeEntities(m[2]);
    if (!title) continue;
    const posterUrl = resolveThumb(m[3]);
    seen[slug] = true;
    items.push({
      id: slug,
      title: title,
      url: DEFAULT_BASE_URL + "/watch/" + slug + "/",
      posterUrl: posterUrl,
      backdropUrl: posterUrl,
      type: "SERIES",
      year: "",
      quality: "HD · HLS",
      rating: "",
      languages: ["Japanese"]
    });
  }
  return items;
}

const provider = {
  meta: {
    id: "hentaihaven",
    name: "HentaiHaven",
    version: "1.0.0",
    baseUrl: DEFAULT_BASE_URL
  },

  async getHome(page) {
    const p = Math.max(1, Number(page) || 1);
    const res = await httpGet(DEFAULT_BASE_URL + "/watch/?sort=latest&page=" + p, DEFAULT_BASE_URL + "/");
    if (!res.ok || !res.body) return { sections: [] };
    const items = parseWatchItemsFromHtml(res.body);
    if (!items.length) return { sections: [] };
    return {
      sections: [
        {
          title: p > 1 ? ("Latest Hentai — Page " + p) : "Latest Hentai",
          categoryId: "latest",
          items: items.slice(0, 30)
        }
      ]
    };
  },

  async getCategory(categoryId, page) {
    const p = Math.max(1, Number(page) || 1);
    const res = await httpGet(DEFAULT_BASE_URL + "/watch/?sort=latest&page=" + p, DEFAULT_BASE_URL + "/");
    if (!res.ok || !res.body) return { items: [] };
    return { items: parseWatchItemsFromHtml(res.body) };
  },

  async search(query, page) {
    const q = String(query || "").trim();
    if (!q) return { items: [] };
    const p = Math.max(1, Number(page) || 1);
    const apiUrl =
      DEFAULT_CMS_URL +
      "/wp-json/wp/v2/wp-manga?per_page=20&page=" +
      p +
      "&search=" +
      encodeURIComponent(q);

    const res = await httpGet(apiUrl, DEFAULT_BASE_URL + "/");
    if (!res.ok || !res.body) return { items: [] };

    let arr = [];
    try {
      arr = JSON.parse(res.body);
    } catch (e) {
      arr = [];
    }
    if (!Array.isArray(arr)) return { items: [] };

    const items = [];
    for (let i = 0; i < arr.length; i++) {
      const row = arr[i];
      if (!row || !row.slug) continue;
      const title = decodeEntities((row.title && row.title.rendered) || row.slug);
      const thumb = row.meta && row.meta.vraven_remote_thumbnail ? resolveThumb(row.meta.vraven_remote_thumbnail) : "";
      items.push({
        id: String(row.slug),
        title: title,
        url: DEFAULT_BASE_URL + "/watch/" + row.slug + "/",
        posterUrl: thumb,
        backdropUrl: thumb,
        type: "SERIES",
        year: "",
        quality: "HD · HLS",
        rating: "",
        languages: ["Japanese"]
      });
    }
    return { items: items };
  },

  async getDetails(url) {
    const targetUrl = /^https?:\/\//i.test(url) ? url : (DEFAULT_BASE_URL + "/" + String(url || "").replace(/^\/+/, ""));
    const res = await httpGet(targetUrl, DEFAULT_BASE_URL + "/");
    if (!res.ok || !res.body) {
      throw new Error("Failed to load HentaiHaven details (HTTP " + (res.status || 0) + ")");
    }
    const html = res.body;
    const finalUrl = res.url || targetUrl;

    const h1M = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
    const ogImgM = html.match(/property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
    const descM = html.match(/<meta\b[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);

    const slugM = finalUrl.match(/\/watch\/([^/?#]+)/i);
    const slug = slugM ? slugM[1] : "hentaihaven";
    const title = decodeEntities((h1M && h1M[1].replace(/<[^>]+>/g, "")) || slug);
    const posterUrl = ogImgM ? decodeEntities(ogImgM[1]) : "";

    const epRe = new RegExp("href=[\"'](\\/watch\\/" + slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\/episode-[^\"'#?]+\\/?)[\"']", "gi");
    const seenEps = {};
    const episodes = [];
    let em;
    while ((em = epRe.exec(html)) !== null) {
      const epPath = em[1];
      if (seenEps[epPath]) continue;
      seenEps[epPath] = true;
      const epNumM = epPath.match(/episode-(\d+)/i);
      const epNum = epNumM ? parseInt(epNumM[1], 10) : (episodes.length + 1);
      episodes.push({
        id: slug + "-ep-" + epNum,
        season: 1,
        number: epNum,
        title: "Episode " + epNum,
        url: DEFAULT_BASE_URL + epPath,
        thumbnailUrl: posterUrl
      });
    }

    episodes.sort(function (a, b) { return a.number - b.number; });

    if (!episodes.length) {
      episodes.push({
        id: slug + "-ep-1",
        season: 1,
        number: 1,
        title: title,
        url: finalUrl,
        thumbnailUrl: posterUrl
      });
    }

    return {
      item: {
        id: slug,
        title: title,
        url: finalUrl,
        posterUrl: posterUrl,
        backdropUrl: posterUrl,
        type: episodes.length > 1 ? "SERIES" : "MOVIE",
        year: "",
        quality: "HD · HLS",
        languages: ["Japanese"],
        genres: ["Hentai"],
        rating: "",
        synopsis: descM ? decodeEntities(descM[1]) : ""
      },
      episodes: episodes
    };
  },

  async getStreams(url) {
    const epUrl = /^https?:\/\//i.test(url) ? url : (DEFAULT_BASE_URL + "/" + String(url || "").replace(/^\/+/, ""));
    const res = await httpGet(epUrl, DEFAULT_BASE_URL + "/");
    if (!res.ok || !res.body) return { streams: [] };

    const unescaped = res.body.replace(/\\\//g, "/").replace(/\\"/g, '"');
    const m3u8Re = /https?:\/\/[^\s"'<>\\)]+\.m3u8(?:\?[^\s"'<>\\)]*)?/gi;
    const seen = {};
    const streams = [];
    let m;

    while ((m = m3u8Re.exec(unescaped)) !== null) {
      const u = decodeEntities(m[0]);
      if (seen[u]) continue;
      seen[u] = true;
      streams.push({
        url: u,
        quality: "Auto (HLS · fMP4)",
        isHls: true,
        headers: {
          Referer: DEFAULT_BASE_URL + "/",
          "User-Agent": DEFAULT_UA
        },
        audioLanguages: ["Japanese"],
        subtitles: []
      });
    }

    return { streams: streams };
  }
};

if (typeof module !== "undefined" && module.exports) module.exports = provider;
if (typeof globalThis !== "undefined") globalThis.provider = provider;
provider;
