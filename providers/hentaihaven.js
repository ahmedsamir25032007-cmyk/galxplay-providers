/**
 * GalxPlay Provider: HentaiHaven (18+ Hentai)
 * Source: https://hentaihaven.xxx (CMS JSON API: https://cms.hentaihaven.xxx)
 * Features: Latest Episodes, Trending, Uncensored, New Releases, Top Genres,
 * title-ranked search, embedded metadata, and direct fMP4 HLS playlists.
 */

const DEFAULT_BASE_URL = "https://hentaihaven.xxx";
const DEFAULT_CMS_URL = "https://cms.hentaihaven.xxx";
const DEFAULT_IMG_BASE = "https://img.hentaihaven.xxx";
const DEFAULT_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

const CATEGORIES = {
  latest_episodes: { title: "Latest Episodes", type: "episodes" },
  trending: { title: "Trending", type: "trending" },
  uncensored: { title: "Uncensored Hentai", type: "genre", genreId: 107, uncensored: true },
  new_releases: { title: "New Releases", type: "manga", orderby: "date" },
  harem: { title: "Harem", type: "genre", genreId: 105 },
  milf: { title: "Milf", type: "genre", genreId: 208 },
  school: { title: "Hentai School", type: "genre", genreId: 815 },
  romance: { title: "Romance", type: "genre", genreId: 103 }
};

const HOME_ORDER = [
  "latest_episodes",
  "trending",
  "uncensored",
  "new_releases",
  "harem",
  "milf",
  "school",
  "romance"
];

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
    Accept: "application/json,text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9"
  };
  if (referer) headers.Referer = referer;
  const raw = await host.httpGet(url, JSON.stringify(headers));
  return parseHostResponse(raw, url);
}

async function fetchJson(url) {
  const res = await httpGet(url, DEFAULT_BASE_URL + "/");
  if (!res || !res.ok || !res.body) return null;
  try {
    return JSON.parse(res.body);
  } catch (e) {
    return null;
  }
}

function decodeEntities(str) {
  return String(str || "")
    .replace(/&#0*38;|&amp;/gi, "&")
    .replace(/&quot;|&#0*34;/gi, '"')
    .replace(/&#0*39;|&apos;|&#8217;|&#8216;/gi, "'")
    .replace(/&#8211;|&ndash;/gi, "-")
    .replace(/&#8212;|&mdash;/gi, "—")
    .replace(/&#8230;|&hellip;/gi, "...")
    .replace(/&nbsp;/gi, " ")
    .replace(/\\\//g, "/")
    .replace(/\\"/g, '"')
    .trim();
}

function stripTags(html) {
  return decodeEntities(
    String(html || "")
      .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{2,}/g, "\n")
  ).trim();
}

function isValidHttpUrl(url) {
  return /^https?:\/\/[a-z0-9.-]+\.[a-z]{2,}(?:\/|$)/i.test(String(url || "").trim());
}

function resolveThumb(raw) {
  const s = decodeEntities(raw).trim();
  if (!s) return "";
  if (isValidHttpUrl(s)) return s;
  if (/^https?:\/\//i.test(s)) return "";
  const clean = s.replace(/^\/+/, "");
  return clean ? DEFAULT_IMG_BASE + "/" + clean : "";
}

function formatViews(views) {
  const n = Number(views) || 0;
  if (n >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, "") + "M views";
  if (n >= 1000) return Math.round(n / 1000) + "K views";
  return n > 0 ? n + " views" : "";
}

function extractYear(dateStr) {
  const m = String(dateStr || "").match(/^(\d{4})/);
  return m ? m[1] : "";
}

function extractEpisodeNumber(slug, name, fallback) {
  const s = String(slug || "") + " " + String(name || "");
  const m = s.match(/(?:episode|ep)[\s_-]*(\d+)/i) || s.match(/(\d+)/);
  return m ? parseInt(m[1], 10) : fallback;
}

function mapWpMangaRow(row, forceUncensored) {
  if (!row || !row.slug) return null;
  const slug = String(row.slug);
  const title = decodeEntities((row.title && row.title.rendered) || slug);
  const thumb = resolveThumb(row.meta && row.meta.vraven_remote_thumbnail);
  const genreIds = Array.isArray(row["wp-manga-genre"]) ? row["wp-manga-genre"] : [];
  const isUncensored = forceUncensored || genreIds.indexOf(107) !== -1;

  return {
    id: slug,
    title: title,
    url: DEFAULT_BASE_URL + "/watch/" + slug + "/",
    posterUrl: thumb,
    backdropUrl: thumb,
    type: "SERIES",
    year: extractYear(row.date),
    quality: isUncensored ? "Uncensored · HD" : "HD · HLS",
    rating: "",
    languages: ["Japanese"]
  };
}

async function fetchCategoryItems(categoryId, page, perPage) {
  const cat = CATEGORIES[categoryId] || CATEGORIES.latest_episodes;
  const p = Math.max(1, Number(page) || 1);
  const limit = Math.max(1, Number(perPage) || 24);

  if (cat.type === "episodes") {
    const data = await fetchJson(
      DEFAULT_CMS_URL + "/wp-json/hhaven/v1/episodes?per_page=" + Math.max(limit, 30) + "&page=" + p
    );
    const rows = data && Array.isArray(data.items) ? data.items : [];
    const seen = {};
    const items = [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const slug = r && r.manga_slug ? String(r.manga_slug) : "";
      if (!slug || seen[slug]) continue;
      seen[slug] = true;
      const poster = resolveThumb(r.cover_url) || resolveThumb(r.thumbnail_url) || resolveThumb(r.indexable_thumbnail_url);
      const epLabel = decodeEntities(r.episode_title || "");
      items.push({
        id: slug,
        title: decodeEntities(r.manga_title || slug),
        url: DEFAULT_BASE_URL + "/watch/" + slug + "/",
        posterUrl: poster,
        backdropUrl: resolveThumb(r.thumbnail_url) || poster,
        type: "SERIES",
        year: extractYear(r.date),
        quality: epLabel ? epLabel + " · HD" : "HD · HLS",
        rating: "",
        languages: ["Japanese"]
      });
      if (items.length >= limit) break;
    }
    return items;
  }

  if (cat.type === "trending") {
    const data = await fetchJson(
      DEFAULT_CMS_URL + "/wp-json/hhaven/v1/catalog/trending?per_page=" + limit + "&page=" + p
    );
    const rows = data && Array.isArray(data.items) ? data.items : [];
    const items = [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!r || !r.slug) continue;
      const poster = resolveThumb(r.thumbnail_url);
      const viewsLabel = formatViews(r.views);
      const rankLabel = r.rank ? "#" + r.rank : "";
      const quality = rankLabel && viewsLabel ? rankLabel + " · " + viewsLabel : (viewsLabel || "Trending · HD");
      items.push({
        id: String(r.slug),
        title: decodeEntities(r.title || r.slug),
        url: DEFAULT_BASE_URL + "/watch/" + r.slug + "/",
        posterUrl: poster,
        backdropUrl: poster,
        type: "SERIES",
        year: extractYear(r.date),
        quality: quality,
        rating: "",
        languages: ["Japanese"]
      });
    }
    return items;
  }

  let apiUrl =
    DEFAULT_CMS_URL +
    "/wp-json/wp/v2/wp-manga?per_page=" +
    limit +
    "&page=" +
    p +
    "&orderby=" +
    (cat.orderby || "modified") +
    "&order=desc";

  if (cat.type === "genre" && cat.genreId) {
    apiUrl += "&wp-manga-genre=" + cat.genreId;
  }

  const arr = await fetchJson(apiUrl);
  if (!Array.isArray(arr)) return [];
  return arr
    .map(function (row) { return mapWpMangaRow(row, Boolean(cat.uncensored)); })
    .filter(Boolean);
}

function parseWatchSlug(url) {
  const clean = String(url || "").trim();
  const m = clean.match(/\/watch\/([^/?#]+)(?:\/([^/?#]+))?/i);
  if (m) return { slug: m[1], epSlug: m[2] || "" };
  const parts = clean.replace(/^https?:\/\/[^/]+/i, "").split("/").filter(Boolean);
  return { slug: parts[0] || "", epSlug: parts[1] || "" };
}

const provider = {
  meta: {
    id: "hentaihaven",
    name: "HentaiHaven",
    version: "1.1.0",
    baseUrl: DEFAULT_BASE_URL
  },

  async getHome(page) {
    const p = Math.max(1, Number(page) || 1);
    if (p > 1) {
      const items = await fetchCategoryItems("latest_episodes", p, 24);
      return {
        sections: items.length
          ? [{ title: "Latest Episodes — Page " + p, categoryId: "latest_episodes", items: items }]
          : []
      };
    }

    const settled = await Promise.all(
      HOME_ORDER.map(function (key) {
        const cfg = CATEGORIES[key];
        return fetchCategoryItems(key, 1, 20)
          .then(function (items) {
            if (!items || !items.length) return null;
            return { title: cfg.title, categoryId: key, items: items };
          })
          .catch(function () {
            return null;
          });
      })
    );

    return { sections: settled.filter(Boolean) };
  },

  async getCategory(categoryId, page) {
    const key = String(categoryId || "").trim().toLowerCase();
    const items = await fetchCategoryItems(CATEGORIES[key] ? key : "latest_episodes", page, 24);
    return { items: items };
  },

  async search(query, page) {
    const q = String(query || "").trim();
    if (!q) return { items: [] };
    const p = Math.max(1, Number(page) || 1);
    const apiUrl =
      DEFAULT_CMS_URL +
      "/wp-json/wp/v2/wp-manga?per_page=30&page=" +
      p +
      "&search=" +
      encodeURIComponent(q);

    const arr = await fetchJson(apiUrl);
    if (!Array.isArray(arr)) return { items: [] };

    const qLower = q.toLowerCase();
    const qSlug = qLower.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

    const scored = arr
      .map(function (row, idx) {
        const item = mapWpMangaRow(row, false);
        if (!item) return null;
        const tLower = item.title.toLowerCase();
        const sLower = item.id.toLowerCase();
        let score = 0;
        if (tLower === qLower || (qSlug && sLower === qSlug)) score = 4;
        else if (tLower.indexOf(qLower) === 0 || (qSlug && sLower.indexOf(qSlug) === 0)) score = 3;
        else if (tLower.indexOf(qLower) !== -1 || (qSlug && sLower.indexOf(qSlug) !== -1)) score = 2;
        else score = 1;
        return { item: item, score: score, idx: idx };
      })
      .filter(Boolean);

    scored.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.idx - b.idx;
    });

    return {
      items: scored.map(function (x) { return x.item; })
    };
  },

  async getDetails(url) {
    const parsed = parseWatchSlug(url);
    const slug = parsed.slug;
    if (!slug) throw new Error("Invalid HentaiHaven series URL");

    const seriesUrl = DEFAULT_BASE_URL + "/watch/" + slug + "/";
    const results = await Promise.all([
      fetchJson(DEFAULT_CMS_URL + "/wp-json/wp/v2/wp-manga?slug=" + encodeURIComponent(slug) + "&_embed=1"),
      fetchJson(DEFAULT_CMS_URL + "/wp-json/hhaven/v1/manga/by-slug/" + encodeURIComponent(slug) + "/chapters")
    ]);

    const mangaArr = Array.isArray(results[0]) ? results[0] : [];
    const manga = mangaArr[0] || null;
    const chapters = Array.isArray(results[1]) ? results[1] : [];

    let title = manga ? decodeEntities((manga.title && manga.title.rendered) || slug) : slug;
    let posterUrl = manga ? resolveThumb(manga.meta && manga.meta.vraven_remote_thumbnail) : "";
    let year = manga ? extractYear(manga.date) : "";
    let synopsis = manga && manga.content && manga.content.rendered ? stripTags(manga.content.rendered) : "";
    let genres = [];

    if (manga && manga._embedded && Array.isArray(manga._embedded["wp:term"])) {
      const termGroups = manga._embedded["wp:term"];
      for (let i = 0; i < termGroups.length; i++) {
        const group = termGroups[i];
        if (!Array.isArray(group)) continue;
        for (let j = 0; j < group.length; j++) {
          const t = group[j];
          if (t && t.taxonomy === "wp-manga-genre" && t.name) {
            const gName = decodeEntities(t.name);
            if (genres.indexOf(gName) === -1) genres.push(gName);
          }
        }
      }
    }

    const episodes = [];
    for (let i = 0; i < chapters.length; i++) {
      const ch = chapters[i];
      if (!ch || ch.is_deleted) continue;
      const epSlug = String(ch.episode_slug || ch.chapter_slug || "").trim();
      if (!epSlug) continue;
      const epName = decodeEntities(ch.chapter_name || ("Episode " + (i + 1)));
      const epNum = extractEpisodeNumber(epSlug, epName, i + 1);
      const epThumb = resolveThumb(ch.indexable_thumbnail_url) || posterUrl;
      episodes.push({
        id: slug + "-" + epSlug,
        season: 1,
        number: epNum,
        title: epName,
        url: DEFAULT_BASE_URL + "/watch/" + slug + "/" + epSlug + "/",
        thumbnailUrl: epThumb
      });
    }

    // Fallback to HTML scrape if chapters API returned empty
    if (!episodes.length) {
      const htmlRes = await httpGet(seriesUrl, DEFAULT_BASE_URL + "/");
      if (htmlRes && htmlRes.ok && htmlRes.body) {
        const html = htmlRes.body;
        if (!posterUrl) {
          const ogImgM = html.match(/property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
          if (ogImgM) posterUrl = resolveThumb(ogImgM[1]);
        }
        const escapedSlug = slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const epRe = new RegExp("href=[\"'](\\/watch\\/" + escapedSlug + "\\/episode-[^\"'#?]+\\/?)[\"']", "gi");
        const seen = {};
        let m;
        while ((m = epRe.exec(html)) !== null) {
          const epPath = m[1];
          if (seen[epPath]) continue;
          seen[epPath] = true;
          const epNum = extractEpisodeNumber(epPath, "", episodes.length + 1);
          episodes.push({
            id: slug + "-ep-" + epNum,
            season: 1,
            number: epNum,
            title: "Episode " + epNum,
            url: DEFAULT_BASE_URL + epPath,
            thumbnailUrl: posterUrl
          });
        }
      }
    }

    episodes.sort(function (a, b) { return a.number - b.number; });

    const isUncensored =
      (manga && Array.isArray(manga["wp-manga-genre"]) && manga["wp-manga-genre"].indexOf(107) !== -1) ||
      genres.some(function (g) { return /uncensored/i.test(g); });

    return {
      item: {
        id: slug,
        title: title,
        url: seriesUrl,
        posterUrl: posterUrl,
        backdropUrl: posterUrl,
        type: episodes.length > 1 ? "SERIES" : "MOVIE",
        year: year,
        quality: isUncensored ? "Uncensored · HD" : "HD · HLS",
        languages: ["Japanese"],
        genres: genres.length ? genres : ["Hentai"],
        rating: "",
        synopsis: synopsis
      },
      episodes: episodes
    };
  },

  async getStreams(url) {
    const epUrl = /^https?:\/\//i.test(url)
      ? url
      : DEFAULT_BASE_URL + "/" + String(url || "").replace(/^\/+/, "");
    const parsed = parseWatchSlug(epUrl);
    const streams = [];
    const seen = {};

    function pushStream(rawUrl, label) {
      const u = decodeEntities(rawUrl);
      if (!isValidHttpUrl(u) || /preview\.mp4/i.test(u) || seen[u]) return;
      seen[u] = true;
      const isHls = /\.m3u8(\?|$)/i.test(u);
      streams.push({
        url: u,
        quality: label || (isHls ? "Auto (HLS · HD)" : "HD · MP4"),
        isHls: isHls,
        headers: {
          Referer: DEFAULT_BASE_URL + "/",
          "User-Agent": DEFAULT_UA
        },
        audioLanguages: ["Japanese"],
        subtitles: []
      });
    }

    // Primary: fast JSON chapters API
    if (parsed.slug) {
      const chapters = await fetchJson(
        DEFAULT_CMS_URL + "/wp-json/hhaven/v1/manga/by-slug/" + encodeURIComponent(parsed.slug) + "/chapters"
      );
      if (Array.isArray(chapters) && chapters.length) {
        const active = chapters.filter(function (c) { return c && !c.is_deleted; });
        let target = null;
        if (parsed.epSlug) {
          for (let i = 0; i < active.length; i++) {
            const c = active[i];
            if (c.episode_slug === parsed.epSlug || c.chapter_slug === parsed.epSlug) {
              target = c;
              break;
            }
          }
        }
        if (!target && !parsed.epSlug && active.length) {
          target = active[0];
        }
        if (target) {
          pushStream(target.chapter_content, "Auto (HLS · HD)");
          pushStream(target.indexable_content_url, "Auto (HLS · Mirror)");
        }
      }
    }

    // Fallback: HTML page extraction
    if (!streams.length) {
      const res = await httpGet(epUrl, DEFAULT_BASE_URL + "/");
      if (res && res.ok && res.body) {
        const unescaped = res.body.replace(/\\\//g, "/").replace(/\\"/g, '"');
        const m3u8Re = /https?:\/\/[^\s"'<>\\)]+\.m3u8(?:\?[^\s"'<>\\)]*)?/gi;
        let m;
        while ((m = m3u8Re.exec(unescaped)) !== null) {
          pushStream(m[0], "Auto (HLS · HD)");
        }
      }
    }

    return { streams: streams };
  }
};

if (typeof module !== "undefined" && module.exports) module.exports = provider;
if (typeof globalThis !== "undefined") globalThis.provider = provider;
provider;
