/**
 * GalxPlay Provider: HentaiMama (18+ Hentai)
 * Source: https://hentaimama.io
 * Features:
 *  - Home sections: Most Watched (Week / Month / All Time), Uncensored Most Watched, Latest, Top Rated
 *  - Full category pagination & search
 *  - Series details with portrait posters, genres, synopsis & sorted episode list
 *  - Multi-server streams: Cloudflare R2 MP4 (1080p/720p/480p), Direct MP4 & Adaptive HLS
 */

const DEFAULT_BASE_URL = "https://hentaimama.io";
const DEFAULT_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

const CATEGORY_CONFIG = {
  most_watched_week: {
    title: "Most Watched (Week)",
    path: "/hentai-series/",
    query: "filter=weekly",
    uncensored: false
  },
  most_watched_month: {
    title: "Most Watched (Month)",
    path: "/hentai-series/",
    query: "filter=monthly",
    uncensored: false
  },
  most_watched_alltime: {
    title: "Most Watched (All Time)",
    path: "/hentai-series/",
    query: "filter=alltime",
    uncensored: false
  },
  uncensored_most_watched: {
    title: "Uncensored Most Watched",
    path: "/genre/uncensored/",
    query: "filter=alltime",
    uncensored: true
  },
  uncensored_week: {
    title: "Uncensored (This Week)",
    path: "/genre/uncensored/",
    query: "filter=weekly",
    uncensored: true
  },
  uncensored_month: {
    title: "Uncensored (This Month)",
    path: "/genre/uncensored/",
    query: "filter=monthly",
    uncensored: true
  },
  latest: {
    title: "Latest Hentai",
    path: "/hentai-series/",
    query: "filter=recent",
    uncensored: false
  },
  trending: {
    title: "Trending",
    path: "/trending/",
    query: "",
    uncensored: false
  },
  top_rated: {
    title: "Top Rated",
    path: "/hentai-series/",
    query: "filter=rating",
    uncensored: false
  },
  new_monthly: {
    title: "New Monthly Hentai",
    path: "/new-monthly-hentai/",
    query: "",
    uncensored: false
  }
};

function getBaseUrl() {
  return DEFAULT_BASE_URL;
}

function parseHostResponse(raw, fallbackUrl) {
  if (!raw) return { status: 0, ok: false, url: fallbackUrl || "", body: "", headers: {} };
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return parsed || { status: 0, ok: false, url: fallbackUrl || "", body: "", headers: {} };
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

async function httpPost(url, formBody, referer, origin) {
  const headers = {
    "User-Agent": DEFAULT_UA,
    "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
    "X-Requested-With": "XMLHttpRequest",
    Accept: "application/json, text/javascript, */*; q=0.01"
  };
  if (referer) headers.Referer = referer;
  if (origin) headers.Origin = origin;
  const raw = await host.httpPost(url, formBody, JSON.stringify(headers));
  return parseHostResponse(raw, url);
}

function decodeEntities(str) {
  let s = String(str || "");
  s = s
    .replace(/&#0*38;|&amp;/gi, "&")
    .replace(/&quot;|&#0*34;/gi, '"')
    .replace(/&#0*39;|&apos;|&#8217;|&#8216;/gi, "'")
    .replace(/&#8220;|&#8221;/gi, '"')
    .replace(/&#8211;|&ndash;/gi, "-")
    .replace(/&#8212;|&mdash;/gi, "—")
    .replace(/&#8230;|&hellip;/gi, "...")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&nbsp;/gi, " ");
  s = s.replace(/&#(\d+);/g, function (_, code) {
    const n = parseInt(code, 10);
    return isFinite(n) && n > 0 && n < 65536 ? String.fromCharCode(n) : "";
  });
  s = s.replace(/&#x([0-9a-fA-F]+);/g, function (_, hex) {
    const n = parseInt(hex, 16);
    return isFinite(n) && n > 0 && n < 65536 ? String.fromCharCode(n) : "";
  });
  return s;
}

function stripTags(html) {
  return decodeEntities(String(html || "").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function cleanUrl(rawUrl, baseUrl) {
  let u = decodeEntities(String(rawUrl || "").replace(/\\\//g, "/")).trim();
  if (!u) return "";
  if (u.indexOf("data:") === 0 || u.indexOf("javascript:") === 0) return "";
  if (u.indexOf("//") === 0) return "https:" + u;
  if (/^https?:\/\//i.test(u)) return u;
  const base = String(baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, "");
  if (u.charAt(0) === "/") return base + u;
  return base + "/" + u;
}

function slugFromUrl(url) {
  const m = String(url || "").match(/\/(?:tvshows|episodes)\/([^/?#]+)/i);
  if (m && m[1]) return m[1].toLowerCase();
  return String(url || "")
    .replace(/^https?:\/\/[^/]+/i, "")
    .replace(/^\/+|\/+$/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .toLowerCase();
}

function buildCategoryUrl(cfg, page, baseUrl) {
  const base = String(baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, "");
  const cleanPath = String(cfg.path || "/hentai-series/").replace(/\/+$/, "");
  const pagedPath = page > 1 ? (cleanPath + "/page/" + page + "/") : (cleanPath + "/");
  return cfg.query ? (base + pagedPath + "?" + cfg.query) : (base + pagedPath);
}

function extractImageFromBlock(block, baseUrl) {
  const candidates = [];
  const imgRe = /<img\b[^>]*>/gi;
  let im;
  while ((im = imgRe.exec(block)) !== null) {
    const tag = im[0];
    const attrs = ["data-lazy-src", "data-src", "src"];
    for (let i = 0; i < attrs.length; i++) {
      const am = tag.match(new RegExp("\\b" + attrs[i] + "\\s*=\\s*[\"']([^\"']+)[\"']", "i"));
      if (am && am[1]) {
        const u = cleanUrl(am[1], baseUrl);
        if (u && !/placeholder|blank\.gif|loader|spinner/i.test(u)) {
          candidates.push(u);
          break;
        }
      }
    }
  }
  return candidates.length ? candidates[0] : "";
}

function extractCardsFromHtml(html, baseUrl, uncensoredHint) {
  const items = [];
  const seen = {};
  const articleRe = /<article\b[^>]*>[\s\S]*?<\/article>/gi;
  let m;

  while ((m = articleRe.exec(html)) !== null) {
    const block = m[0];
    const hrefM =
      block.match(/href=["'](https?:\/\/[^"'#?]+\/tvshows\/[^"'#?]+\/?)["']/i) ||
      block.match(/href=["'](\/tvshows\/[^"'#?]+\/?)["']/i) ||
      block.match(/href=["'](https?:\/\/[^"'#?]+\/episodes\/[^"'#?]+\/?)["']/i);
    if (!hrefM || !hrefM[1]) continue;

    const url = cleanUrl(hrefM[1], baseUrl);
    const id = slugFromUrl(url);
    if (!id || seen[id]) continue;

    const headingM =
      block.match(/<h[23]\b[^>]*>[\s\S]*?<a\b[^>]*>([\s\S]*?)<\/a>[\s\S]*?<\/h[23]>/i) ||
      block.match(/<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>/i);
    const altM = block.match(/<img\b[^>]*\balt=["']([^"']+)["']/i);
    const ariaM = block.match(/aria-label=["']([^"']+)["']/i);

    const title = stripTags(
      (headingM && headingM[1]) ||
      (altM && altM[1]) ||
      (ariaM && ariaM[1]) ||
      ""
    );
    if (!title) continue;

    const posterUrl = extractImageFromBlock(block, baseUrl);
    const ratingM = block.match(/icon-star2[^>]*><\/span>\s*([0-9]+(?:\.[0-9]+)?)/i);
    const rating = ratingM ? ratingM[1] : "";

    const textNoImgs = block.replace(/<img\b[^>]*>/gi, " ");
    const yearM = textNoImgs.match(/(?:class=["'][^"']*year[^"']*["'][^>]*>|<span[^>]*>)\s*((?:19|20)\d{2})\s*<\/span>/i);
    const year = yearM ? yearM[1] : "";

    const isUncensored = Boolean(uncensoredHint) || /\buncensored\b/i.test(textNoImgs);

    seen[id] = true;
    items.push({
      id: id,
      title: title,
      url: url,
      posterUrl: posterUrl,
      backdropUrl: posterUrl,
      type: "SERIES",
      year: year,
      quality: isUncensored ? "Uncensored · HD" : "1080p",
      rating: rating,
      languages: ["Japanese"]
    });
  }

  return items;
}

function parseEpisodesFromDetails(html, baseUrl) {
  const episodes = [];
  const seen = {};
  const itemRe = /<a\b[^>]*class=["'][^"']*dt-se-item[^"']*["'][^>]*>[\s\S]*?<\/a>/gi;
  let m;
  let fallbackIndex = 1;

  while ((m = itemRe.exec(html)) !== null) {
    const block = m[0];
    const hrefM = block.match(/href=["']([^"'#]+)["']/i);
    if (!hrefM || !hrefM[1]) continue;

    const epUrl = cleanUrl(hrefM[1], baseUrl);
    if (!epUrl || seen[epUrl]) continue;
    seen[epUrl] = true;

    const thumb = extractImageFromBlock(block, baseUrl);
    const numTagM = block.match(/dt-se-num[^>]*>[\s\S]*?(\d+(?:\.\d+)?)/i);
    const urlNumM = epUrl.match(/episode-(\d+(?:\.\d+)?)/i) || epUrl.match(/-(\d+)(?:\/)?$/i);
    const rawNum = numTagM ? parseFloat(numTagM[1]) : (urlNumM ? parseFloat(urlNumM[1]) : fallbackIndex);
    const epNumber = isFinite(rawNum) && rawNum > 0 ? Math.floor(rawNum) : fallbackIndex;

    const titleM =
      block.match(/class=["'][^"']*dt-se-title[^"']*["'][^>]*>([\s\S]*?)<\/[^>]+>/i) ||
      block.match(/class=["'][^"']*dt-se-name[^"']*["'][^>]*>([\s\S]*?)<\/[^>]+>/i);
    let epTitle = titleM ? stripTags(titleM[1]) : "";
    if (!epTitle || /^episode\s*\d+$/i.test(epTitle)) {
      epTitle = "Episode " + epNumber;
    }

    episodes.push({
      id: slugFromUrl(epUrl) || ("ep-" + epNumber),
      season: 1,
      number: epNumber,
      title: epTitle,
      url: epUrl,
      thumbnailUrl: thumb,
      _sort: isFinite(rawNum) ? rawNum : fallbackIndex
    });
    fallbackIndex++;
  }

  episodes.sort(function (a, b) {
    return a._sort - b._sort;
  });

  return episodes.map(function (ep) {
    return {
      id: ep.id,
      season: ep.season,
      number: ep.number,
      title: ep.title,
      url: ep.url,
      thumbnailUrl: ep.thumbnailUrl
    };
  });
}

function extractPostIdFromEpisodeHtml(html) {
  const patterns = [
    /get_player_contents[\s\S]{0,180}?\ba\b['"]?\s*[:=]\s*['"]?(\d{2,9})['"]?/i,
    /<body\b[^>]*class=["'][^"']*\bpostid-(\d{2,9})\b/i,
    /rel=["']shortlink["'][^>]+href=["'][^"']*[?&]p=(\d{2,9})/i,
    /data-post(?:-id)?=["'](\d{2,9})["']/i,
    /\bpostid-(\d{2,9})\b/i
  ];
  for (let i = 0; i < patterns.length; i++) {
    const m = html.match(patterns[i]);
    if (m && m[1]) return m[1];
  }
  return "";
}

function parseIframeUrlsFromAjax(bodyText, baseUrl) {
  const urls = [];
  const seen = {};

  function pushSrc(raw) {
    const u = cleanUrl(raw, baseUrl);
    if (!u || seen[u]) return;
    seen[u] = true;
    urls.push(u);
  }

  let parsed = null;
  try {
    parsed = JSON.parse(bodyText);
  } catch (e) {
    parsed = null;
  }

  const chunks = Array.isArray(parsed) ? parsed : [String(bodyText || "")];
  for (let i = 0; i < chunks.length; i++) {
    const chunk = String(chunks[i] || "").replace(/\\\//g, "/").replace(/\\"/g, '"');
    const srcRe = /src=["']([^"']+)["']/gi;
    let sm;
    while ((sm = srcRe.exec(chunk)) !== null) {
      pushSrc(sm[1]);
    }
  }
  return urls;
}

function classifyEmbed(embedUrl) {
  const u = String(embedUrl || "").toLowerCase();
  if (u.indexOf("dt_embed=r2-mp4") !== -1) return { key: "r2", label: "R2", priority: 1, primary: true };
  if (u.indexOf("dt_embed=hls-mp4") !== -1) return { key: "direct", label: "Direct", priority: 2, primary: true };
  if (u.indexOf("dt_embed=hls") !== -1) return { key: "hls", label: "HLS", priority: 3, primary: true };
  if (u.indexOf("dt_embed=rtmp") !== -1) return { key: "rtmp", label: "Mirror", priority: 4, primary: false };
  if (u.indexOf("newjav.php") !== -1) return { key: "jav", label: "Mirror 2", priority: 5, primary: false };
  return { key: "other", label: "Server", priority: 6, primary: false };
}

function inferResolution(url, label) {
  const combined = String(label || "") + " " + String(url || "");
  if (/2160p|4k/i.test(combined)) return { label: "2160p", rank: 2160 };
  if (/1080p/i.test(combined)) return { label: "1080p", rank: 1080 };
  if (/720p/i.test(combined)) return { label: "720p", rank: 720 };
  if (/480p/i.test(combined)) return { label: "480p", rank: 480 };
  if (/360p/i.test(combined)) return { label: "360p", rank: 360 };
  return { label: "", rank: 0 };
}

function parseStreamsFromEmbedHtml(embedHtml, embedUrl, embedInfo) {
  const unescaped = String(embedHtml || "").replace(/\\\//g, "/");
  const subtitles = [];
  const subSeen = {};

  // Parse non-thumbnail caption/subtitle tracks if present
  const tracksM = unescaped.match(/tracks\s*:\s*(\[[\s\S]*?\])/i);
  if (tracksM && tracksM[1]) {
    const trackObjRe = /\{[\s\S]*?\}/g;
    let tm;
    while ((tm = trackObjRe.exec(tracksM[1])) !== null) {
      const objStr = tm[0];
      const kindM = objStr.match(/kind["']?\s*:\s*["']([^"']+)["']/i);
      const kind = kindM ? kindM[1].toLowerCase() : "";
      if (kind && kind !== "captions" && kind !== "subtitles") continue;
      const fileM = objStr.match(/file["']?\s*:\s*["'](https?:\/\/[^"']+)["']/i);
      if (!fileM || !fileM[1]) continue;
      const subUrl = cleanUrl(fileM[1], embedUrl);
      if (!subUrl || /thumbnail/i.test(subUrl) || subSeen[subUrl]) continue;
      subSeen[subUrl] = true;
      const lblM = objStr.match(/label["']?\s*:\s*["']([^"']+)["']/i);
      const lbl = lblM ? decodeEntities(lblM[1]) : "English";
      subtitles.push({
        url: subUrl,
        language: lbl,
        label: lbl,
        mimeType: /\.vtt(\?|$)/i.test(subUrl) ? "text/vtt" : "application/x-subrip"
      });
    }
  }

  const rawEntries = [];
  const sourcesM = unescaped.match(/sources\s*:\s*(\[[\s\S]*?\])/i);
  if (sourcesM && sourcesM[1]) {
    let arr = null;
    try {
      arr = JSON.parse(sourcesM[1]);
    } catch (e) {
      arr = null;
    }
    if (Array.isArray(arr)) {
      for (let i = 0; i < arr.length; i++) {
        const s = arr[i];
        if (s && s.file) {
          rawEntries.push({
            file: cleanUrl(s.file, embedUrl),
            label: s.label ? String(s.label) : "",
            type: s.type ? String(s.type) : ""
          });
        }
      }
    } else {
      const objRe = /\{[\s\S]*?\}/g;
      let om;
      while ((om = objRe.exec(sourcesM[1])) !== null) {
        const fM = om[0].match(/file["']?\s*:\s*["'](https?:\/\/[^"']+)["']/i);
        if (!fM || !fM[1]) continue;
        const lM = om[0].match(/label["']?\s*:\s*["']([^"']+)["']/i);
        const tM = om[0].match(/type["']?\s*:\s*["']([^"']+)["']/i);
        rawEntries.push({
          file: cleanUrl(fM[1], embedUrl),
          label: lM ? lM[1] : "",
          type: tM ? tM[1] : ""
        });
      }
    }
  }

  // Regex fallback if JWPlayer sources block wasn't matched
  if (!rawEntries.length) {
    const urlRe = /https?:\/\/[^\s"'<>\\)]+\.(?:m3u8|mp4)(?:\?[^\s"'<>\\)]*)?/gi;
    let um;
    while ((um = urlRe.exec(unescaped)) !== null) {
      const u = cleanUrl(um[0], embedUrl);
      if (u && !/preview\.mp4/i.test(u)) {
        rawEntries.push({ file: u, label: "", type: "" });
      }
    }
  }

  const out = [];
  const seen = {};
  for (let i = 0; i < rawEntries.length; i++) {
    const entry = rawEntries[i];
    if (!entry.file || seen[entry.file]) continue;
    if (!/^https?:\/\//i.test(entry.file)) continue;
    seen[entry.file] = true;

    const isHls =
      /\.m3u8(\?|$)/i.test(entry.file) ||
      String(entry.type || "").toLowerCase() === "hls";
    const res = inferResolution(entry.file, entry.label);

    let qualityLabel;
    if (isHls) {
      qualityLabel = res.label ? (res.label + " (HLS)") : "Auto (HLS)";
    } else {
      qualityLabel = (res.label || "HD") + " · " + embedInfo.label;
    }

    out.push({
      url: entry.file,
      quality: qualityLabel,
      isHls: isHls,
      headers: {
        Referer: embedUrl,
        "User-Agent": DEFAULT_UA
      },
      audioLanguages: ["Japanese"],
      subtitles: subtitles,
      _resRank: isHls ? 900 : (res.rank || 720),
      _srvPriority: embedInfo.priority
    });
  }

  return out;
}

const provider = {
  meta: {
    id: "hentaimama",
    name: "HentaiMama",
    version: "1.0.0",
    baseUrl: DEFAULT_BASE_URL
  },

  async getHome(page) {
    const baseUrl = getBaseUrl();
    const p = Math.max(1, Number(page) || 1);

    if (p > 1) {
      const url = buildCategoryUrl(CATEGORY_CONFIG.latest, p, baseUrl);
      const res = await httpGet(url, baseUrl + "/");
      if (!res.ok || !res.body) return { sections: [] };
      const items = extractCardsFromHtml(res.body, baseUrl, false);
      return {
        sections: items.length
          ? [{ title: "Latest Hentai — Page " + p, categoryId: "latest", items: items }]
          : []
      };
    }

    const homeKeys = [
      "latest",
      "trending",
      "top_rated",
      "most_watched_week",
      "most_watched_month",
      "most_watched_alltime",
      "uncensored_most_watched"
    ];

    const settled = await Promise.all(
      homeKeys.map(function (key) {
        const cfg = CATEGORY_CONFIG[key];
        const url = buildCategoryUrl(cfg, 1, baseUrl);
        return httpGet(url, baseUrl + "/")
          .then(function (res) {
            if (!res || !res.ok || !res.body) return null;
            const items = extractCardsFromHtml(res.body, baseUrl, cfg.uncensored);
            if (!items.length) return null;
            return {
              title: cfg.title,
              categoryId: key,
              items: items
            };
          })
          .catch(function () {
            return null;
          });
      })
    );

    const sections = settled.filter(Boolean);
    return { sections: sections };
  },

  async getCategory(categoryId, page) {
    const baseUrl = getBaseUrl();
    const key = String(categoryId || "").trim().toLowerCase();
    const p = Math.max(1, Number(page) || 1);
    const cfg = CATEGORY_CONFIG[key];

    if (!cfg) {
      return await provider.search(categoryId, p);
    }

    const url = buildCategoryUrl(cfg, p, baseUrl);
    const res = await httpGet(url, baseUrl + "/");
    if (!res.ok || !res.body) return { items: [] };
    return { items: extractCardsFromHtml(res.body, baseUrl, cfg.uncensored) };
  },

  async search(query, page) {
    const baseUrl = getBaseUrl();
    const q = String(query || "").trim();
    if (!q) return { items: [] };
    const p = Math.max(1, Number(page) || 1);
    const path = p > 1 ? ("/page/" + p + "/?s=" + encodeURIComponent(q)) : ("/?s=" + encodeURIComponent(q));
    const res = await httpGet(baseUrl + path, baseUrl + "/");
    if (!res.ok || !res.body) return { items: [] };
    return { items: extractCardsFromHtml(res.body, baseUrl, false) };
  },

  async getDetails(url) {
    const baseUrl = getBaseUrl();
    const targetUrl = cleanUrl(url, baseUrl);
    const res = await httpGet(targetUrl, baseUrl + "/");
    if (!res.ok || !res.body) {
      throw new Error("Failed to load HentaiMama details (HTTP " + (res.status || 0) + ")");
    }
    const html = res.body;
    const finalUrl = res.url || targetUrl;

    const h1M = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
    const ogTitleM = html.match(/property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
    const title = stripTags((h1M && h1M[1]) || (ogTitleM && ogTitleM[1]) || "Hentai").replace(/\s*[-–|]\s*Hentaimama.*$/i, "").trim();

    const ogImgM = html.match(/property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
    const posterUrl = ogImgM ? cleanUrl(ogImgM[1], baseUrl) : extractImageFromBlock(html, baseUrl);

    const synM =
      html.match(/<div\b[^>]*class=["'][^"']*dsc-desc[^"']*["'][^>]*>([\s\S]*?)<\/div>/i) ||
      html.match(/<div\b[^>]*class=["'][^"']*wp-content[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
    const metaDescM = html.match(/<meta\b[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);
    const synopsis = stripTags((synM && synM[1]) || (metaDescM && metaDescM[1]) || "");

    const genres = [];
    const genreSeen = {};
    const genreRe = /<a\b([^>]*href=["'][^"']*\/genre\/[^"']+["'][^>]*)>([\s\S]*?)<\/a>/gi;
    let gm;
    while ((gm = genreRe.exec(html)) !== null) {
      if (!/\brel=["'][^"']*\btag\b[^"']*["']/i.test(gm[1])) continue;
      const g = stripTags(gm[2]);
      if (g && !genreSeen[g.toLowerCase()]) {
        genreSeen[g.toLowerCase()] = true;
        genres.push(g);
      }
    }

    const ratingM = html.match(/icon-star2[^>]*><\/span>\s*([0-9]+(?:\.[0-9]+)?)/i);
    const rating = ratingM ? ratingM[1] : "";

    const yearM = html.match(/release-year\/((?:19|20)\d{2})/i) || html.match(/Air(?:ed|ing)[^0-9]{0,20}((?:19|20)\d{2})/i);
    const year = yearM ? yearM[1] : "";

    let episodes = parseEpisodesFromDetails(html, baseUrl);
    if (!episodes.length && /\/episodes\//i.test(finalUrl)) {
      episodes = [{
        id: slugFromUrl(finalUrl) || "ep-1",
        season: 1,
        number: 1,
        title: "Episode 1",
        url: finalUrl,
        thumbnailUrl: posterUrl
      }];
    }

    const isUncensored = genres.some(function (g) {
      return g.toLowerCase() === "uncensored";
    });

    return {
      item: {
        id: slugFromUrl(finalUrl),
        title: title,
        url: finalUrl,
        posterUrl: posterUrl,
        backdropUrl: posterUrl,
        type: episodes.length > 0 ? "SERIES" : "MOVIE",
        year: year,
        quality: isUncensored ? "Uncensored · 1080p" : "1080p",
        languages: ["Japanese"],
        genres: genres,
        rating: rating,
        synopsis: synopsis
      },
      episodes: episodes
    };
  },

  async getStreams(url, opts) {
    const baseUrl = getBaseUrl();
    const isDownload = Boolean(opts && opts.isDownload);
    const epUrl = cleanUrl(url, baseUrl);

    const epRes = await httpGet(epUrl, baseUrl + "/");
    if (!epRes.ok || !epRes.body) return { streams: [] };

    const postId = extractPostIdFromEpisodeHtml(epRes.body);
    if (!postId) return { streams: [] };

    const ajaxRes = await httpPost(
      baseUrl + "/wp-admin/admin-ajax.php",
      "action=get_player_contents&a=" + encodeURIComponent(postId),
      epUrl,
      baseUrl
    );
    if (!ajaxRes.ok || !ajaxRes.body) return { streams: [] };

    const iframes = parseIframeUrlsFromAjax(ajaxRes.body, baseUrl);
    if (!iframes.length) return { streams: [] };

    const primaryEmbeds = [];
    const fallbackEmbeds = [];
    for (let i = 0; i < iframes.length; i++) {
      const info = classifyEmbed(iframes[i]);
      if (info.primary) {
        primaryEmbeds.push({ url: iframes[i], info: info });
      } else {
        fallbackEmbeds.push({ url: iframes[i], info: info });
      }
    }

    async function resolveBatch(batch) {
      const results = await Promise.all(
        batch.map(function (entry) {
          return httpGet(entry.url, epUrl)
            .then(function (em) {
              if (!em || !em.ok || !em.body) return [];
              return parseStreamsFromEmbedHtml(em.body, entry.url, entry.info);
            })
            .catch(function () {
              return [];
            });
        })
      );
      const merged = [];
      for (let i = 0; i < results.length; i++) {
        for (let j = 0; j < results[i].length; j++) {
          merged.push(results[i][j]);
        }
      }
      return merged;
    }

    let candidates = await resolveBatch(primaryEmbeds);
    if (!candidates.length && fallbackEmbeds.length) {
      candidates = await resolveBatch(fallbackEmbeds);
    }

    const deduped = [];
    const seenUrls = {};
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      if (!seenUrls[c.url]) {
        seenUrls[c.url] = true;
        deduped.push(c);
      }
    }

    deduped.sort(function (a, b) {
      if (isDownload) {
        if (a.isHls !== b.isHls) return a.isHls ? 1 : -1;
        if (b._resRank !== a._resRank) return b._resRank - a._resRank;
        return a._srvPriority - b._srvPriority;
      }
      if (a._srvPriority !== b._srvPriority) return a._srvPriority - b._srvPriority;
      return b._resRank - a._resRank;
    });

    const streams = deduped.map(function (c) {
      return {
        url: c.url,
        quality: c.quality,
        isHls: c.isHls,
        headers: c.headers,
        audioLanguages: c.audioLanguages,
        subtitles: c.subtitles
      };
    });

    return { streams: streams };
  }
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = provider;
}
if (typeof globalThis !== "undefined") {
  globalThis.provider = provider;
}
provider;
