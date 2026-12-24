const DEFAULT_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

function stripTrailingSlash(url) {
  return String(url || "").trim().replace(/\/+$/, "");
}

function getOrigin(url) {
  const m = String(url || "").match(/^(https?:\/\/[^\/?#]+)/i);
  return m ? m[1] : "";
}

function resolveUrl(baseUrl, href) {
  const raw = String(href || "").trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.startsWith("//")) return "https:" + raw;
  const origin = getOrigin(baseUrl) || stripTrailingSlash(baseUrl);
  return raw.startsWith("/") ? origin + raw : origin + "/" + raw;
}

function buildQuery(params) {
  const parts = [];
  for (const k in params) {
    if (!Object.prototype.hasOwnProperty.call(params, k)) continue;
    const v = params[k];
    if (v === undefined || v === null || v === "") continue;
    parts.push(encodeURIComponent(k) + "=" + encodeURIComponent(String(v)));
  }
  return parts.join("&");
}

function toInt(val, fallback) {
  const n = parseInt(String(val == null ? "" : val), 10);
  return isNaN(n) ? fallback : n;
}

function parseJsonSafe(raw) {
  if (raw && typeof raw === "object") return raw;
  if (typeof raw !== "string") return null;
  try {
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function decodeHtmlText(html) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function extractAttr(tag, attrName) {
  const re = new RegExp(attrName + "\\s*=\\s*([\"'])([\\s\\S]*?)\\1", "i");
  const m = String(tag || "").match(re);
  return m ? m[2].trim() : "";
}

function extractAllTags(html, tagName) {
  const re = new RegExp("<" + tagName + "\\b[^>]*>[\\s\\S]*?<\\/" + tagName + ">", "gi");
  return String(html || "").match(re) || [];
}

function httpGetText(url, headers, timeoutMs) {
  const hdrs = Object.assign({
    "User-Agent": DEFAULT_UA,
    "Accept": "*/*"
  }, headers || {});
  const res = http.request({
    method: "GET",
    url: url,
    headers: hdrs,
    timeoutMs: timeoutMs || 15000
  });
  if (!res || res.status < 200 || res.status >= 400) {
    throw new Error("HTTP " + (res ? res.status : 0) + " for " + url);
  }
  return {
    status: res.status,
    url: res.url || url,
    text: String(res.body || "")
  };
}

function resolveBaseUrlFromMeta(defaultUrl) {
  try {
    if (typeof BASE_URL_OVERRIDE === "string" && BASE_URL_OVERRIDE.trim()) {
      return stripTrailingSlash(BASE_URL_OVERRIDE);
    }
  } catch (e) {}
  try {
    if (typeof provider !== "undefined" && provider && provider.meta && provider.meta.baseUrl) {
      return stripTrailingSlash(provider.meta.baseUrl);
    }
  } catch (e) {}
  return stripTrailingSlash(defaultUrl);
}

const ANIMESALT_BASE = "https://animesalt.in";

function animesaltBaseUrl() {
  return resolveBaseUrlFromMeta(ANIMESALT_BASE);
}

function decodeNextFlight(html) {
  const parts = [];
  const re = /self\.__next_f\.push\(\[1,"([\s\S]*?)"\]\)/g;
  let m;
  while ((m = re.exec(html))) {
    try {
      parts.push(JSON.parse('"' + m[1] + '"'));
    } catch (e) {
      parts.push(m[1]);
    }
  }
  return parts.join("\n");
}

function extractJsonArrayAfter(text, openIdx) {
  if (openIdx < 0 || text[openIdx] !== "[") return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = openIdx; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === "[") depth++;
    else if (ch === "]") {
      depth--;
      if (depth === 0) {
        return parseJsonSafe(text.slice(openIdx, i + 1));
      }
    }
  }
  return null;
}

function parseAnimeSaltCards(html, baseUrl) {
  const out = [];
  const seen = {};
  const anchors = html.match(/<a\b[^>]*href=["'](?:\/(?:series|movies)\/\d+|https?:\/\/[^"']*\/(?:series|movies)\/\d+)[^"']*["'][^>]*>[\s\S]*?<\/a>/gi) || [];
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i];
    const href = extractAttr(a, "href");
    const link = resolveUrl(baseUrl, href);
    if (!link || seen[link]) continue;
    const imgTag = (a.match(/<img\b[^>]*>/i) || [""])[0];
    let img = extractAttr(imgTag, "data-src") || extractAttr(imgTag, "src") || "";
    if (img.indexOf("/_next/image") !== -1) {
      const um = img.match(/[?&]url=([^&]+)/);
      if (um && um[1]) {
        try { img = decodeURIComponent(um[1]); } catch (e) {}
      }
    }
    const poster = resolveUrl(baseUrl, img);
    const title = decodeHtmlText(extractAttr(imgTag, "alt") || a)
      .replace(/^Play Now\s*/i, "")
      .replace(/^Image\s+/i, "")
      .trim();
    if (!title) continue;
    seen[link] = true;
    out.push({
      id: link,
      title: title,
      url: link,
      posterUrl: poster,
      type: link.indexOf("/movies/") !== -1 ? "MOVIE" : "SERIES",
      providerId: "animesalt"
    });
  }
  return out;
}

function extractFlixCloudStreams(fileCode, audioLabel, baseUrl, isDownload) {
  const out = [];
  const pageUrl = "https://flixcloud.cc/d/" + fileCode;
  try {
    const res = httpGetText(pageUrl, { Referer: baseUrl + "/" }, 10000);
    const html = res.text;
    const directMatches = html.match(/https?:\/\/[^\s"'<>\\]+(?:\.mkv|\.mp4|\.m3u8)[^\s"'<>\\]*/gi) || [];
    const seen = {};
    for (let i = 0; i < directMatches.length; i++) {
      const u = directMatches[i].replace(/\\u0026/g, "&");
      if (seen[u]) continue;
      seen[u] = true;
      const isHls = u.indexOf(".m3u8") !== -1;
      out.push({
        url: u,
        quality: "FlixCloud " + (isHls ? "HLS" : "MKV") + (audioLabel ? " · " + audioLabel : ""),
        isHls: isHls,
        headers: { Referer: "https://flixcloud.cc/", "User-Agent": DEFAULT_UA },
        audioLanguages: audioLabel ? [audioLabel] : [],
        subtitles: []
      });
    }
  } catch (e) {}
  return out;
}

const provider = {
  meta: {
    id: "animesalt",
    name: "AnimeSalt",
    version: "1.0.0",
    baseUrl: ANIMESALT_BASE
  },

  getCatalog: function () {
    return [
      { id: "trending", title: "Trending", path: "/browse/trending" },
      { id: "series", title: "Anime Series", path: "/browse/tv" },
      { id: "movies", title: "Anime Movies", path: "/browse/movies" }
    ];
  },

  getHome: function (params) {
    const base = animesaltBaseUrl();
    if (toInt(params && params.page, 1) > 1) return { items: [] };
    const path = (params && params.path) || "/browse/trending";
    const res = httpGetText(resolveUrl(base, path), { Referer: base + "/" });
    return { items: parseAnimeSaltCards(res.text, base) };
  },

  search: function (params) {
    const base = animesaltBaseUrl();
    const q = String((params && params.query) || "").trim();
    if (!q || toInt(params && params.page, 1) > 1) return { items: [] };
    try {
      const apiRes = httpGetText(base + "/api/typeahead?q=" + encodeURIComponent(q), { Referer: base + "/" }, 10000);
      const data = parseJsonSafe(apiRes.text);
      const list = data && Array.isArray(data.results) ? data.results : [];
      if (list.length > 0) {
        return {
          items: list.map(function (it) {
            const seg = String(it.format || "").toUpperCase() === "MOVIE" ? "movies" : "series";
            const link = base + "/" + seg + "/" + it.anilistId;
            return {
              id: link,
              title: String(it.title || "").trim(),
              url: link,
              posterUrl: resolveUrl(base, it.image || ""),
              type: seg === "movies" ? "MOVIE" : "SERIES",
              providerId: "animesalt"
            };
          }).filter(function (x) { return x.title; })
        };
      }
    } catch (e) {}
    const res = httpGetText(base + "/search?q=" + encodeURIComponent(q), { Referer: base + "/" });
    return { items: parseAnimeSaltCards(res.text, base) };
  },

  getDetails: function (params) {
    const base = animesaltBaseUrl();
    const pageUrl = resolveUrl(base, (params && params.url) || (params && params.id) || "");
    const res = httpGetText(pageUrl, { Referer: base + "/" });
    const html = res.text;
    const h1M = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const title = decodeHtmlText(h1M ? h1M[1] : "AnimeSalt") || "AnimeSalt";
    const ogImgM = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
    const posterUrl = resolveUrl(base, ogImgM ? ogImgM[1] : "");
    const isMovie = pageUrl.indexOf("/movies/") !== -1 || pageUrl.indexOf("/movie/") !== -1;

    const idMatch = pageUrl.match(/\/(?:series|movies)\/(\d+)/i);
    const animeId = idMatch ? idMatch[1] : "";
    const episodes = [];
    const seenEp = {};

    if (animeId) {
      const flight = decodeNextFlight(html);
      const token = '"animeId":' + animeId;
      const from = flight.indexOf(token);
      const epKey = '"episodes":[';
      const epIdx = flight.indexOf(epKey, from >= 0 ? from : 0);
      if (epIdx >= 0) {
        const rawEps = extractJsonArrayAfter(flight, epIdx + epKey.length - 1);
        if (Array.isArray(rawEps)) {
          for (let i = 0; i < rawEps.length; i++) {
            const ep = rawEps[i];
            const num = toInt(ep && ep.number, 0);
            if (num <= 0 || seenEp[num]) continue;
            seenEp[num] = true;
            const epUrl = base + "/episode/" + animeId + "x" + num;
            episodes.push({
              id: epUrl,
              title: ep.title ? ("Episode " + num + " - " + ep.title) : ("Episode " + num),
              season: toInt(ep.season, 1),
              number: num,
              url: epUrl
            });
          }
        }
      }
    }

    if (episodes.length === 0) {
      const epMatches = html.match(/\/episode\/\d+x\d+/gi) || [];
      for (let i = 0; i < epMatches.length; i++) {
        const path = epMatches[i];
        const m = path.match(/(\d+)x(\d+)/);
        if (!m) continue;
        const num = toInt(m[2], i + 1);
        if (seenEp[num]) continue;
        seenEp[num] = true;
        const epUrl = base + path;
        episodes.push({
          id: epUrl,
          title: "Episode " + num,
          season: toInt(m[1], 1),
          number: num,
          url: epUrl
        });
      }
    }

    if (episodes.length === 0) {
      episodes.push({
        id: pageUrl,
        title: isMovie ? title : "Episode 1",
        season: 1,
        number: 1,
        url: pageUrl
      });
    }

    return {
      item: {
        id: pageUrl,
        title: title,
        url: pageUrl,
        posterUrl: posterUrl,
        synopsis: "",
        type: isMovie ? "MOVIE" : "SERIES",
        providerId: "animesalt"
      },
      episodes: episodes
    };
  },

  getStreams: function (params) {
    const base = animesaltBaseUrl();
    const pageUrl = resolveUrl(base, (params && params.url) || "");
    const isDownload = Boolean(params && params.isDownload);
    const m = pageUrl.match(/\/episode\/(\d+)x(\d+)/i);
    if (!m) return { streams: [] };

    const animeId = m[1];
    const epNum = m[2];
    let servers = [];

    try {
      const apiRes = httpGetText(
        base + "/api/servers?id=" + encodeURIComponent(animeId) + "&ep=" + encodeURIComponent(epNum),
        { Referer: base + "/" },
        12000
      );
      const data = parseJsonSafe(apiRes.text);
      if (data && Array.isArray(data.servers)) servers = data.servers;
    } catch (e) {}

    if (servers.length === 0) {
      try {
        const pageRes = httpGetText(pageUrl, { Referer: base + "/" }, 12000);
        const flight = decodeNextFlight(pageRes.text);
        const markers = ['"initialStreamServers":[', '"fallbackServers":['];
        for (let i = 0; i < markers.length; i++) {
          const idx = flight.indexOf(markers[i]);
          if (idx >= 0) {
            const arr = extractJsonArrayAfter(flight, idx + markers[i].length - 1);
            if (Array.isArray(arr) && arr.length > 0) {
              servers = arr;
              break;
            }
          }
        }
      } catch (e) {}
    }

    const streams = [];
    const seenCodes = {};

    for (let i = 0; i < servers.length; i++) {
      const s = servers[i] || {};
      const u = String(s.url || "");
      const fm = u.match(/flixcloud\.cc\/(?:e|d)\/([A-Za-z0-9_-]+)/i);
      if (fm && fm[1] && !seenCodes[fm[1]]) {
        seenCodes[fm[1]] = true;
        const audio = String(s.type || "").toUpperCase();
        const resolved = extractFlixCloudStreams(fm[1], audio, base, isDownload);
        for (let j = 0; j < resolved.length; j++) streams.push(resolved[j]);
      }
    }

    return { streams: streams };
  }
};
