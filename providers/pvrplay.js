const DEFAULT_BASE_URL = "https://ghar-baithe-free-movies-dekho-bina-rukawat-pvrplay-hd.pvrplay.fun";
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

function getOrigin(url) {
  const m = String(url || "").match(/^(https?:\/\/[^\/?#]+)/i);
  return m ? m[1] : "";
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

function decodeHtml(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");
}

function stripTags(html) {
  return decodeHtml(String(html || "").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function tmdbImg(path, size) {
  const s = String(path || "").trim();
  if (!s) return "";
  if (s.indexOf("http://") === 0 || s.indexOf("https://") === 0) return s;
  if (s.indexOf("/") === 0) return "https://image.tmdb.org/t/p/" + (size || "w500") + s;
  return "";
}

async function fetchHttp(url, referer, extraHeaders) {
  const headers = {
    "User-Agent": DEFAULT_UA,
    Accept: "text/html,application/json,*/*"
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

function parseTargetFromUrl(rawUrl) {
  const clean = String(rawUrl || "").split("#")[0].split("?")[0];

  // /watch/tv/<tmdbId>/<season>/<episode>
  const watchTv = clean.match(/\/watch\/tv\/(\d+)(?:\/(\d+))?(?:\/(\d+))?/i);
  if (watchTv) {
    return {
      type: "tv",
      tmdbId: watchTv[1],
      season: parseInt(watchTv[2] || "1", 10) || 1,
      episode: parseInt(watchTv[3] || "1", 10) || 1
    };
  }

  // /watch/movie/<tmdbId>
  const watchMovie = clean.match(/\/watch\/movie\/(\d+)/i);
  if (watchMovie) {
    return { type: "movie", tmdbId: watchMovie[1], season: 0, episode: 0 };
  }

  // /tv/<slug>-<tmdbId> or /tv/<tmdbId>
  const tvSlug = clean.match(/\/(?:tv|series)\/(?:[^\/]*?-)?(\d+)$/i);
  if (tvSlug) {
    return { type: "tv", tmdbId: tvSlug[1], season: 1, episode: 1 };
  }

  // /movie/<slug>-<tmdbId> or /movie/<tmdbId>
  const movieSlug = clean.match(/\/movie\/(?:[^\/]*?-)?(\d+)$/i);
  if (movieSlug) {
    return { type: "movie", tmdbId: movieSlug[1], season: 0, episode: 0 };
  }

  return null;
}

function extractPosterFromCard(cardHtml) {
  const nextImg = cardHtml.match(/\/_next\/image\?url=([^&"'\s]+)/i);
  if (nextImg) {
    try {
      return decodeURIComponent(decodeHtml(nextImg[1]));
    } catch (e) {}
  }
  const directTmdb = cardHtml.match(/https:\/\/image\.tmdb\.org\/t\/p\/[^"'\s&]+/i);
  if (directTmdb) return decodeHtml(directTmdb[0]);

  const imgSrc = cardHtml.match(/<img[^>]+src=["']([^"']+)["']/i);
  if (imgSrc && imgSrc[1].indexOf("http") === 0) return decodeHtml(imgSrc[1]);

  return "";
}

function titleFromSlug(href) {
  const m = String(href || "").match(/\/(?:movie|tv)\/([^\/?#]+)/i);
  if (!m) return "Untitled";
  const cleaned = m[1]
    .replace(/-\d+$/, "")
    .replace(/-(?:19|20)\d{2}$/, "")
    .replace(/-/g, " ")
    .trim();
  if (!cleaned) return "Untitled";
  return cleaned.replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); });
}

function parseCardsFromHtml(html, baseUrl) {
  const items = [];
  const seen = {};
  const cardRe = /<a\b[^>]*class=["'][^"']*pv-card[^"']*["'][^>]*>[\s\S]*?<\/a>/gi;
  let m;

  while ((m = cardRe.exec(html)) !== null) {
    const block = m[0];
    const hrefMatch = block.match(/href=["']([^"']+)["']/i);
    if (!hrefMatch) continue;
    const href = decodeHtml(hrefMatch[1]).trim();
    if (href.indexOf("/movie/") !== 0 && href.indexOf("/tv/") !== 0) continue;

    const fullUrl = host.resolveUrl(baseUrl + "/", href);
    if (!fullUrl || seen[fullUrl]) continue;
    seen[fullUrl] = true;

    const parsed = parseTargetFromUrl(href);
    const isSeries = href.indexOf("/tv/") === 0;

    const ariaMatch = block.match(/aria-label=["']([^"']+)["']/i);
    const altMatch = block.match(/<img[^>]+alt=["']([^"']+)["']/i);
    const title = decodeHtml((ariaMatch && ariaMatch[1]) || (altMatch && altMatch[1]) || "").trim() || titleFromSlug(href);

    const poster = extractPosterFromCard(block);
    const yearMatch = href.match(/-((?:19|20)\d{2})-\d+$/) || block.match(/\b((?:19|20)\d{2})\b/);
    const year = yearMatch ? yearMatch[1] : "";

    items.push({
      id: parsed ? (parsed.type + "_" + parsed.tmdbId) : fullUrl,
      title: title,
      url: fullUrl,
      posterUrl: poster,
      backdropUrl: poster,
      type: isSeries ? "SERIES" : "MOVIE",
      year: year,
      quality: "HD",
      languages: [],
      genres: [],
      rating: "",
      synopsis: ""
    });
  }

  return items;
}

function mapSearchItem(it, baseUrl) {
  if (!it || !it.id) return null;
  const mediaType = String(it.media_type || "").toLowerCase();
  if (mediaType === "person") return null;

  const isSeries = mediaType === "tv" || (!it.title && Boolean(it.name || it.first_air_date));
  const title = String(it.title || it.name || it.original_title || it.original_name || "").trim();
  if (!title) return null;

  const idStr = String(it.id);
  const path = (isSeries ? "/tv/" : "/movie/") + idStr;
  const fullUrl = host.resolveUrl(baseUrl + "/", path);
  const poster = tmdbImg(it.poster_path, "w342") || tmdbImg(it.backdrop_path, "w780");
  const backdrop = tmdbImg(it.backdrop_path, "w780") || poster;
  const dateStr = String(it.release_date || it.first_air_date || "");
  const year = dateStr.length >= 4 ? dateStr.slice(0, 4) : "";
  const ratingNum = Number(it.vote_average || 0);
  const rating = ratingNum > 0 ? ratingNum.toFixed(1) : "";

  return {
    id: (isSeries ? "tv_" : "movie_") + idStr,
    title: title,
    url: fullUrl,
    posterUrl: poster,
    backdropUrl: backdrop,
    type: isSeries ? "SERIES" : "MOVIE",
    year: year,
    quality: "HD",
    languages: it.original_language ? [String(it.original_language).toUpperCase()] : [],
    genres: [],
    rating: rating,
    synopsis: String(it.overview || "").trim()
  };
}

const CATEGORY_PATHS = {
  trending: "/trending",
  movies: "/movies",
  latest: "/movies",
  "new releases": "/movies",
  "in theatres": "/movies",
  series: "/tv-shows",
  tv: "/tv-shows",
  "tv series": "/tv-shows",
  "web series": "/tv-shows",
  netflix: "/platform/8",
  prime: "/platform/9",
  "prime video": "/platform/9",
  hotstar: "/platform/337",
  disney: "/platform/337",
  apple: "/platform/350",
  hulu: "/platform/15",
  max: "/platform/1899",
  paramount: "/platform/531",
  tamil: "/tamil-blasters",
  south: "/tamil-blasters"
};

function categoryIdForHeading(heading) {
  const h = String(heading || "").toLowerCase();
  if (h.indexOf("netflix") !== -1) return "netflix";
  if (h.indexOf("prime") !== -1) return "prime";
  if (h.indexOf("hotstar") !== -1 || h.indexOf("disney") !== -1) return "hotstar";
  if (h.indexOf("trending") !== -1) return "trending";
  if (h.indexOf("series") !== -1 || h.indexOf("tv") !== -1) return "series";
  if (h.indexOf("new") !== -1 || h.indexOf("theatre") !== -1 || h.indexOf("movie") !== -1) return "movies";
  return "movies";
}

function parseHomeSections(html, baseUrl) {
  const headingRe = /<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi;
  const headings = [];
  let m;

  while ((m = headingRe.exec(html)) !== null) {
    const title = stripTags(m[1]);
    if (!title) continue;
    headings.push({ title: title, start: m.index, end: headingRe.lastIndex });
  }

  const prioritized = [];
  const deferred = [];

  for (let i = 0; i < headings.length; i++) {
    const cur = headings[i];
    const nextStart = i + 1 < headings.length ? headings[i + 1].start : html.length;
    const slice = html.slice(cur.end, nextStart);
    const items = parseCardsFromHtml(slice, baseUrl);
    if (!items.length) continue;

    const section = {
      title: cur.title,
      categoryId: categoryIdForHeading(cur.title),
      items: items.slice(0, 20)
    };

    if (cur.title.toLowerCase().indexOf("coming soon") !== -1) {
      deferred.push(section);
    } else {
      prioritized.push(section);
    }
  }

  // Put "Trending Now" and "New Releases" near the top for better immediate playback
  prioritized.sort(function (a, b) {
    function rank(t) {
      const s = t.toLowerCase();
      if (s === "trending now") return 0;
      if (s === "new releases") return 1;
      if (s === "in theatres") return 2;
      if (s.indexOf("netflix") !== -1) return 3;
      if (s.indexOf("prime") !== -1) return 4;
      if (s.indexOf("hotstar") !== -1) return 5;
      return 10;
    }
    return rank(a.title) - rank(b.title);
  });

  return prioritized.concat(deferred);
}

function parseSourcesPayload(rawBody) {
  const sources = [];
  const text = String(rawBody || "").trim();
  if (!text) return sources;

  function collect(obj) {
    if (!obj || typeof obj !== "object") return;
    if (Array.isArray(obj.sources)) {
      for (let i = 0; i < obj.sources.length; i++) {
        if (obj.sources[i] && typeof obj.sources[i] === "object") {
          sources.push(obj.sources[i]);
        }
      }
    }
    if (obj.source && typeof obj.source === "object") {
      sources.push(obj.source);
    }
  }

  try {
    collect(JSON.parse(text));
    if (sources.length) return sources;
  } catch (e) {}

  // NDJSON / SSE line-by-line parsing (used by /api/cinemaos-extract & /api/moviebox)
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i].trim();
    if (!line) continue;
    if (line.indexOf("data:") === 0) line = line.slice(5).trim();
    if (!line || line === "[DONE]") continue;
    try {
      collect(JSON.parse(line));
    } catch (e) {}
  }

  return sources;
}

function inferAudioLanguages(src) {
  const langs = [];
  const hint = [
    src.label || "",
    src.language || "",
    src.lang || "",
    src.name || ""
  ].join(" ");

  const known = [
    ["Hindi", /\b(hindi|hin)\b/i],
    ["English", /\b(english|eng)\b/i],
    ["Tamil", /\b(tamil|tam)\b/i],
    ["Telugu", /\b(telugu|tel)\b/i],
    ["Bengali", /\b(bengali|bangla|ben)\b/i],
    ["Malayalam", /\b(malayalam|mal)\b/i],
    ["Kannada", /\b(kannada|kan)\b/i],
    ["Multi Audio", /\b(multi|dual)\b/i]
  ];

  for (let i = 0; i < known.length; i++) {
    if (known[i][1].test(hint) && langs.indexOf(known[i][0]) === -1) {
      langs.push(known[i][0]);
    }
  }
  return langs;
}

function parseSubtitlesFromSource(src, baseUrl) {
  const subs = [];
  const rawList = Array.isArray(src.subtitles)
    ? src.subtitles
    : (Array.isArray(src.tracks) ? src.tracks : []);

  for (let i = 0; i < rawList.length; i++) {
    const t = rawList[i];
    if (!t || typeof t !== "object") continue;
    const rawUrl = String(t.url || t.file || t.src || "").trim();
    if (!rawUrl) continue;
    const resolved = host.resolveUrl(baseUrl + "/", rawUrl);
    if (!resolved) continue;
    const lang = String(t.language || t.lang || t.srclang || "").trim();
    const label = String(t.label || t.name || lang || ("Subtitle " + (i + 1))).trim();
    const mimeType = /\.srt(\?|$)/i.test(resolved) ? "application/x-subrip" : "text/vtt";
    subs.push({ url: resolved, label: label, language: lang, mimeType: mimeType });
  }
  return subs;
}

function qualityScore(label) {
  const s = String(label || "").toLowerCase();
  if (s.indexOf("2160") !== -1 || s.indexOf("4k") !== -1) return 400;
  if (s.indexOf("1440") !== -1) return 350;
  if (s.indexOf("1080") !== -1) return 300;
  if (s.indexOf("720") !== -1) return 200;
  if (s.indexOf("480") !== -1) return 100;
  if (s.indexOf("360") !== -1) return 50;
  return 150;
}

const provider = {
  meta: {
    id: "pvrplay",
    name: "PvrPlay",
    version: "1.0.0",
    baseUrl: DEFAULT_BASE_URL
  },

  async getHome(page) {
    const baseUrl = getBaseUrl();
    const p = Math.max(1, Number(page) || 1);

    if (p > 1) {
      const res = await fetchHttp(baseUrl + "/movies?page=" + p, baseUrl + "/");
      const items = res && res.ok ? parseCardsFromHtml(res.body, baseUrl) : [];
      return {
        sections: items.length
          ? [{ title: "Movies — Page " + p, categoryId: "movies", items: items }]
          : []
      };
    }

    const [homeRes, tvRes] = await Promise.all([
      fetchHttp(baseUrl + "/", baseUrl + "/"),
      fetchHttp(baseUrl + "/tv-shows", baseUrl + "/")
    ]);

    if (!homeRes || !homeRes.ok || !homeRes.body) {
      throw new Error("Failed to load PvrPlay home (HTTP " + (homeRes ? homeRes.status : 0) + ")");
    }

    const sections = parseHomeSections(homeRes.body, baseUrl);
    if (tvRes && tvRes.ok && tvRes.body) {
      const tvItems = parseCardsFromHtml(tvRes.body, baseUrl).slice(0, 20);
      if (tvItems.length) {
        sections.splice(Math.min(2, sections.length), 0, {
          title: "Popular TV Series",
          categoryId: "series",
          items: tvItems
        });
      }
    }

    if (!sections.length) {
      const fallback = parseCardsFromHtml(homeRes.body, baseUrl);
      if (!fallback.length) throw new Error("No titles found on PvrPlay home page");
      sections.push({ title: "Featured", categoryId: "movies", items: fallback.slice(0, 24) });
    }

    return { sections: sections };
  },

  async getCategory(categoryId, page) {
    const baseUrl = getBaseUrl();
    const key = String(categoryId || "").trim().toLowerCase();
    const p = Math.max(1, Number(page) || 1);

    if (Object.prototype.hasOwnProperty.call(CATEGORY_PATHS, key)) {
      const path = CATEGORY_PATHS[key];
      const url = baseUrl + path + (p > 1 ? "?page=" + p : "");
      const res = await fetchHttp(url, baseUrl + "/");
      const items = res && res.ok ? parseCardsFromHtml(res.body, baseUrl) : [];
      return { items: items };
    }

    return await provider.search(categoryId, p);
  },

  async search(query, page) {
    const baseUrl = getBaseUrl();
    const q = String(query || "").trim();
    if (!q) return { items: [] };
    const p = Math.max(1, Number(page) || 1);

    const apiUrl = baseUrl + "/api/search?" + buildQuery({ q: q, page: p });
    const data = await fetchJson(apiUrl, baseUrl + "/");
    const rawList = data && Array.isArray(data.results) ? data.results : [];

    const items = [];
    const seen = {};
    for (let i = 0; i < rawList.length; i++) {
      const mapped = mapSearchItem(rawList[i], baseUrl);
      if (mapped && !seen[mapped.url]) {
        seen[mapped.url] = true;
        items.push(mapped);
      }
    }

    return { items: items };
  },

  async getDetails(url) {
    const baseUrl = getBaseUrl();
    const targetUrl = host.resolveUrl(baseUrl + "/", url);
    const parsed = parseTargetFromUrl(targetUrl);
    if (!parsed) {
      throw new Error("Unsupported PvrPlay URL: " + targetUrl);
    }

    const detailUrl = baseUrl + "/api/tmdb-detail?" + buildQuery({
      type: parsed.type,
      id: parsed.tmdbId
    });
    const d = await fetchJson(detailUrl, baseUrl + "/");
    if (!d || !d.id) {
      throw new Error("Failed to load PvrPlay metadata for ID " + parsed.tmdbId);
    }

    const isSeries = parsed.type === "tv";
    const title = String(d.title || d.name || "Untitled").trim();
    const posterUrl = tmdbImg(d.poster_path, "w500");
    const backdropUrl = tmdbImg(d.backdrop_path, "w780") || posterUrl;
    const dateStr = String(d.release_date || d.first_air_date || "");
    const year = dateStr.length >= 4 ? dateStr.slice(0, 4) : "";
    const ratingNum = Number(d.vote_average || 0);
    const rating = ratingNum > 0 ? ratingNum.toFixed(1) : "";
    const synopsis = String(d.overview || "").trim();

    const genres = [];
    if (Array.isArray(d.genres)) {
      for (let i = 0; i < d.genres.length; i++) {
        const g = d.genres[i];
        const name = typeof g === "string" ? g : (g && g.name) || "";
        if (name && genres.indexOf(name) === -1) genres.push(name);
      }
    }

    const languages = [];
    if (Array.isArray(d.spoken_languages)) {
      for (let i = 0; i < d.spoken_languages.length; i++) {
        const l = d.spoken_languages[i];
        const name = typeof l === "string" ? l : (l && (l.english_name || l.name)) || "";
        if (name && languages.indexOf(name) === -1) languages.push(name);
      }
    }
    if (!languages.length && d.original_language) {
      languages.push(String(d.original_language).toUpperCase());
    }

    const episodes = [];
    if (isSeries) {
      const totalSeasons = Math.min(Math.max(parseInt(d.number_of_seasons, 10) || 1, 1), 15);
      const batchSize = 5;
      for (let start = 1; start <= totalSeasons; start += batchSize) {
        const batch = [];
        for (let s = start; s < start + batchSize && s <= totalSeasons; s++) {
          batch.push(
            (async function (seasonNum) {
              const sUrl = baseUrl + "/api/tmdb-season?" + buildQuery({
                id: parsed.tmdbId,
                season: seasonNum
              });
              const sData = await fetchJson(sUrl, baseUrl + "/");
              return { seasonNum: seasonNum, data: sData };
            })(s)
          );
        }
        const results = await Promise.all(batch);
        for (let r = 0; r < results.length; r++) {
          const sNum = results[r].seasonNum;
          const sData = results[r].data;
          const epList = sData && Array.isArray(sData.episodes) ? sData.episodes : [];
          for (let j = 0; j < epList.length; j++) {
            const ep = epList[j];
            const epNum = parseInt(ep.episode_number, 10) || (j + 1);
            episodes.push({
              id: parsed.tmdbId + "_s" + sNum + "e" + epNum,
              season: sNum,
              number: epNum,
              title: String(ep.name || ("Episode " + epNum)).trim(),
              url: baseUrl + "/watch/tv/" + parsed.tmdbId + "/" + sNum + "/" + epNum,
              thumbnailUrl: tmdbImg(ep.still_path, "w342") || posterUrl
            });
          }
        }
      }
    }

    return {
      item: {
        id: parsed.type + "_" + parsed.tmdbId,
        title: title,
        url: isSeries ? targetUrl : (baseUrl + "/watch/movie/" + parsed.tmdbId),
        posterUrl: posterUrl,
        backdropUrl: backdropUrl,
        type: isSeries ? "SERIES" : "MOVIE",
        year: year,
        quality: "1080p",
        languages: languages.slice(0, 6),
        genres: genres.slice(0, 5),
        rating: rating,
        synopsis: synopsis
      },
      episodes: episodes
    };
  },

  async getStreams(url) {
    const baseUrl = getBaseUrl();
    const targetUrl = host.resolveUrl(baseUrl + "/", url);
    const parsed = parseTargetFromUrl(targetUrl);
    if (!parsed) {
      throw new Error("Invalid PvrPlay stream URL: " + targetUrl);
    }

    const watchUrl = parsed.type === "tv"
      ? (baseUrl + "/watch/tv/" + parsed.tmdbId + "/" + parsed.season + "/" + parsed.episode)
      : (baseUrl + "/watch/movie/" + parsed.tmdbId);

    const watchRes = await fetchHttp(watchUrl, baseUrl + "/");
    if (!watchRes || !watchRes.ok || !watchRes.body) {
      throw new Error("Failed to load PvrPlay watch page (HTTP " + (watchRes ? watchRes.status : 0) + ")");
    }

    const iframeMatch = watchRes.body.match(/<iframe[^>]+src=["']([^"']+)["']/i);
    if (!iframeMatch) {
      throw new Error("Embed player not found on PvrPlay watch page");
    }

    const embedUrl = decodeHtml(iframeMatch[1]).trim();
    const embedOrigin = getOrigin(embedUrl);
    if (!embedOrigin) {
      throw new Error("Invalid embed player URL");
    }

    const embedRes = await fetchHttp(embedUrl, baseUrl + "/");
    if (!embedRes || !embedRes.ok || !embedRes.body) {
      throw new Error("Failed to load PvrPlay embed player (HTTP " + (embedRes ? embedRes.status : 0) + ")");
    }

    const ehtml = embedRes.body;
    const ticketMatch = ehtml.match(/extractTicket\\?":\\?"([^"\\]+)/);
    const imdbMatch = ehtml.match(/imdbId\\?":\\?"(tt\d+)/);
    const titleMatch = ehtml.match(/movieTitle\\?":\\?"([^"\\]+)/);
    const yearMatch = ehtml.match(/movieYear\\?":\\?"(\d{4})/);

    const ticket = ticketMatch ? ticketMatch[1] : "";
    const imdbId = imdbMatch ? imdbMatch[1] : "";
    const mediaTitle = titleMatch ? titleMatch[1] : "";
    const mediaYear = yearMatch ? yearMatch[1] : "";

    const basicParams = {
      type: parsed.type,
      tmdb_id: parsed.tmdbId,
      t: ticket
    };
    const fullParams = {
      type: parsed.type,
      tmdb_id: parsed.tmdbId,
      imdb_id: imdbId,
      title: mediaTitle,
      year: mediaYear,
      t: ticket
    };

    if (parsed.type === "tv") {
      basicParams.season = parsed.season;
      basicParams.episode = parsed.episode;
      fullParams.season = parsed.season;
      fullParams.episode = parsed.episode;
    }

    const qBasic = buildQuery(basicParams);
    const qFull = buildQuery(fullParams);

    const apiUrls = [
      embedOrigin + "/api/cineverse-extract?" + qBasic,
      embedOrigin + "/api/stream?" + qBasic,
      embedOrigin + "/api/cinemaos-extract?" + qFull,
      embedOrigin + "/api/moviebox?" + qFull
    ];

    const responses = await Promise.all(
      apiUrls.map(function (u) {
        return fetchHttp(u, embedUrl);
      })
    );

    const rawSources = [];
    for (let i = 0; i < responses.length; i++) {
      const r = responses[i];
      if (!r || !r.ok || !r.body) continue;
      const list = parseSourcesPayload(r.body);
      for (let j = 0; j < list.length; j++) {
        rawSources.push(list[j]);
      }
    }

    const collected = [];
    const seenUrls = {};

    for (let i = 0; i < rawSources.length; i++) {
      const src = rawSources[i];
      const rawStreamUrl = String(src.url || src.hlsUrl || src.file || src.src || "").trim();
      if (!rawStreamUrl) continue;

      const resolvedUrl = host.resolveUrl(embedOrigin + "/", rawStreamUrl);
      if (!resolvedUrl || resolvedUrl.indexOf("http") !== 0 || seenUrls[resolvedUrl]) continue;
      seenUrls[resolvedUrl] = true;

      const rawType = String(src.type || "").toLowerCase();
      if (rawType === "dash" || /\.mpd(\?|$)/i.test(resolvedUrl)) continue;

      const isHls = rawType === "hls" || /\.m3u8(\?|$)/i.test(resolvedUrl) || /master\.txt/i.test(resolvedUrl);
      const serverName = String(src.scraperName || src.scraperId || "Server").trim();
      const subLabel = String(src.label || "").trim();
      const qLabel = String(src.quality || (isHls ? "Auto" : "HD")).trim();

      const parts = [serverName];
      if (subLabel && subLabel.toLowerCase() !== serverName.toLowerCase()) parts.push(subLabel);
      if (qLabel && parts.join(" ").toLowerCase().indexOf(qLabel.toLowerCase()) === -1) parts.push(qLabel);
      const displayQuality = parts.join(" · ") + (isHls ? " (HLS)" : " (MP4)");

      const headers = { "User-Agent": DEFAULT_UA };
      if (src.headers && typeof src.headers === "object") {
        for (const hk in src.headers) {
          if (Object.prototype.hasOwnProperty.call(src.headers, hk) && src.headers[hk]) {
            headers[hk] = String(src.headers[hk]);
          }
        }
      }
      if (!headers["Referer"] && !headers["referer"] && resolvedUrl.indexOf("workers.dev") !== -1) {
        headers["Referer"] = embedOrigin + "/";
      }

      collected.push({
        _rank: (src.verified ? 1000 : 0) + (isHls ? 500 : 0) + qualityScore(qLabel),
        url: resolvedUrl,
        quality: displayQuality,
        isHls: isHls,
        headers: headers,
        audioLanguages: inferAudioLanguages(src),
        subtitles: parseSubtitlesFromSource(src, embedOrigin)
      });
    }

    collected.sort(function (a, b) {
      return b._rank - a._rank;
    });

    const streams = [];
    for (let i = 0; i < collected.length && i < 25; i++) {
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
