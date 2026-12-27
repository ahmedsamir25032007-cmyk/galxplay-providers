const DEFAULT_BASE_URL = "https://123av.com";
const DEFAULT_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

const CATEGORY_PATHS = {
  "most-viewed": "/en/censored?sort=views",
  popular: "/en/censored?sort=views",
  "censored-most-viewed": "/en/censored?sort=views",
  "today-hot": "/en/hot",
  hot: "/en/hot",
  trending: "/en/hot",
  new: "/en/new",
  latest: "/en/new",
  movies: "/en/new",
  recent: "/en/recent",
  "uncensored-most-viewed": "/en/uncensored?sort=views",
  uncensored: "/en/uncensored",
  "uncensored-leak": "/en/uncensored",
  censored: "/en/censored",
  missav: "/en/missav?sort=views",
  "missav-latest": "/en/missav",
  jable: "/en/jable"
};

const SEARCH_SHORTCUTS = {
  "most viewed": "most-viewed",
  "most views": "most-viewed",
  "top viewed": "most-viewed",
  "today hot": "today-hot",
  hot: "today-hot",
  trending: "today-hot",
  "new releases": "new",
  "new release": "new",
  new: "new",
  latest: "new",
  recent: "recent",
  uncensored: "uncensored",
  "uncensored leak": "uncensored",
  "uncensored most viewed": "uncensored-most-viewed",
  censored: "censored",
  missav: "missav",
  jable: "jable"
};

function getBaseUrl() {
  try {
    if (typeof BASE_URL_OVERRIDE === "string" && BASE_URL_OVERRIDE.trim()) {
      return BASE_URL_OVERRIDE.trim().replace(/\/+$/, "");
    }
  } catch (_) {}
  try {
    if (typeof provider !== "undefined" && provider && provider.meta && provider.meta.baseUrl) {
      return String(provider.meta.baseUrl).trim().replace(/\/+$/, "");
    }
  } catch (_) {}
  return DEFAULT_BASE_URL;
}

function getOrigin(url) {
  const m = String(url || "").match(/^(https?:\/\/[^\/?#]+)/i);
  return m ? m[1] : DEFAULT_BASE_URL;
}

function resolveUrl(raw, baseUrl) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return s;
  if (s.indexOf("//") === 0) return "https:" + s;
  const origin = getOrigin(baseUrl || getBaseUrl());
  if (s.charAt(0) === "/") return origin + s;
  const dir = String(baseUrl || origin).replace(/[#?][\s\S]*$/, "").replace(/\/[^\/]*$/, "/");
  return dir + s;
}

function appendQueryParam(path, key, value) {
  const sep = path.indexOf("?") === -1 ? "?" : "&";
  return path + sep + encodeURIComponent(key) + "=" + encodeURIComponent(String(value));
}

function decodeEntities(str) {
  return String(str || "")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#(\d+);/g, function (_, n) { return String.fromCharCode(Number(n)); })
    .replace(/&#x([0-9a-f]+);/gi, function (_, h) { return String.fromCharCode(parseInt(h, 16)); });
}

function stripTags(html) {
  return decodeEntities(String(html || "").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

function normalizeSlug(urlOrSlug) {
  const s = String(urlOrSlug || "").trim();
  const m = s.match(/\/(?:[a-z]{2}\/)?v\/([^\/?#]+)/i);
  if (m && m[1]) return m[1].toLowerCase();
  return s.replace(/^https?:\/\/[^\/]+/i, "").replace(/^\/+|\/+$/g, "").toLowerCase();
}

function formatCodeFromSlug(slug) {
  const clean = String(slug || "").toLowerCase();
  const m = clean.match(/^([a-z]{2,7}-\d{2,5})/i);
  if (m && m[1]) return m[1].toUpperCase();
  const fc2 = clean.match(/(fc2-ppv-\d{5,8})/i);
  if (fc2 && fc2[1]) return fc2[1].toUpperCase();
  return "";
}

async function fetchHttpRaw(url, referer, extraHeaders) {
  const hdrs = {
    "User-Agent": DEFAULT_UA,
    "Accept-Language": "en-US,en;q=0.9",
    Accept: "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8"
  };
  if (referer) hdrs.Referer = referer;
  if (extraHeaders) {
    const keys = Object.keys(extraHeaders);
    for (let i = 0; i < keys.length; i++) {
      hdrs[keys[i]] = extraHeaders[keys[i]];
    }
  }
  const raw = await host.httpGet(url, JSON.stringify(hdrs));
  let parsed = null;
  try {
    parsed = JSON.parse(raw);
  } catch (_) {
    parsed = { status: 0, ok: false, url: url, body: "" };
  }
  return parsed;
}

async function fetchPage(pathOrUrl, refererPath) {
  const base = getBaseUrl();
  const fullUrl = /^https?:\/\//i.test(pathOrUrl) ? pathOrUrl : (base + (pathOrUrl.charAt(0) === "/" ? pathOrUrl : "/" + pathOrUrl));
  const ref = refererPath
    ? (/^https?:\/\//i.test(refererPath) ? refererPath : (base + refererPath))
    : (base + "/en");
  const res = await fetchHttpRaw(fullUrl, ref);
  if (res && res.ok && res.body) {
    return { ok: true, html: res.body, finalUrl: res.url || fullUrl, baseUrl: getOrigin(res.url || fullUrl) };
  }
  return { ok: false, html: "", finalUrl: fullUrl, baseUrl: base };
}

function extractCardsFromHtml(html, baseUrl) {
  const items = [];
  const seen = {};
  const chunks = String(html || "").split(/<div[^>]+class=["']card(?:\s+[^"']*)?["'][^>]*>/i);

  for (let i = 1; i < chunks.length; i++) {
    const block = chunks[i].slice(0, 3200);
    const linkM =
      block.match(/<a[^>]+class=["'][^"']*card__cover[^"']*["'][^>]+href=["']([^"']+)["']/i) ||
      block.match(/<a[^>]+href=["']([^"']+)["'][^>]+class=["'][^"']*card__cover[^"']*["']/i) ||
      block.match(/<a[^>]+class=["'][^"']*card__link[^"']*["'][^>]+href=["']([^"']+)["']/i) ||
      block.match(/href=["'](\/(?:[a-z]{2}\/)?v\/[^"']+)["']/i);
    if (!linkM || !linkM[1]) continue;

    const videoUrl = resolveUrl(linkM[1], baseUrl);
    const slug = normalizeSlug(videoUrl);
    if (!slug || seen[slug]) continue;
    seen[slug] = true;

    const imgM =
      block.match(/<img[^>]+class=["'][^"']*card__img[^"']*["'][^>]*>/i) ||
      block.match(/<img[^>]+src=["'][^"']+["'][^>]*>/i);
    let posterUrl = "";
    if (imgM && imgM[0]) {
      const srcM =
        imgM[0].match(/data-src=["']([^"']+)["']/i) ||
        imgM[0].match(/src=["']([^"']+)["']/i);
      if (srcM && srcM[1]) posterUrl = resolveUrl(srcM[1], baseUrl);
    }

    const titleM =
      block.match(/<a[^>]+class=["'][^"']*card__link[^"']*["'][^>]*>([\s\S]*?)<\/a>/i) ||
      block.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i);
    let rawTitle = titleM && titleM[1] ? stripTags(titleM[1]) : "";
    const code = formatCodeFromSlug(slug);
    let title = rawTitle || code || slug.toUpperCase();
    if (code && title.toUpperCase().indexOf(code) === -1) {
      title = code + " — " + title;
    }

    let duration = "";
    const durM = block.match(/<span[^>]+class=["'][^"']*card__dur[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);
    if (durM && durM[1]) {
      const dTxt = stripTags(durM[1]);
      if (/^\d{1,2}:\d{2}(?::\d{2})?$/.test(dTxt)) duration = dTxt;
    }

    const langs = [];
    if (/english[- ]sub|eng sub/i.test(slug + " " + title)) langs.push("English Sub");
    if (/uncensored/i.test(slug + " " + title)) langs.push("Uncensored");
    if (!langs.length) langs.push("Japanese");

    items.push({
      id: slug,
      title: title,
      url: videoUrl,
      posterUrl: posterUrl,
      backdropUrl: posterUrl,
      type: "MOVIE",
      year: "",
      quality: duration ? ("HD · " + duration) : "HD",
      languages: langs,
      genres: [],
      rating: "",
      synopsis: ""
    });
  }
  return items;
}

function qualityRankFromLabel(label) {
  const s = String(label || "").toLowerCase();
  if (s.indexOf("2160") !== -1 || s.indexOf("4k") !== -1) return 4000;
  if (s.indexOf("1080") !== -1) return 1080;
  if (s.indexOf("720") !== -1) return 720;
  if (s.indexOf("480") !== -1) return 480;
  if (s.indexOf("360") !== -1) return 360;
  if (s.indexOf("auto") !== -1) return 9500;
  const m = s.match(/(\d{3,4})p/);
  return m ? Number(m[1]) : 500;
}

function parseMasterHlsVariants(m3u8Text, masterUrl) {
  const lines = String(m3u8Text || "").split(/\r?\n/);
  const variants = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.indexOf("#EXT-X-STREAM-INF:") === 0) {
      let nextUrl = "";
      for (let j = i + 1; j < lines.length; j++) {
        const cand = lines[j].trim();
        if (!cand || cand.charAt(0) === "#") continue;
        nextUrl = cand;
        i = j;
        break;
      }
      if (!nextUrl) continue;
      const resM = line.match(/RESOLUTION=(\d+)x(\d+)/i);
      const height = resM ? Number(resM[2]) : 0;
      let label = "HD";
      if (height >= 2000) label = "4K";
      else if (height >= 1000) label = "1080p";
      else if (height >= 680) label = "720p";
      else if (height >= 440) label = "480p";
      else if (height >= 300) label = "360p";
      else if (height > 0) label = height + "p";
      variants.push({
        url: resolveUrl(nextUrl, masterUrl),
        label: label,
        rank: height > 0 ? height : qualityRankFromLabel(label)
      });
    }
  }
  return variants;
}

function extractEmbedUrlsFromWatchPage(html) {
  const urls = [];
  const seen = {};
  function add(raw) {
    const clean = decodeEntities(String(raw || ""))
      .replace(/\\u0022/gi, '"')
      .replace(/\\u0026/gi, "&")
      .replace(/\\+\//g, "/")
      .trim();
    if (!clean || clean.indexOf("http") !== 0 || seen[clean]) return;
    seen[clean] = true;
    urls.push(clean);
  }

  const pMatch = String(html || "").match(/player\(JSON\.parse\('([^']+)'\)/i);
  if (pMatch && pMatch[1]) {
    try {
      const jsonText = decodeEntities(pMatch[1])
        .replace(/\\u0022/gi, '"')
        .replace(/\\u0027/gi, "'")
        .replace(/\\u0026/gi, "&");
      const eps = JSON.parse(jsonText);
      if (Array.isArray(eps)) {
        for (let i = 0; i < eps.length; i++) {
          if (eps[i] && eps[i].url) add(eps[i].url);
        }
      }
    } catch (_) {}
  }

  if (!urls.length) {
    const fallback = String(html || "").match(/https?:(?:\\*\/){2}[a-z0-9.-]+(?:\\*\/)e(?:\\*\/)[A-Za-z0-9_-]+(?:\?[^"'\s\\<>]*)?/gi) || [];
    for (let i = 0; i < fallback.length; i++) add(fallback[i]);
  }
  return urls;
}

function extractLinkTexts(htmlChunk, pathPattern) {
  const out = [];
  const seen = {};
  const re = new RegExp('<a[^>]+href=["\']([^"\']*' + pathPattern + '[^"\']*)["\'][^>]*>([\\s\\S]*?)<\\/a>', "gi");
  let m;
  while ((m = re.exec(htmlChunk)) !== null) {
    const txt = stripTags(m[2]);
    if (txt && !seen[txt.toLowerCase()]) {
      seen[txt.toLowerCase()] = true;
      out.push(txt);
    }
  }
  return out;
}

const provider = {
  meta: {
    id: "123av",
    name: "123AV",
    version: "1.0.1",
    baseUrl: DEFAULT_BASE_URL
  },

  async getHome(page) {
    const p = Math.max(1, Number(page) || 1);
    if (p > 1) {
      const res = await fetchPage("/en/new?page=" + p, "/en/new");
      if (!res.ok) return { sections: [] };
      const items = extractCardsFromHtml(res.html, res.baseUrl);
      return {
        sections: items.length
          ? [{ title: "New Releases — Page " + p, categoryId: "new", items: items }]
          : []
      };
    }

    const batch1 = [
      { title: "Most Viewed (Censored)", categoryId: "most-viewed", path: "/en/censored?sort=views" },
      { title: "Today Hot", categoryId: "today-hot", path: "/en/hot" },
      { title: "New Releases", categoryId: "new", path: "/en/new" },
      { title: "Recently Added", categoryId: "recent", path: "/en/recent" }
    ];
    const batch2 = [
      { title: "Uncensored · Most Viewed", categoryId: "uncensored-most-viewed", path: "/en/uncensored?sort=views" },
      { title: "Uncensored", categoryId: "uncensored", path: "/en/uncensored" },
      { title: "MissAV Picks", categoryId: "missav", path: "/en/missav?sort=views" },
      { title: "Jable Picks", categoryId: "jable", path: "/en/jable" }
    ];

    const res1 = await Promise.all(batch1.map(function (s) { return fetchPage(s.path, "/en"); }));
    const res2 = await Promise.all(batch2.map(function (s) { return fetchPage(s.path, "/en"); }));
    const allSpecs = batch1.concat(batch2);
    const allRes = res1.concat(res2);
    const sections = [];

    for (let i = 0; i < allSpecs.length; i++) {
      const r = allRes[i];
      if (!r || !r.ok) continue;
      const items = extractCardsFromHtml(r.html, r.baseUrl);
      if (items.length) {
        sections.push({
          title: allSpecs[i].title,
          categoryId: allSpecs[i].categoryId,
          items: items.slice(0, 18)
        });
      }
    }

    if (!sections.length) {
      throw new Error("Failed to load 123AV catalog");
    }
    return { sections: sections };
  },

  async getCategory(categoryId, page) {
    const key = String(categoryId || "").trim().toLowerCase();
    const p = Math.max(1, Number(page) || 1);
    const basePath = CATEGORY_PATHS[key];
    if (!basePath) {
      return await provider.search(categoryId, p);
    }
    const path = p > 1 ? appendQueryParam(basePath, "page", p) : basePath;
    const res = await fetchPage(path, basePath);
    if (!res.ok) return { items: [] };
    return { items: extractCardsFromHtml(res.html, res.baseUrl) };
  },

  async search(query, page) {
    const q = String(query || "")
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/\s+/g, " ")
      .trim();
    if (!q) return { items: [] };
    const p = Math.max(1, Number(page) || 1);

    const lowerQ = q.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(SEARCH_SHORTCUTS, lowerQ)) {
      return await provider.getCategory(SEARCH_SHORTCUTS[lowerQ], p);
    }

    let searchPath = "/en/search?keyword=" + encodeURIComponent(q);
    if (p > 1) searchPath = appendQueryParam(searchPath, "page", p);
    const res = await fetchPage(searchPath, "/en");
    if (!res.ok) return { items: [] };
    return { items: extractCardsFromHtml(res.html, res.baseUrl) };
  },

  async getDetails(url) {
    const res = await fetchPage(url, "/en");
    if (!res.ok || !res.html) {
      throw new Error("Failed to load 123AV details");
    }
    const html = res.html;
    const slug = normalizeSlug(res.finalUrl || url) || "123av-video";

    const h1M = html.match(/<h1[^>]*class=["'][^"']*watch__title[^"']*["'][^>]*>([\s\S]*?)<\/h1>/i)
      || html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const ogTitleM = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)
      || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i);
    let title = (h1M && stripTags(h1M[1]))
      || (ogTitleM && decodeEntities(ogTitleM[1]).replace(/\s*[—|-]\s*123AV\s*$/i, "").trim())
      || formatCodeFromSlug(slug)
      || slug;

    let posterUrl = "";
    const bgM = html.match(/class=["']player["'][^>]*style=["'][^"']*background-image\s*:\s*url\(['"]?([^'")]+)['"]?\)/i);
    const ogImgM = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)
      || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
    if (bgM && bgM[1]) posterUrl = resolveUrl(bgM[1], res.baseUrl);
    else if (ogImgM && ogImgM[1]) posterUrl = resolveUrl(ogImgM[1], res.baseUrl);

    let synopsis = "";
    const descM = html.match(/<p[^>]*class=["'][^"']*watch__desc-text[^"']*["'][^>]*>([\s\S]*?)<\/p>/i);
    if (descM && descM[1]) synopsis = stripTags(descM[1]);

    // Slice main watch section so header nav links never leak into cast/genres
    let watchChunk = html;
    const headIdx = html.indexOf("watch__headinfo");
    if (headIdx !== -1) {
      watchChunk = html.slice(headIdx);
      const gridIdx = watchChunk.indexOf('<div class="grid"');
      if (gridIdx !== -1) watchChunk = watchChunk.slice(0, gridIdx);
    }

    const cast = extractLinkTexts(watchChunk, "\\/en\\/actresses\\/").slice(0, 10);
    const genres = extractLinkTexts(watchChunk, "\\/en\\/genres\\/").slice(0, 8);
    let year = "";
    const dateM = watchChunk.match(/\b(20\d{2}|19\d{2})-\d{2}-\d{2}\b/);
    if (dateM && dateM[1]) year = dateM[1];

    const langs = [];
    if (/english[- ]sub|eng sub/i.test(res.finalUrl + " " + title)) langs.push("English Sub");
    if (/uncensored/i.test(res.finalUrl + " " + title)) langs.push("Uncensored");
    if (!langs.length) langs.push("Japanese");

    return {
      item: {
        id: slug,
        title: title,
        url: res.finalUrl,
        posterUrl: posterUrl,
        backdropUrl: posterUrl,
        type: "MOVIE",
        year: year,
        quality: "1080p",
        languages: langs,
        genres: genres,
        rating: "",
        synopsis: synopsis,
        cast: cast
      },
      episodes: []
    };
  },

  async getStreams(url) {
    const res = await fetchPage(url, "/en");
    if (!res.ok || !res.html) {
      throw new Error("Failed to load 123AV video page");
    }

    const embedUrls = extractEmbedUrlsFromWatchPage(res.html);
    if (!embedUrls.length) {
      throw new Error("No embed player found on 123AV page");
    }

    const candidates = [];
    const seenStream = {};
    function addStream(streamUrl, label, rank, headers) {
      if (!streamUrl || seenStream[streamUrl]) return;
      seenStream[streamUrl] = true;
      candidates.push({
        _rank: rank,
        url: streamUrl,
        quality: label + " (HLS)",
        isHls: true,
        headers: headers,
        audioLanguages: ["Japanese"],
        subtitles: []
      });
    }

    for (let eIdx = 0; eIdx < Math.min(embedUrls.length, 3); eIdx++) {
      const embedUrl = embedUrls[eIdx];
      const embedOrigin = getOrigin(embedUrl);
      const idM = embedUrl.match(/\/e\/([A-Za-z0-9_-]+)/);
      if (!idM || !idM[1]) continue;

      const hashId = idM[1];
      const streamApiUrl = embedOrigin + "/stream?id=" + encodeURIComponent(hashId);
      const apiRes = await fetchHttpRaw(streamApiUrl, embedUrl, {
        Accept: "application/json, */*",
        Origin: embedOrigin
      });
      if (!apiRes || !apiRes.ok || !apiRes.body) continue;

      let m3u8Url = "";
      try {
        const data = JSON.parse(apiRes.body);
        if (data && data.media && data.media.stream) {
          m3u8Url = String(data.media.stream).trim();
        }
      } catch (_) {
        const m = apiRes.body.match(/https?:\/\/[^"'\s\\]+\.m3u8[^"'\s\\]*/i);
        if (m && m[0]) m3u8Url = m[0].replace(/\\\//g, "/");
      }
      if (!m3u8Url) continue;

      const streamHeaders = {
        "User-Agent": DEFAULT_UA,
        Referer: embedOrigin + "/",
        Origin: embedOrigin
      };

      const serverTag = embedUrls.length > 1 ? (" · S" + (eIdx + 1)) : "";
      const masterRes = await fetchHttpRaw(m3u8Url, embedOrigin + "/", {
        Accept: "application/vnd.apple.mpegurl, application/x-mpegURL, */*",
        Origin: embedOrigin
      });

      if (masterRes && masterRes.ok && masterRes.body && masterRes.body.indexOf("#EXTM3U") !== -1) {
        const variants = parseMasterHlsVariants(masterRes.body, m3u8Url);
        for (let v = 0; v < variants.length; v++) {
          addStream(variants[v].url, variants[v].label + serverTag, variants[v].rank, streamHeaders);
        }
        addStream(m3u8Url, "Auto" + serverTag, 9500 - eIdx * 10, streamHeaders);
      } else {
        addStream(m3u8Url, "Auto" + serverTag, 9000 - eIdx * 10, streamHeaders);
      }
    }

    if (!candidates.length) {
      throw new Error("No playable HLS stream found on 123AV");
    }

    candidates.sort(function (a, b) { return b._rank - a._rank; });
    return {
      streams: candidates.map(function (c) {
        return {
          url: c.url,
          quality: c.quality,
          isHls: c.isHls,
          headers: c.headers,
          audioLanguages: c.audioLanguages,
          subtitles: c.subtitles
        };
      })
    };
  }
};
