/**
 * GalxPlay Anime Provider: AnimeSalt (Hindi / Tamil / Telugu / Malayalam / English / Japanese)
 * Site: https://animesalt.pw (Torofilm HTML + Season AJAX)
 * Streams: Ravok Multi-Audio HLS (#EXTM3U)
 */

const DEFAULT_BASE_URL = "https://animesalt.pw";
const DEFAULT_ICON_URL = "https://animesalt.pw/wp-content/uploads/cropped-AnimeSalticon.png";
const DEFAULT_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

function stripTrailingSlash(url) {
  return String(url || "").trim().replace(/\/+$/, "");
}

function getBaseUrl() {
  try {
    if (typeof BASE_URL_OVERRIDE === "string" && BASE_URL_OVERRIDE.trim()) {
      const ov = stripTrailingSlash(BASE_URL_OVERRIDE);
      if (!/animesalt\.in$/i.test(ov)) return ov;
    }
  } catch (e) {}
  return DEFAULT_BASE_URL;
}

function parseOrigin(url) {
  const m = String(url || "").match(/^(https?:\/\/[^/]+)/i);
  return m ? m[1] : "";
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

async function httpGet(url, extraHeaders) {
  const headers = {
    "User-Agent": DEFAULT_UA,
    Accept: "text/html,application/xhtml+xml,application/json,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9"
  };
  if (extraHeaders) {
    const ks = Object.keys(extraHeaders);
    for (let i = 0; i < ks.length; i++) headers[ks[i]] = extraHeaders[ks[i]];
  }
  const raw = await host.httpGet(url, JSON.stringify(headers));
  const res = parseHostResponse(raw, url);
  return {
    status: Number(res && res.status) || 0,
    ok: Boolean(res && res.ok),
    url: (res && res.url) || url,
    body: res && res.body ? String(res.body) : ""
  };
}

async function httpPost(url, body, extraHeaders) {
  const headers = {
    "User-Agent": DEFAULT_UA,
    Accept: "application/json, text/html, text/plain, */*"
  };
  if (extraHeaders) {
    const ks = Object.keys(extraHeaders);
    for (let i = 0; i < ks.length; i++) headers[ks[i]] = extraHeaders[ks[i]];
  }
  const raw = await host.httpPost(url, String(body || ""), JSON.stringify(headers));
  const res = parseHostResponse(raw, url);
  return {
    status: Number(res && res.status) || 0,
    ok: Boolean(res && res.ok),
    url: (res && res.url) || url,
    body: res && res.body ? String(res.body) : ""
  };
}

function decodeHtml(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&#x27;|&apos;/g, "'")
    .replace(/&#8217;|&#x2019;/g, "'")
    .replace(/&#8211;|&#8212;/g, "-")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");
}

function cleanText(str) {
  return decodeHtml(String(str || "").replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function stripScripts(html) {
  return String(html || "")
    .replace(/<script\b[\s\S]*?<\/script>/gi, "")
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, "");
}

function normalizeUrl(rawUrl, baseUrl) {
  let u = decodeHtml(String(rawUrl || "")).trim();
  if (!u || u.indexOf("data:") === 0 || u.indexOf("${") !== -1) return "";
  if (u.indexOf("//") === 0) u = "https:" + u;
  else if (u.indexOf("/") === 0) u = stripTrailingSlash(baseUrl) + u;
  else if (!/^https?:\/\//i.test(u)) u = host.resolveUrl(stripTrailingSlash(baseUrl) + "/", u);
  return u;
}

function upgradePosterUrl(url) {
  return String(url || "")
    .replace(/image\.tmdb\.org\/t\/p\/w(?:185|200|300|342)\//i, "image.tmdb.org/t/p/w500/");
}

function extractBestImage(htmlFragment, baseUrl) {
  const imgRe = /<img\b[^>]*>/gi;
  let m;
  let fallback = "";
  while ((m = imgRe.exec(htmlFragment || "")) !== null) {
    const tag = m[0];
    const attrs = ["data-src", "data-lazy-src", "data-original", "src"];
    for (let i = 0; i < attrs.length; i++) {
      const am = tag.match(new RegExp(attrs[i] + "\\s*=\\s*[\"']([^\"']+)[\"']", "i"));
      if (!am) continue;
      const cand = normalizeUrl(am[1], baseUrl);
      if (!cand) continue;
      if (/AnimeSaltLong|cropped-AnimeSalticon|favicon/i.test(cand)) continue;
      if (/image\.tmdb\.org/i.test(cand)) return upgradePosterUrl(cand);
      if (!fallback) fallback = cand;
    }
  }
  return upgradePosterUrl(fallback);
}

function slugToId(url) {
  const cleaned = String(url || "")
    .replace(/^https?:\/\/[^/]+/i, "")
    .replace(/[?#].*$/, "")
    .replace(/^\/+|\/+$/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "_");
  return "as_" + (cleaned || "item");
}

function parseArticleCard(articleHtml, baseUrl) {
  if (!articleHtml || articleHtml.indexOf("${") !== -1) return null;

  const lnkM =
    articleHtml.match(/<a\b[^>]*href=["']([^"']+)["'][^>]*class=["'][^"']*lnk-blk[^"']*["']/i) ||
    articleHtml.match(/<a\b[^>]*class=["'][^"']*lnk-blk[^"']*["'][^>]*href=["']([^"']+)["']/i) ||
    articleHtml.match(/<a\b[^>]*href=["'](https?:\/\/[^"']+\/(?:series|movies|episode)\/[^"']+)["']/i) ||
    articleHtml.match(/<a\b[^>]*href=["'](\/(?:series|movies|episode)\/[^"']+)["']/i);
  if (!lnkM) return null;

  const href = normalizeUrl(lnkM[1], baseUrl);
  if (!href || !/\/(?:series|movies|episode)\//i.test(href)) return null;
  if (/\/page\/\d+/i.test(href)) return null;

  const titleM =
    articleHtml.match(/<h[23][^>]*class=["'][^"']*entry-title[^"']*["'][^>]*>([\s\S]*?)<\/h[23]>/i) ||
    articleHtml.match(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/i) ||
    articleHtml.match(/\balt=["']([^"']+)["']/i);
  let title = cleanText(titleM ? titleM[1] : "").replace(/^Image\s+/i, "").trim();
  if (!title || title.indexOf("${") !== -1) return null;

  const poster = extractBestImage(articleHtml, baseUrl);
  const isMovie = /\/movies\//i.test(href);
  const yearM = articleHtml.match(/<span[^>]*class=["'][^"']*year[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);
  const yearTxt = cleanText(yearM ? yearM[1] : "");
  const exactYear = (yearTxt.match(/\b(19|20)\d{2}\b/) || [])[0] || "";

  return {
    id: slugToId(href),
    title: title,
    url: href,
    posterUrl: poster,
    backdropUrl: poster,
    type: isMovie ? "MOVIE" : "SERIES",
    year: exactYear,
    quality: "1080p",
    languages: ["Hindi", "Tamil", "Telugu", "English", "Japanese"],
    genres: [],
    rating: "",
    synopsis: ""
  };
}

function parseArticlesList(html, baseUrl) {
  const cleaned = stripScripts(html);
  const items = [];
  const seen = {};
  const re = /<article\b[\s\S]*?<\/article>/gi;
  let m;
  while ((m = re.exec(cleaned)) !== null) {
    const card = parseArticleCard(m[0], baseUrl);
    if (!card || seen[card.url]) continue;
    seen[card.url] = true;
    items.push(card);
  }
  return items;
}

function mapSectionCategory(title) {
  const low = String(title || "").toLowerCase();
  if (low.indexOf("movie") !== -1 || low.indexOf("film") !== -1) return "movies";
  if (low.indexOf("cartoon") !== -1) return "cartoon";
  if (low.indexOf("hindi") !== -1) return "hindi";
  if (low.indexOf("anime") !== -1) return "anime";
  return "series";
}

function parseHomeSections(html, baseUrl) {
  const cleaned = stripScripts(html);
  const sections = [];
  const secRe = /<section\b[\s\S]*?<\/section>/gi;
  let sm;

  while ((sm = secRe.exec(cleaned)) !== null) {
    const blk = sm[0];
    const tm =
      blk.match(/<h[23][^>]*class=["'][^"']*section-title[^"']*["'][^>]*>([\s\S]*?)<\/h[23]>/i) ||
      blk.match(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/i);
    let secTitle = cleanText(tm ? tm[1] : "")
      .replace(/\s*View\s+More\s*[»>]*\s*$/i, "")
      .trim();
    if (!secTitle || /watch\s+history/i.test(secTitle)) continue;

    const items = parseArticlesList(blk, baseUrl);
    if (items.length) {
      sections.push({
        title: secTitle,
        categoryId: mapSectionCategory(secTitle),
        items: items
      });
    }
  }

  if (!sections.length) {
    const fallbackItems = parseArticlesList(cleaned, baseUrl);
    if (fallbackItems.length) {
      sections.push({
        title: "Popular & Latest Anime",
        categoryId: "series",
        items: fallbackItems
      });
    }
  }
  return sections;
}

function parseEpisodeCardsFromHtml(htmlFragment, defaultSeason, baseUrl) {
  const cleaned = stripScripts(htmlFragment);
  const out = [];
  const seen = {};
  const artRe = /<article\b[\s\S]*?<\/article>|<li\b[\s\S]*?<\/li>/gi;
  let m;

  while ((m = artRe.exec(cleaned)) !== null) {
    const blk = m[0];
    const hrefM =
      blk.match(/<a\b[^>]*href=["']([^"']*\/episode\/[^"'#?]+)["']/i) ||
      blk.match(/href=["']([^"']*\/episode\/[^"'#?]+)["']/i);
    if (!hrefM) continue;
    const epUrl = normalizeUrl(hrefM[1], baseUrl);
    if (!epUrl || seen[epUrl]) continue;
    seen[epUrl] = true;

    const seFromUrl = epUrl.match(/[-_/](\d{1,2})x(\d{1,4})\/?$/i);
    const numM = blk.match(/<span[^>]*class=["'][^"']*num-epi[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);
    const numRaw = cleanText(numM ? numM[1] : "");
    const numDigits = (numRaw.match(/(\d+)$/) || [])[1];

    const seasonNum = defaultSeason > 0 ? defaultSeason : (seFromUrl ? parseInt(seFromUrl[1], 10) : 1);
    const epNum =
      (numDigits ? parseInt(numDigits, 10) : 0) ||
      (seFromUrl ? parseInt(seFromUrl[2], 10) : 0) ||
      (out.length + 1);

    const titleM = blk.match(/<h[23][^>]*class=["'][^"']*entry-title[^"']*["'][^>]*>([\s\S]*?)<\/h[23]>/i);
    let epTitle = cleanText(titleM ? titleM[1] : "");
    if (!epTitle || /^\d+$/.test(epTitle)) epTitle = "Episode " + epNum;

    const thumb = extractBestImage(blk, baseUrl);
    out.push({
      id: "s" + seasonNum + "e" + epNum,
      season: seasonNum,
      number: epNum,
      title: epTitle,
      url: epUrl,
      thumbnailUrl: thumb
    });
  }
  return out;
}

function normalizeAudioLang(raw) {
  const s = String(raw || "").trim();
  const low = s.toLowerCase();
  if (!low) return "";
  if (low.indexOf("hin") !== -1) return "Hindi";
  if (low.indexOf("tam") !== -1) return "Tamil";
  if (low.indexOf("tel") !== -1) return "Telugu";
  if (low.indexOf("mal") !== -1) return "Malayalam";
  if (low.indexOf("ben") !== -1 || low.indexOf("ban") !== -1) return "Bengali";
  if (low.indexOf("eng") !== -1) return "English";
  if (low.indexOf("jpn") !== -1 || low.indexOf("jap") !== -1) return "Japanese";
  if (low.indexOf("kor") !== -1) return "Korean";
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function parseMasterAudioAndQuality(text) {
  const langs = [];
  const seen = {};
  const are = /#EXT-X-MEDIA:[^\r\n]*TYPE=AUDIO[^\r\n]*/gi;
  let am;
  while ((am = are.exec(text || "")) !== null) {
    const line = am[0];
    const nameM = line.match(/NAME="([^"]+)"/i) || line.match(/LANGUAGE="([^"]+)"/i);
    const norm = normalizeAudioLang(nameM ? nameM[1] : "");
    if (norm && !seen[norm]) {
      seen[norm] = true;
      langs.push(norm);
    }
  }
  let maxH = 0;
  const rre = /RESOLUTION=\d+x(\d+)/gi;
  let rm;
  while ((rm = rre.exec(text || "")) !== null) {
    const h = parseInt(rm[1], 10) || 0;
    if (h > maxH) maxH = h;
  }
  let q = "HLS Auto";
  if (maxH >= 1080) q = "1080p HLS";
  else if (maxH >= 720) q = "720p HLS";
  else if (maxH >= 480) q = "480p HLS";
  return { quality: q, audioLanguages: langs };
}

async function resolveRavokServer(srvUrl, baseUrl) {
  const hashM = String(srvUrl || "").match(/\/video\/([a-zA-Z0-9_-]+)/i);
  if (!hashM) return null;
  const hash = hashM[1];
  const origin = parseOrigin(srvUrl) || "https://ravok.buzz";
  const apiUrl = origin + "/player/index.php?data=" + encodeURIComponent(hash) + "&do=getVideo";
  const body = "hash=" + encodeURIComponent(hash) + "&r=" + encodeURIComponent(stripTrailingSlash(baseUrl) + "/");

  const res = await httpPost(apiUrl, body, {
    Referer: srvUrl,
    Origin: origin,
    "X-Requested-With": "XMLHttpRequest",
    "Content-Type": "application/x-www-form-urlencoded"
  });
  if (!res.body) return null;

  let j = null;
  try {
    j = JSON.parse(res.body);
  } catch (e) {
    return null;
  }
  const m3u8Url = String((j && (j.securedLink || j.videoSource)) || "").trim();
  if (!m3u8Url || !/^https?:\/\//i.test(m3u8Url)) return null;

  const playHeaders = {
    "User-Agent": DEFAULT_UA,
    Referer: origin + "/",
    Origin: origin
  };

  let quality = "Multi-Audio HLS";
  let audioLanguages = ["Hindi", "Tamil", "Telugu", "English", "Japanese"];
  try {
    const pl = await httpGet(m3u8Url, playHeaders);
    if (pl.status >= 400) return null;
    if (pl.body && pl.body.indexOf("#EXTM3U") !== -1) {
      const parsed = parseMasterAudioAndQuality(pl.body);
      quality = parsed.quality + " · Multi-Audio";
      if (parsed.audioLanguages.length) audioLanguages = parsed.audioLanguages;
    }
  } catch (e) {}

  return {
    _rank: 1000,
    url: m3u8Url,
    quality: quality,
    isHls: true,
    headers: playHeaders,
    audioLanguages: audioLanguages,
    subtitles: []
  };
}

function extractIframeUrls(html, baseUrl) {
  const out = [];
  const seen = {};
  const re = /<iframe\b[^>]*?(?:data-src|data-litespeed-src|src)=["']([^"']+)["']/gi;
  let m;
  while ((m = re.exec(html || "")) !== null) {
    const u = normalizeUrl(m[1], baseUrl);
    if (u && !seen[u]) {
      seen[u] = true;
      out.push(u);
    }
  }
  return out;
}

const CATEGORY_PATHS = {
  series: "/series/",
  movies: "/movies/",
  anime: "/category/anime/",
  cartoon: "/category/cartoon/",
  hindi: "/category/language/hindi/",
  latest: "/series/",
  trending: "/series/",
  popular: "/series/"
};

const provider = {
  meta: {
    id: "animesalt",
    name: "AnimeSalt",
    version: "2.1.0",
    baseUrl: DEFAULT_BASE_URL,
    iconUrl: DEFAULT_ICON_URL,
    nsfw: false,
    posterStyle: "portrait"
  },

  async getHome(page) {
    const base = getBaseUrl();
    const p = Math.max(1, Number(page) || 1);
    const url = p > 1 ? base + "/series/page/" + p + "/" : base + "/";
    const res = await httpGet(url, { Referer: base + "/" });
    if (!res.ok || !res.body) throw new Error("Failed to load AnimeSalt home");

    const sections = p > 1
      ? [{ title: "Anime Series · Page " + p, categoryId: "series", items: parseArticlesList(res.body, base) }]
      : parseHomeSections(res.body, base);

    if (!sections.length || !sections[0].items.length) {
      throw new Error("AnimeSalt home returned 0 items");
    }
    return { sections: sections };
  },

  async getCategory(categoryId, page) {
    const base = getBaseUrl();
    const p = Math.max(1, Number(page) || 1);
    const key = String(categoryId || "series").toLowerCase().trim();
    const catPath = CATEGORY_PATHS[key] || "/series/";
    const url = p > 1 ? base + catPath + "page/" + p + "/" : base + catPath;

    const res = await httpGet(url, { Referer: base + "/" });
    if (!res.ok || !res.body) return { items: [], hasNextPage: false };

    const items = parseArticlesList(res.body, base);
    const hasNext = new RegExp("/page/" + (p + 1) + "/", "i").test(res.body);
    return { items: items, hasNextPage: hasNext && items.length > 0 };
  },

  async search(query, page) {
    const base = getBaseUrl();
    const q = String(query || "").trim();
    const p = Math.max(1, Number(page) || 1);
    if (!q) return { items: [], hasNextPage: false };

    const url = p > 1
      ? base + "/page/" + p + "/?s=" + encodeURIComponent(q)
      : base + "/?s=" + encodeURIComponent(q);
    const res = await httpGet(url, { Referer: base + "/" });
    if (!res.ok || !res.body) return { items: [], hasNextPage: false };

    const items = parseArticlesList(res.body, base);
    const hasNext = new RegExp("/page/" + (p + 1) + "/", "i").test(res.body);
    return { items: items, hasNextPage: hasNext && items.length > 0 };
  },

  async getDetails(url) {
    const base = getBaseUrl();
    const fullUrl = normalizeUrl(url, base);
    if (!fullUrl) throw new Error("Invalid AnimeSalt URL");

    const res = await httpGet(fullUrl, { Referer: base + "/" });
    if (!res.ok || !res.body) throw new Error("Failed to load AnimeSalt details");

    const html = res.body;
    const cleaned = stripScripts(html);

    const h1M = cleaned.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const titleTagM = cleaned.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = cleanText(h1M ? h1M[1] : (titleTagM ? titleTagM[1] : ""))
      .replace(/\s*[-–|]\s*Anime\s*Salt.*$/i, "")
      .trim() || "Untitled";

    const poster = extractBestImage(cleaned, base) || DEFAULT_ICON_URL;
    const descM =
      cleaned.match(/<div[^>]*class=["'][^"']*description[^"']*["'][^>]*>([\s\S]*?)<\/div>/i) ||
      cleaned.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i) ||
      cleaned.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);
    const synopsis = cleanText(descM ? descM[1] : "").slice(0, 500);

    const yearM = cleaned.match(/<span[^>]*class=["'][^"']*year[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);
    const year = (cleanText(yearM ? yearM[1] : "").match(/\b(19|20)\d{2}\b/) || [])[0] || "";

    const genres = [];
    const seenG = {};
    const gRe = /href=["'][^"']*\/(?:category\/)?genre\/[^"']+["'][^>]*>([\s\S]*?)<\/a>/gi;
    let gm;
    while ((gm = gRe.exec(cleaned)) !== null) {
      const g = cleanText(gm[1]);
      if (g && !seenG[g]) {
        seenG[g] = true;
        genres.push(g);
      }
    }

    const isMovieOrDirectEp = /\/(?:movies|episode)\//i.test(fullUrl);
    const baseItem = {
      id: slugToId(fullUrl),
      title: title,
      url: fullUrl,
      posterUrl: poster,
      backdropUrl: poster,
      type: isMovieOrDirectEp ? "MOVIE" : "SERIES",
      year: year,
      quality: "1080p",
      languages: ["Hindi", "Tamil", "Telugu", "English", "Japanese"],
      genres: genres.slice(0, 6),
      rating: "",
      synopsis: synopsis
    };

    if (isMovieOrDirectEp) {
      return { item: baseItem, episodes: [] };
    }

    // Collect season selector buttons (Torofilm data-season + data-post)
    const seasonMap = {};
    const btnRe = /data-season=["'](\d+)["'][^>]*data-post=["'](\d+)["']|data-post=["'](\d+)["'][^>]*data-season=["'](\d+)["']/gi;
    let bm;
    while ((bm = btnRe.exec(html)) !== null) {
      const sNum = parseInt(bm[1] || bm[4], 10);
      const postId = bm[2] || bm[3];
      if (sNum > 0 && postId && !seasonMap[sNum]) {
        seasonMap[sNum] = postId;
      }
    }

    const seasonNums = Object.keys(seasonMap).map(Number).sort(function (a, b) { return a - b; }).slice(0, 25);
    const allEpisodes = [];
    const seenEpUrl = {};

    function addEpisodes(list) {
      for (let i = 0; i < list.length; i++) {
        const ep = list[i];
        if (!ep || !ep.url || seenEpUrl[ep.url]) continue;
        seenEpUrl[ep.url] = true;
        allEpisodes.push(ep);
      }
    }

    if (seasonNums.length > 0) {
      const batchSize = 6;
      for (let start = 0; start < seasonNums.length; start += batchSize) {
        const batch = seasonNums.slice(start, start + batchSize);
        const batchLists = await Promise.all(
          batch.map(async function (sNum) {
            try {
              const ajaxRes = await httpPost(
                base + "/wp-admin/admin-ajax.php",
                "action=action_select_season&season=" + encodeURIComponent(String(sNum)) + "&post=" + encodeURIComponent(seasonMap[sNum]),
                {
                  Referer: fullUrl,
                  Origin: base,
                  "Content-Type": "application/x-www-form-urlencoded",
                  "X-Requested-With": "XMLHttpRequest"
                }
              );
              if (!ajaxRes.ok || !ajaxRes.body) return [];
              return parseEpisodeCardsFromHtml(ajaxRes.body, sNum, base);
            } catch (e) {
              return [];
            }
          })
        );
        for (let i = 0; i < batchLists.length; i++) addEpisodes(batchLists[i]);
      }
    }

    // Fallback to episodes already rendered in the initial series HTML
    if (!allEpisodes.length) {
      addEpisodes(parseEpisodeCardsFromHtml(html, 0, base));
    }

    allEpisodes.sort(function (a, b) {
      if (a.season !== b.season) return a.season - b.season;
      return a.number - b.number;
    });

    if (!allEpisodes.length && extractIframeUrls(html, base).length > 0) {
      baseItem.type = "MOVIE";
    }

    return { item: baseItem, episodes: allEpisodes };
  },

  async getStreams(url) {
    const base = getBaseUrl();
    const fullUrl = normalizeUrl(url, base);
    if (!fullUrl) return { streams: [] };

    const res = await httpGet(fullUrl, { Referer: base + "/" });
    if (!res.ok || !res.body) return { streams: [] };

    const iframes = extractIframeUrls(res.body, base);
    const ravokUrls = [];
    const seenRavok = {};

    function addRavok(u) {
      if (u && !seenRavok[u]) {
        seenRavok[u] = true;
        ravokUrls.push(u);
      }
    }

    // Inspect direct iframes & unwrap any first-party trembed wrapper if present
    const wrappers = [];
    for (let i = 0; i < iframes.length; i++) {
      const u = iframes[i];
      if (/ravok\./i.test(u) || /\/video\/[a-f0-9]{16,}/i.test(u)) {
        addRavok(u);
      } else if (/trembed=/i.test(u)) {
        wrappers.push(u);
      }
    }

    if (!ravokUrls.length && wrappers.length) {
      const wrappedPages = await Promise.all(
        wrappers.slice(0, 3).map(function (w) {
          return httpGet(w, { Referer: fullUrl }).catch(function () { return null; });
        })
      );
      for (let i = 0; i < wrappedPages.length; i++) {
        const wp = wrappedPages[i];
        if (!wp || !wp.body) continue;
        const inner = extractIframeUrls(wp.body, base);
        for (let j = 0; j < inner.length; j++) {
          if (/ravok\./i.test(inner[j]) || /\/video\/[a-f0-9]{16,}/i.test(inner[j])) {
            addRavok(inner[j]);
          }
        }
      }
    }

    // Also scan raw HTML for any direct ravok video embed links
    const directRe = /https?:\/\/[^"'\\\s<>]*ravok\.[^"'\\\s<>]+\/video\/[a-zA-Z0-9_-]+/gi;
    let dm;
    while ((dm = directRe.exec(res.body)) !== null) {
      addRavok(decodeHtml(dm[0]));
    }

    const resolved = (
      await Promise.all(
        ravokUrls.slice(0, 4).map(function (u) {
          return resolveRavokServer(u, base).catch(function () { return null; });
        })
      )
    ).filter(Boolean);

    resolved.sort(function (a, b) { return b._rank - a._rank; });

    const out = [];
    const seenUrl = {};
    for (let i = 0; i < resolved.length; i++) {
      const r = resolved[i];
      if (!r.url || seenUrl[r.url]) continue;
      seenUrl[r.url] = true;
      out.push({
        url: r.url,
        quality: r.quality,
        isHls: r.isHls,
        headers: r.headers,
        audioLanguages: r.audioLanguages,
        subtitles: r.subtitles
      });
    }
    return { streams: out };
  }
};

provider;
