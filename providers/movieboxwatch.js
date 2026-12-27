const DEFAULT_BASE_URL = "https://officialmoviebox.com";
const DEFAULT_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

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

function getHostName(url) {
  const m = String(url || "").match(/^https?:\/\/([^\/:?#]+)/i);
  return m ? m[1] : "officialmoviebox.com";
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

function getQueryParam(url, key) {
  const str = String(url || "");
  const qIdx = str.indexOf("?");
  if (qIdx === -1) return "";
  const hashIdx = str.indexOf("#", qIdx);
  const query = hashIdx === -1 ? str.slice(qIdx + 1) : str.slice(qIdx + 1, hashIdx);
  const parts = query.split("&");
  for (let i = 0; i < parts.length; i++) {
    const eq = parts[i].indexOf("=");
    const k = eq === -1 ? parts[i] : parts[i].slice(0, eq);
    if (decodeURIComponent(k || "") === key) {
      const rawVal = eq === -1 ? "" : parts[i].slice(eq + 1);
      try {
        return decodeURIComponent(rawVal.replace(/\+/g, " "));
      } catch (e) {
        return rawVal;
      }
    }
  }
  return "";
}

function extractDetailPath(url) {
  const m = String(url || "").match(/\/detail\/([^\/?#]+)/i);
  return m ? m[1] : "";
}

async function fetchHttp(url, referer, extraHeaders) {
  const headers = {
    "User-Agent": DEFAULT_UA,
    Accept: "application/json, text/plain, */*",
    "Accept-Language": "en-US,en;q=0.9"
  };
  if (referer) headers["Referer"] = referer;
  if (extraHeaders) {
    for (const k in extraHeaders) {
      if (Object.prototype.hasOwnProperty.call(extraHeaders, k)) {
        headers[k] = extraHeaders[k];
      }
    }
  }
  const raw = await host.httpGet(url, JSON.stringify(headers));
  try {
    return JSON.parse(raw);
  } catch (e) {
    return { status: 0, ok: false, url: url, body: "" };
  }
}

async function fetchJson(url, referer, extraHeaders) {
  const res = await fetchHttp(url, referer, extraHeaders);
  if (!res || !res.ok || !res.body) return null;
  try {
    return JSON.parse(res.body);
  } catch (e) {
    return null;
  }
}

let cachedGuestToken = "";
let cachedGuestHost = "";

function extractTokenFromResponse(res) {
  if (!res || !res.headers || typeof res.headers !== "object") return "";
  const hdrs = res.headers;
  const xUserRaw = hdrs["x-user"] || hdrs["X-User"] || "";
  if (xUserRaw) {
    try {
      const parsed = JSON.parse(xUserRaw);
      if (parsed && parsed.token) return String(parsed.token);
    } catch (e) {}
  }
  const setCookie = hdrs["set-cookie"] || hdrs["Set-Cookie"] || "";
  if (setCookie) {
    const m = String(setCookie).match(/(?:^|[;\s])token=([^;\s]+)/);
    if (m && m[1]) return m[1];
  }
  return "";
}

async function ensureGuestToken(baseUrl, forceRefresh) {
  const hostKey = getHostName(baseUrl);
  if (!forceRefresh && cachedGuestToken && cachedGuestHost === hostKey) {
    return cachedGuestToken;
  }
  const res = await fetchHttp(baseUrl + "/wefeed-h5api-bff/country-code", baseUrl + "/");
  const token = extractTokenFromResponse(res);
  if (token) {
    cachedGuestToken = token;
    cachedGuestHost = hostKey;
  }
  return token;
}

async function postJsonIfSupported(url, payload, referer, extraHeaders) {
  if (typeof host.httpPost !== "function") return null;
  const headers = {
    "User-Agent": DEFAULT_UA,
    Accept: "application/json, text/plain, */*",
    "Content-Type": "application/json"
  };
  if (referer) headers["Referer"] = referer;
  if (extraHeaders) {
    for (const k in extraHeaders) {
      if (Object.prototype.hasOwnProperty.call(extraHeaders, k)) {
        headers[k] = extraHeaders[k];
      }
    }
  }
  try {
    const raw = await host.httpPost(url, JSON.stringify(payload), JSON.stringify(headers));
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.body) return null;
    const json = JSON.parse(parsed.body);
    return { ok: !!parsed.ok, status: parsed.status || 0, json: json };
  } catch (e) {
    return null;
  }
}

function cleanSectionTitle(raw) {
  return String(raw || "")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseGenres(rawGenre) {
  if (Array.isArray(rawGenre)) {
    return rawGenre.map(function (g) { return String(g || "").trim(); }).filter(Boolean).slice(0, 5);
  }
  return String(rawGenre || "")
    .split(/[,/|]/)
    .map(function (g) { return g.trim(); })
    .filter(Boolean)
    .slice(0, 5);
}

function parseLanguages(subj) {
  const langs = [];
  const title = String((subj && subj.title) || "");
  const bracket = title.match(/\[([^\]]+)\]/);
  if (bracket && bracket[1]) {
    langs.push(bracket[1].trim());
  }
  if (subj && Array.isArray(subj.dubs)) {
    for (let i = 0; i < subj.dubs.length; i++) {
      const d = subj.dubs[i];
      const name = typeof d === "string" ? d : (d && (d.lanName || d.name || d.lan)) || "";
      if (name && langs.indexOf(name) === -1) langs.push(name);
    }
  }
  if (!langs.length && subj && subj.countryName) {
    langs.push(String(subj.countryName).trim());
  }
  return langs.slice(0, 6);
}

function mapSubjectItem(subj, baseUrl) {
  if (!subj) return null;
  const detailPath = String(subj.detailPath || "").trim();
  const title = String(subj.title || "").trim();
  if (!detailPath || !title) return null;

  const subjectId = String(subj.subjectId || detailPath);
  const subjectType = parseInt(subj.subjectType, 10) || 1;
  const isSeries = subjectType === 2 || subjectType === 7;
  const coverUrl = (subj.cover && subj.cover.url) ? String(subj.cover.url).trim() : "";
  const stillsUrl = (subj.stills && subj.stills.url) ? String(subj.stills.url).trim() : "";
  const backdropUrl = stillsUrl || coverUrl;
  const releaseDate = String(subj.releaseDate || "");
  const year = releaseDate.length >= 4 ? releaseDate.slice(0, 4) : "";
  const ratingRaw = String(subj.imdbRatingValue || "").trim();
  const rating = (ratingRaw && ratingRaw !== "0" && ratingRaw !== "0.0") ? ratingRaw : "";

  return {
    id: subjectId,
    title: title,
    url: baseUrl + "/detail/" + detailPath,
    posterUrl: coverUrl,
    backdropUrl: backdropUrl,
    type: isSeries ? "SERIES" : "MOVIE",
    year: year,
    quality: "HD",
    languages: parseLanguages(subj),
    genres: parseGenres(subj.genre),
    rating: rating,
    synopsis: String(subj.description || "").trim()
  };
}

function categoryIdForTitle(title) {
  const t = String(title || "").toLowerCase();
  if (t.indexOf("trending") !== -1) return "trending";
  if (t.indexOf("anime") !== -1) return "anime";
  if (t.indexOf("drama") !== -1 || t.indexOf("tv") !== -1 || t.indexOf("series") !== -1) return "series";
  return "movies";
}

function parseEpisodeNumbers(seasonObj) {
  const nums = [];
  const allEp = String((seasonObj && seasonObj.allEp) || "").trim();
  if (allEp) {
    const parts = allEp.split(",");
    for (let i = 0; i < parts.length; i++) {
      const n = parseInt(parts[i].trim(), 10);
      if (n > 0 && nums.indexOf(n) === -1) nums.push(n);
    }
  }
  if (!nums.length) {
    const maxEp = parseInt(seasonObj && seasonObj.maxEp, 10) || 0;
    const cap = Math.min(maxEp, 200);
    for (let e = 1; e <= cap; e++) {
      nums.push(e);
    }
  }
  nums.sort(function (a, b) { return a - b; });
  return nums;
}

function parseCaptions(rawCaptions) {
  const list = [];
  if (!Array.isArray(rawCaptions)) return list;
  const seen = {};
  for (let i = 0; i < rawCaptions.length; i++) {
    const c = rawCaptions[i];
    if (!c || !c.url) continue;
    const url = String(c.url).trim();
    if (!url || seen[url]) continue;
    seen[url] = true;
    const lang = String(c.lan || c.language || "").trim();
    const label = String(c.lanName || c.label || lang || ("Subtitle " + (i + 1))).trim();
    const mimeType = /\.vtt(\?|$)/i.test(url) ? "text/vtt" : "application/x-subrip";
    list.push({
      url: url,
      label: label,
      language: lang,
      mimeType: mimeType
    });
  }
  return list;
}

function formatSizeMb(bytesVal) {
  const n = Number(bytesVal || 0);
  if (!n || n <= 0) return "";
  const mb = n / (1024 * 1024);
  if (mb >= 1024) return (mb / 1024).toFixed(2) + " GB";
  return Math.round(mb) + " MB";
}

const CHANNEL_MAP = {
  movies: 1,
  movie: 1,
  bollywood: 1,
  hollywood: 1,
  south: 1,
  cinema: 1,
  latest: 1,
  series: 2,
  tv: 2,
  "tv series": 2,
  "web series": 2,
  drama: 2,
  anime: 1006,
  animation: 1006
};

const provider = {
  meta: {
    id: "movieboxwatch",
    name: "MovieBox",
    version: "1.0.3",
    baseUrl: DEFAULT_BASE_URL
  },

  async getHome(page) {
    const baseUrl = getBaseUrl();
    const p = Math.max(1, Number(page) || 1);

    if (p > 1) {
      const data = await fetchJson(
        baseUrl + "/wefeed-h5api-bff/subject/trending?" + buildQuery({ page: p - 1, perPage: 24 }),
        baseUrl + "/"
      );
      const rawList = (data && data.data && Array.isArray(data.data.subjectList)) ? data.data.subjectList : [];
      const items = [];
      for (let i = 0; i < rawList.length; i++) {
        const mapped = mapSubjectItem(rawList[i], baseUrl);
        if (mapped) items.push(mapped);
      }
      return {
        sections: items.length
          ? [{ title: "Trending — Page " + p, categoryId: "trending", items: items }]
          : []
      };
    }

    const hostName = getHostName(baseUrl);
    const data = await fetchJson(
      baseUrl + "/wefeed-h5api-bff/home?" + buildQuery({ host: hostName }),
      baseUrl + "/"
    );

    const ops = (data && data.data && Array.isArray(data.data.operatingList)) ? data.data.operatingList : [];
    const prioritized = [];
    const deferred = [];

    for (let i = 0; i < ops.length; i++) {
      const op = ops[i];
      if (!op || op.type === "APPOINTMENT_LIST") continue;
      const subjs = Array.isArray(op.subjects) ? op.subjects : (Array.isArray(op.subjectList) ? op.subjectList : []);
      if (!subjs.length) continue;

      const items = [];
      const seen = {};
      for (let j = 0; j < subjs.length; j++) {
        const mapped = mapSubjectItem(subjs[j], baseUrl);
        if (mapped && !seen[mapped.url]) {
          seen[mapped.url] = true;
          items.push(mapped);
        }
      }
      if (!items.length) continue;

      const title = cleanSectionTitle(op.title) || "Featured";
      const section = {
        title: title,
        categoryId: categoryIdForTitle(title),
        items: items.slice(0, 20)
      };

      if (title.toLowerCase().indexOf("short tv") !== -1) {
        deferred.push(section);
      } else {
        prioritized.push(section);
      }
    }

    const sections = prioritized.concat(deferred);
    if (!sections.length) {
      throw new Error("Failed to load MovieBox home sections");
    }

    return { sections: sections };
  },

  async getCategory(categoryId, page) {
    const baseUrl = getBaseUrl();
    const key = String(categoryId || "").trim().toLowerCase();
    const p = Math.max(1, Number(page) || 1);

    if (key === "trending") {
      const data = await fetchJson(
        baseUrl + "/wefeed-h5api-bff/subject/trending?" + buildQuery({ page: p - 1, perPage: 36 }),
        baseUrl + "/"
      );
      const rawList = (data && data.data && Array.isArray(data.data.subjectList)) ? data.data.subjectList : [];
      const items = [];
      for (let i = 0; i < rawList.length; i++) {
        const mapped = mapSubjectItem(rawList[i], baseUrl);
        if (mapped) items.push(mapped);
      }
      return { items: items };
    }

    if (Object.prototype.hasOwnProperty.call(CHANNEL_MAP, key)) {
      const channelId = CHANNEL_MAP[key];
      const data = await fetchJson(
        baseUrl + "/wefeed-h5api-bff/filter?" + buildQuery({ channelId: channelId, page: p, perPage: 36 }),
        baseUrl + "/"
      );
      const rawList = (data && data.data && data.data.subjectList && Array.isArray(data.data.subjectList.items))
        ? data.data.subjectList.items
        : [];
      const items = [];
      for (let i = 0; i < rawList.length; i++) {
        const mapped = mapSubjectItem(rawList[i], baseUrl);
        if (mapped) items.push(mapped);
      }
      return { items: items };
    }

    return await provider.search(categoryId, p);
  },

  async search(query, page) {
    const baseUrl = getBaseUrl();
    const q = String(query || "")
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/\s+/g, " ")
      .trim();
    if (!q) return { items: [] };
    const p = Math.max(1, Number(page) || 1);

    // 1. Native full search with guest JWT token (GalxPlay v2.1.0+ host.httpPost + response headers)
    if (typeof host.httpPost === "function") {
      for (let attempt = 0; attempt < 2; attempt++) {
        const token = await ensureGuestToken(baseUrl, attempt === 1);
        if (!token) break;
        const postWrap = await postJsonIfSupported(
          baseUrl + "/wefeed-h5api-bff/subject/search",
          { keyword: q, page: p, perPage: 24, subjectType: 0 },
          baseUrl + "/",
          {
            Origin: baseUrl,
            "X-Client-Info": JSON.stringify({ timezone: "Asia/Kolkata" }),
            "X-Request-Lang": "en",
            Authorization: "Bearer " + token,
            Cookie: "token=" + token
          }
        );
        const postRes = postWrap && postWrap.json ? postWrap.json : null;
        if (postWrap && postWrap.ok && postRes && postRes.code === 0 && postRes.data) {
          const rawList = Array.isArray(postRes.data.items)
            ? postRes.data.items
            : (Array.isArray(postRes.data.subjectList) ? postRes.data.subjectList : []);
          const items = [];
          for (let i = 0; i < rawList.length; i++) {
            const mapped = mapSubjectItem(rawList[i], baseUrl);
            if (mapped) items.push(mapped);
          }
          return { items: items };
        }
        // Retry once with a fresh guest token if server rejected token
        cachedGuestToken = "";
      }
    }

    // 2. GET-only fallback for GalxPlay v2.0.0 (scans home, trending & channel catalogs)
    if (p > 1) return { items: [] };
    const hostName = getHostName(baseUrl);
    const [homeData, trendData, movData, tvData] = await Promise.all([
      fetchJson(baseUrl + "/wefeed-h5api-bff/home?" + buildQuery({ host: hostName }), baseUrl + "/"),
      fetchJson(baseUrl + "/wefeed-h5api-bff/subject/trending?page=0&perPage=36", baseUrl + "/"),
      fetchJson(baseUrl + "/wefeed-h5api-bff/filter?channelId=1&page=1&perPage=36", baseUrl + "/"),
      fetchJson(baseUrl + "/wefeed-h5api-bff/filter?channelId=2&page=1&perPage=36", baseUrl + "/")
    ]);

    const pool = [];
    if (homeData && homeData.data && Array.isArray(homeData.data.operatingList)) {
      const ops = homeData.data.operatingList;
      for (let i = 0; i < ops.length; i++) {
        const subjs = Array.isArray(ops[i].subjects) ? ops[i].subjects : (Array.isArray(ops[i].subjectList) ? ops[i].subjectList : []);
        for (let j = 0; j < subjs.length; j++) pool.push(subjs[j]);
      }
    }
    if (trendData && trendData.data && Array.isArray(trendData.data.subjectList)) {
      for (let i = 0; i < trendData.data.subjectList.length; i++) pool.push(trendData.data.subjectList[i]);
    }
    if (movData && movData.data && movData.data.subjectList && Array.isArray(movData.data.subjectList.items)) {
      for (let i = 0; i < movData.data.subjectList.items.length; i++) pool.push(movData.data.subjectList.items[i]);
    }
    if (tvData && tvData.data && tvData.data.subjectList && Array.isArray(tvData.data.subjectList.items)) {
      for (let i = 0; i < tvData.data.subjectList.items.length; i++) pool.push(tvData.data.subjectList.items[i]);
    }

    const tokens = q.toLowerCase().split(/\s+/).filter(Boolean);
    const seen = {};
    const matched = [];
    for (let i = 0; i < pool.length; i++) {
      const subj = pool[i];
      if (!subj || !subj.title) continue;
      const hay = (String(subj.title) + " " + String(subj.genre || "") + " " + String(subj.detailPath || "")).toLowerCase();
      let ok = true;
      for (let t = 0; t < tokens.length; t++) {
        if (hay.indexOf(tokens[t]) === -1) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      const mapped = mapSubjectItem(subj, baseUrl);
    if (!mapped) {
      throw new Error("Could not parse MovieBox details for " + detailPath);
    }
      if (mapped && !seen[mapped.url]) {
        seen[mapped.url] = true;
        matched.push(mapped);
      }
    }

    return { items: matched.slice(0, 30) };
  },

  async getDetails(url) {
    const baseUrl = getBaseUrl();
    const targetUrl = host.resolveUrl(baseUrl + "/", url);
    const detailPath = extractDetailPath(targetUrl);
    if (!detailPath) {
      throw new Error("Invalid MovieBox detail URL: " + targetUrl);
    }

    const detailReferer = baseUrl + "/detail/" + detailPath;
    const json = await fetchJson(
      baseUrl + "/wefeed-h5api-bff/detail?" + buildQuery({ detailPath: detailPath }),
      detailReferer
    );
    const data = json && json.data ? json.data : null;
    const subj = data && data.subject ? data.subject : null;
    if (!subj || !subj.subjectId) {
      throw new Error("Failed to load MovieBox details for " + detailPath);
    }

    const subjectId = String(subj.subjectId);
    const mapped = mapSubjectItem(subj, baseUrl);
    const resource = data.resource || {};
    const rawSeasons = Array.isArray(resource.seasons) ? resource.seasons.slice() : [];

    rawSeasons.sort(function (a, b) {
      return (parseInt(a && a.se, 10) || 0) - (parseInt(b && b.se, 10) || 0);
    });

    const episodes = [];
    for (let i = 0; i < rawSeasons.length; i++) {
      const sObj = rawSeasons[i];
      const seNum = parseInt(sObj && sObj.se, 10) || 0;
      const epNums = parseEpisodeNumbers(sObj);
      if (seNum <= 0 || !epNums.length) continue;

      for (let j = 0; j < epNums.length; j++) {
        const epNum = epNums[j];
        episodes.push({
          id: subjectId + "_s" + seNum + "e" + epNum,
          season: seNum,
          number: epNum,
          title: "Episode " + epNum,
          url: detailReferer + "?" + buildQuery({ sid: subjectId, se: seNum, ep: epNum }),
          thumbnailUrl: mapped.backdropUrl || mapped.posterUrl
        });
      }
    }

    const isSeries = episodes.length > 0 || mapped.type === "SERIES";
    mapped.type = isSeries ? "SERIES" : "MOVIE";
    mapped.quality = "1080p";
    if (!isSeries) {
      mapped.url = detailReferer + "?" + buildQuery({ sid: subjectId, se: 0, ep: 0 });
    }

    return {
      item: mapped,
      episodes: episodes
    };
  },

  async getStreams(url) {
    const baseUrl = getBaseUrl();
    const targetUrl = host.resolveUrl(baseUrl + "/", url);
    const detailPath = extractDetailPath(targetUrl);
    if (!detailPath) {
      throw new Error("Invalid MovieBox stream URL: " + targetUrl);
    }

    const detailReferer = baseUrl + "/detail/" + detailPath;
    let subjectId = getQueryParam(targetUrl, "sid");
    let se = getQueryParam(targetUrl, "se");
    let ep = getQueryParam(targetUrl, "ep");

    if (!subjectId) {
      const detailJson = await fetchJson(
        baseUrl + "/wefeed-h5api-bff/detail?" + buildQuery({ detailPath: detailPath }),
        detailReferer
      );
      const subj = detailJson && detailJson.data && detailJson.data.subject;
      if (!subj || !subj.subjectId) {
        throw new Error("Could not resolve MovieBox subjectId for " + detailPath);
      }
      subjectId = String(subj.subjectId);
      const isSeries = parseInt(subj.subjectType, 10) === 2 || parseInt(subj.subjectType, 10) === 7;
      if (se === "") se = isSeries ? "1" : "0";
      if (ep === "") ep = isSeries ? "1" : "0";
    } else {
      if (se === "") se = "0";
      if (ep === "") ep = "0";
    }

    const [dlJson, playJson] = await Promise.all([
      fetchJson(
        baseUrl + "/wefeed-h5api-bff/subject/download?" + buildQuery({ subjectId: subjectId, se: se, ep: ep }),
        detailReferer
      ),
      fetchJson(
        baseUrl + "/wefeed-h5api-bff/subject/play?" + buildQuery({ subjectId: subjectId, se: se, ep: ep, detailPath: detailPath }),
        detailReferer
      )
    ]);

    const dlData = (dlJson && dlJson.data) ? dlJson.data : {};
    const playData = (playJson && playJson.data) ? playJson.data : {};
    const captions = parseCaptions(dlData.captions || playData.captions);

    const streamHeaders = {
      "User-Agent": DEFAULT_UA,
      Referer: detailReferer,
      Origin: baseUrl
    };

    const collected = [];
    const seen = {};

    function addCandidate(raw, serverTag, forceHls) {
      if (!raw || !raw.url || raw.vipLocked) return;
      const streamUrl = String(raw.url).trim();
      if (!streamUrl || streamUrl.indexOf("http") !== 0 || seen[streamUrl]) return;
      seen[streamUrl] = true;

      const resNum = parseInt(raw.resolutions || raw.resolution || "0", 10) || 0;
      const isHls = Boolean(forceHls) || /\.m3u8(\?|$)/i.test(streamUrl) || String(raw.format || "").toUpperCase() === "HLS";
      const sizeText = formatSizeMb(raw.size);
      const resText = resNum > 0 ? (resNum + "p") : (isHls ? "Auto" : "HD");
      const labelParts = [serverTag, resText];
      if (sizeText) labelParts.push(sizeText);
      const qualityLabel = labelParts.join(" · ") + (isHls ? " (HLS)" : " (MP4)");

      collected.push({
        _rank: (resNum * 10) + (serverTag === "Server 1" ? 5 : 2),
        url: streamUrl,
        quality: qualityLabel,
        isHls: isHls,
        headers: streamHeaders,
        audioLanguages: [],
        subtitles: captions
      });
    }

    const playStreams = Array.isArray(playData.streams) ? playData.streams : [];
    for (let i = 0; i < playStreams.length; i++) addCandidate(playStreams[i], "Server 1", false);

    const playHls = Array.isArray(playData.hls) ? playData.hls : [];
    for (let i = 0; i < playHls.length; i++) addCandidate(playHls[i], "Server 1", true);

    const dlStreams = Array.isArray(dlData.downloads) ? dlData.downloads : [];
    for (let i = 0; i < dlStreams.length; i++) addCandidate(dlStreams[i], "Server 2", false);

    collected.sort(function (a, b) {
      return b._rank - a._rank;
    });

    const streams = [];
    for (let i = 0; i < collected.length; i++) {
      const c = collected[i];
      streams.push({
        url: c.url,
        quality: c.quality,
        isHls: c.isHls,
        headers: c.headers,
        audioLanguages: c.audioLanguages,
        subtitles: c.subtitles
      });
    }

    return { streams: streams };
  }
};
