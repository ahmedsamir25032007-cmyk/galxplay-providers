/**
 * GalxPlay Anime Provider: WatchAnimeWorld (Hindi / Tamil / Telugu / Malayalam / English / Japanese)
 * Zero-CF ToroFilm/WP Catalog + Direct Multi-Audio HLS (play.zephyrix.org)
 */

const DEFAULT_BASE_URL = "https://watchanimeworld.one";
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
  return DEFAULT_BASE_URL;
}

function getOrigin(url) {
  const m = String(url || "").match(/^(https?:\/\/[^\/]+)/i);
  return m ? m[1] : DEFAULT_BASE_URL;
}

function decodeHtml(str) {
  return String(str || "")
    .replace(/&#(\d+);/g, function (_, n) {
      const code = parseInt(n, 10);
      return isNaN(code) ? "" : String.fromCharCode(code);
    })
    .replace(/&#x([0-9a-fA-F]+);/g, function (_, h) {
      const code = parseInt(h, 16);
      return isNaN(code) ? "" : String.fromCharCode(code);
    })
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");
}

function stripTags(html) {
  return decodeHtml(String(html || "").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function stripScriptsAndStyles(html) {
  return String(html || "")
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, " ");
}

function normalizeImageUrl(raw, baseUrl) {
  let u = decodeHtml(String(raw || "").trim());
  if (!u || /^data:image\//i.test(u) || /\$\{/.test(u)) return "";
  if (u.indexOf("//") === 0) u = "https:" + u;
  else if (!/^https?:\/\//i.test(u)) u = host.resolveUrl(baseUrl + "/", u);
  if (/image\.tmdb\.org\/t\/p\/w(?:92|154|185|300|342)\//i.test(u)) {
    u = u.replace(/\/t\/p\/w(?:92|154|185|300|342)\//i, "/t/p/w500/");
  }
  return u;
}

function extractImageFromHtml(html, baseUrl) {
  const attrs = ["data-src", "data-lazy-src", "data-original", "data-litespeed-src", "src"];
  const imgTags = String(html || "").match(/<img\b[^>]*>/gi) || [];
  for (let i = 0; i < imgTags.length; i++) {
    const tag = imgTags[i];
    for (let j = 0; j < attrs.length; j++) {
      const re = new RegExp("\\b" + attrs[j] + "=[\"']([^\"']+)[\"']", "i");
      const m = tag.match(re);
      if (m && m[1]) {
        const clean = normalizeImageUrl(m[1], baseUrl);
        if (clean) return clean;
      }
    }
  }
  return "";
}

async function fetchHttp(url, referer, extraHeaders) {
  const headers = {
    "User-Agent": DEFAULT_UA,
    Accept: "text/html,application/json,*/*",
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

async function postHttp(url, body, referer, extraHeaders) {
  const headers = {
    "User-Agent": DEFAULT_UA,
    Accept: "application/json,text/html,*/*",
    "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
    "X-Requested-With": "XMLHttpRequest"
  };
  if (referer) headers["Referer"] = referer;
  if (extraHeaders) {
    for (const k in extraHeaders) {
      if (Object.prototype.hasOwnProperty.call(extraHeaders, k)) {
        headers[k] = extraHeaders[k];
      }
    }
  }
  const raw = await host.httpPost(url, body, JSON.stringify(headers));
  try {
    return JSON.parse(raw);
  } catch (e) {
    return { status: 0, ok: false, url: url, body: "" };
  }
}

function makeSlugId(fullUrl) {
  return String(fullUrl || "")
    .replace(/^https?:\/\/[^\/]+/i, "")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 64) || "item";
}

function extractYear(text) {
  const m = String(text || "").match(/\b(19\d{2}|20\d{2})\b/);
  return m ? m[1] : "";
}

function cleanCardTitle(raw) {
  return stripTags(raw)
    .replace(/^Image\s+/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseMediaCards(rawHtml, baseUrl) {
  const html = stripScriptsAndStyles(rawHtml);
  const items = [];
  const seen = {};
  const artRe = /<article\b[^>]*>([\s\S]*?)<\/article>/gi;
  let m;

  while ((m = artRe.exec(html)) !== null) {
    const block = m[1];
    if (/\$\{/.test(block)) continue;

    const linkMatch = block.match(/<a\b[^>]*href=["']([^"'#]*\/(?:series|movies)\/[^"'#]+)["']/i);
    if (!linkMatch || !linkMatch[1]) continue;

    const fullUrl = host.resolveUrl(baseUrl + "/", decodeHtml(linkMatch[1]).trim());
    if (!fullUrl || seen[fullUrl]) continue;
    seen[fullUrl] = true;

    const titleMatch =
      block.match(/<h[23][^>]*class=["'][^"']*(?:entry-title|title)[^"']*["'][^>]*>([\s\S]*?)<\/h[23]>/i) ||
      block.match(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/i) ||
      block.match(/alt=["']([^"']+)["']/i);
    const title = cleanCardTitle(titleMatch ? titleMatch[1] : "");
    if (!title || title.length < 2) continue;

    const poster = extractImageFromHtml(block, baseUrl);
    const isSeries = /\/series\//i.test(fullUrl);
    const badgeMatch = block.match(/class=["'][^"']*(?:post-ql|year|quality|ep)[^"']*["'][^>]*>([\s\S]*?)<\/[a-z0-9]+>/i);
    const badgeText = stripTags(badgeMatch ? badgeMatch[1] : "");

    items.push({
      id: makeSlugId(fullUrl),
      title: title,
      url: fullUrl,
      posterUrl: poster,
      backdropUrl: poster,
      type: isSeries ? "SERIES" : "MOVIE",
      year: extractYear(badgeText) || extractYear(title),
      quality: "HD",
      languages: ["Hindi", "Multi"],
      genres: [],
      rating: "",
      synopsis: ""
    });
  }

  return items;
}

function parseEpisodesFromFragment(rawHtml, baseUrl, fallbackSeason) {
  const html = stripScriptsAndStyles(rawHtml);
  const eps = [];
  const seen = {};

  // Split by <li or <article blocks containing /episode/ links
  const blocks = html.match(/<article\b[^>]*>[\s\S]*?<\/article>/gi) ||
    html.match(/<li\b[^>]*>[\s\S]*?<\/li>/gi) || [];

  for (let i = 0; i < blocks.length; i++) {
    const blk = blocks[i];
    const linkM = blk.match(/<a\b[^>]*href=["']([^"'#]*\/episode\/[^"'#]+)["']/i);
    if (!linkM || !linkM[1]) continue;

    const epUrl = host.resolveUrl(baseUrl + "/", decodeHtml(linkM[1]).trim());
    if (!epUrl || seen[epUrl]) continue;
    seen[epUrl] = true;

    let season = fallbackSeason || 1;
    let number = eps.length + 1;

    const numBadge = blk.match(/class=["'][^"']*(?:num-epi|episode-number)[^"']*["'][^>]*>([\s\S]*?)<\/[a-z0-9]+>/i);
    const badgeTxt = stripTags(numBadge ? numBadge[1] : "");
    const sxE = badgeTxt.match(/(\d+)\s*[xX]\s*(\d+)/) || epUrl.match(/[-_](\d+)[xX](\d+)\/?$/);
    if (sxE) {
      season = parseInt(sxE[1], 10) || season;
      number = parseInt(sxE[2], 10) || number;
    } else {
      const eOnly = badgeTxt.match(/E(?:p)?\s*0*(\d+)/i) || epUrl.match(/episode[-_]?0*(\d+)\/?$/i);
      if (eOnly) number = parseInt(eOnly[1], 10) || number;
    }

    const titleM =
      blk.match(/<h[23][^>]*class=["'][^"']*(?:entry-title|title)[^"']*["'][^>]*>([\s\S]*?)<\/h[23]>/i) ||
      blk.match(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/i);
    let epTitle = stripTags(titleM ? titleM[1] : "");
    if (!epTitle || /^episode\s*\d+$/i.test(epTitle)) {
      epTitle = "Episode " + number;
    }

    const thumb = extractImageFromHtml(blk, baseUrl);
    eps.push({
      id: makeSlugId(epUrl),
      season: season,
      number: number,
      title: epTitle,
      url: epUrl,
      thumbnailUrl: thumb
    });
  }

  return eps;
}

function parseHlsAudioLanguages(m3u8Text) {
  const langs = [];
  const seen = {};
  const lines = String(m3u8Text || "").split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.indexOf("#EXT-X-MEDIA:") === 0 && /TYPE=AUDIO/i.test(line)) {
      const nm = line.match(/NAME="([^"]+)"/i) || line.match(/LANGUAGE="([^"]+)"/i);
      if (nm && nm[1]) {
        const lang = nm[1].trim();
        const key = lang.toLowerCase();
        if (lang && !seen[key]) {
          seen[key] = true;
          langs.push(lang);
        }
      }
    }
  }
  return langs;
}

async function resolveFirePlayerEmbed(embedUrl, pageUrl) {
  const step1 = await fetchHttp(embedUrl, pageUrl);
  const finalEmbedUrl = (step1 && step1.url) ? step1.url : embedUrl;
  const origin = getOrigin(finalEmbedUrl);
  const hashM = finalEmbedUrl.match(/\/video\/([a-f0-9]{12,})/i) || embedUrl.match(/\/video\/([a-f0-9]{12,})/i);
  if (!hashM || !hashM[1]) return null;

  const hash = hashM[1];
  const apiUrl = origin + "/player/index.php?data=" + encodeURIComponent(hash) + "&do=getVideo";
  const body = "hash=" + encodeURIComponent(hash) + "&r=" + encodeURIComponent(pageUrl);
  const apiRes = await postHttp(apiUrl, body, finalEmbedUrl, { Origin: origin });
  if (!apiRes || !apiRes.ok || !apiRes.body) return null;

  let data = null;
  try {
    data = JSON.parse(apiRes.body);
  } catch (e) {
    return null;
  }

  const candidates = [];
  if (data && typeof data.securedLink === "string" && data.securedLink.trim()) {
    candidates.push(data.securedLink.trim());
  }
  if (data && typeof data.videoSource === "string" && data.videoSource.trim()) {
    if (candidates.indexOf(data.videoSource.trim()) === -1) {
      candidates.push(data.videoSource.trim());
    }
  }
  if (!candidates.length) return null;

  const playHeaders = {
    "User-Agent": DEFAULT_UA,
    Referer: origin + "/",
    Origin: origin
  };

  let chosenUrl = candidates[0];
  let audioLangs = [];
  let verified = false;

  for (let i = 0; i < candidates.length; i++) {
    const u = candidates[i];
    const mRes = await fetchHttp(u, origin + "/", { Origin: origin });
    if (mRes && mRes.ok && mRes.body && mRes.body.indexOf("#EXTM3U") !== -1) {
      chosenUrl = u;
      audioLangs = parseHlsAudioLanguages(mRes.body);
      verified = true;
      break;
    }
  }

  if (!verified) return null;

  const hasHindi = audioLangs.some(function (l) { return /hindi/i.test(l); });
  const audioSummary = audioLangs.length
    ? (hasHindi ? "Hindi + " + audioLangs.length + " Audio" : audioLangs.slice(0, 3).join("/"))
    : "Multi-Audio";

  return {
    url: chosenUrl,
    quality: "Auto HD HLS · " + audioSummary,
    isHls: true,
    headers: playHeaders,
    audioLanguages: audioLangs.length ? audioLangs : ["Hindi", "Japanese", "English"],
    subtitles: []
  };
}

const CATEGORY_SLUGS = {
  latest: "",
  series: "/series/",
  anime: "/category/anime/",
  movies: "/movies/",
  cartoon: "/category/cartoon/",
  hindi: "/category/language/hindi/",
  "most-watched": "/series/"
};

const provider = {
  meta: {
    id: "watchanimeworld",
    name: "WatchAnimeWorld",
    version: "1.0.0",
    baseUrl: DEFAULT_BASE_URL
  },

  async getHome(page) {
    const baseUrl = getBaseUrl();
    const p = Math.max(1, Number(page) || 1);

    if (p > 1) {
      const res = await fetchHttp(baseUrl + "/series/page/" + p + "/", baseUrl + "/");
      const items = res && res.ok ? parseMediaCards(res.body, baseUrl) : [];
      return {
        sections: items.length
          ? [{ title: "Anime Series — Page " + p, categoryId: "series", items: items }]
          : []
      };
    }

    const targets = [
      { title: "Latest Hindi Dub Drops", categoryId: "latest", path: "/" },
      { title: "Anime Series", categoryId: "series", path: "/series/" },
      { title: "Anime Catalog", categoryId: "anime", path: "/category/anime/" },
      { title: "Anime Movies", categoryId: "movies", path: "/movies/" }
    ];

    const responses = await Promise.all(
      targets.map(function (t) {
        return fetchHttp(baseUrl + t.path, baseUrl + "/").then(function (r) {
          return { target: t, res: r };
        });
      })
    );

    const sections = [];
    for (let i = 0; i < responses.length; i++) {
      const row = responses[i];
      if (!row.res || !row.res.ok || !row.res.body) continue;
      const items = parseMediaCards(row.res.body, baseUrl);
      if (items.length) {
        sections.push({
          title: row.target.title,
          categoryId: row.target.categoryId,
          items: items.slice(0, 24)
        });
      }
    }

    return { sections: sections };
  },

  async getCategory(categoryId, page) {
    const baseUrl = getBaseUrl();
    const key = String(categoryId || "").trim().toLowerCase();
    const p = Math.max(1, Number(page) || 1);

    if (Object.prototype.hasOwnProperty.call(CATEGORY_SLUGS, key)) {
      const slug = CATEGORY_SLUGS[key];
      const url = slug
        ? (baseUrl + slug + (p > 1 ? "page/" + p + "/" : ""))
        : (baseUrl + (p > 1 ? "/page/" + p + "/" : "/"));
      const res = await fetchHttp(url, baseUrl + "/");
      const items = res && res.ok ? parseMediaCards(res.body, baseUrl) : [];
      return { items: items };
    }

    return await provider.search(categoryId, p);
  },

  async search(query, page) {
    const baseUrl = getBaseUrl();
    const q = String(query || "").trim();
    if (!q) return { items: [] };
    const p = Math.max(1, Number(page) || 1);

    const searchUrl = p > 1
      ? (baseUrl + "/page/" + p + "/?s=" + encodeURIComponent(q))
      : (baseUrl + "/?s=" + encodeURIComponent(q));

    const res = await fetchHttp(searchUrl, baseUrl + "/");
    if (!res || !res.ok || !res.body) return { items: [] };

    return { items: parseMediaCards(res.body, baseUrl) };
  },

  async getDetails(url) {
    const baseUrl = getBaseUrl();
    const targetUrl = host.resolveUrl(baseUrl + "/", url);
    const res = await fetchHttp(targetUrl, baseUrl + "/");
    if (!res || !res.ok || !res.body) {
      throw new Error("Failed to load WatchAnimeWorld page (HTTP " + (res ? res.status : 0) + ")");
    }

    const rawHtml = res.body;
    const html = stripScriptsAndStyles(rawHtml);
    const finalUrl = res.url || targetUrl;
    const isSeries = /\/series\//i.test(finalUrl);

    const h1M = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const titleTagM = rawHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = stripTags((h1M && h1M[1]) || (titleTagM && titleTagM[1]) || "Untitled")
      .replace(/\s*[-|–]\s*(?:WatchAnimeWorld|Anime\s*World\s*India|AnimeSky|Anime\s*Sky).*$/i, "")
      .trim();

    let poster = "";
    const tmdbMatch = html.match(/(?:https?:)?\/\/image\.tmdb\.org\/t\/p\/[^"'\s<>]+/i);
    if (tmdbMatch && tmdbMatch[0]) {
      poster = normalizeImageUrl(tmdbMatch[0], baseUrl);
    }
    if (!poster) {
      const ogImg = rawHtml.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)
        || rawHtml.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
      if (ogImg && ogImg[1]) poster = normalizeImageUrl(ogImg[1], baseUrl);
    }
    if (!poster) poster = extractImageFromHtml(html, baseUrl);

    const descBlock = html.match(/class=["'][^"']*(?:description|synopsis|overview)[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
    const ogDesc = rawHtml.match(/<meta[^>]+(?:property=["']og:description["']|name=["']description["'])[^>]+content=["']([^"']+)["']/i);
    const synopsis = stripTags((descBlock && descBlock[1]) || (ogDesc && ogDesc[1]) || "").slice(0, 600);

    const genres = [];
    const genreSeen = {};
    const gRe = /\/category\/genre\/([^"'\/]+)\/?/gi;
    let gm;
    while ((gm = gRe.exec(html)) !== null) {
      const g = decodeHtml(gm[1]).replace(/-/g, " ").replace(/\b\w/g, function (c) { return c.toUpperCase(); }).trim();
      const gk = g.toLowerCase();
      if (g && !genreSeen[gk]) {
        genreSeen[gk] = true;
        genres.push(g);
      }
    }

    const episodes = [];
    const epSeen = {};

    function pushEpisodes(list) {
      for (let i = 0; i < list.length; i++) {
        const ep = list[i];
        const key = ep.season + ":" + ep.number;
        if (!ep.url || epSeen[key] || epSeen[ep.url]) continue;
        epSeen[key] = true;
        epSeen[ep.url] = true;
        episodes.push(ep);
      }
    }

    if (isSeries) {
      const postIdM = rawHtml.match(/data-post=["'](\d+)["']/i) || rawHtml.match(/postid-(\d+)/i);
      const postId = postIdM ? postIdM[1] : "";

      const seasonNums = [];
      const sSeen = {};
      const sRe = /data-season=["'](\d+)["']/gi;
      let sm;
      while ((sm = sRe.exec(rawHtml)) !== null) {
        const sn = parseInt(sm[1], 10);
        if (sn > 0 && !sSeen[sn]) {
          sSeen[sn] = true;
          seasonNums.push(sn);
        }
      }
      seasonNums.sort(function (a, b) { return a - b; });

      if (postId && seasonNums.length) {
        // Fetch seasons in safe batches of 4
        const ajaxUrl = baseUrl + "/wp-admin/admin-ajax.php";
        for (let start = 0; start < seasonNums.length; start += 4) {
          const batch = seasonNums.slice(start, start + 4);
          const batchRes = await Promise.all(
            batch.map(function (sn) {
              const payload = "action=action_select_season&season=" + sn + "&post=" + encodeURIComponent(postId);
              return postHttp(ajaxUrl, payload, finalUrl).then(function (r) {
                return { sn: sn, res: r };
              });
            })
          );
          for (let i = 0; i < batchRes.length; i++) {
            const br = batchRes[i];
            if (br.res && br.res.ok && br.res.body) {
              pushEpisodes(parseEpisodesFromFragment(br.res.body, baseUrl, br.sn));
            }
          }
        }
      }

      // Fallback / merge with episodes already present on the initial page
      if (!episodes.length) {
        pushEpisodes(parseEpisodesFromFragment(rawHtml, baseUrl, 1));
      }

      episodes.sort(function (a, b) {
        if (a.season !== b.season) return a.season - b.season;
        return a.number - b.number;
      });
    }

    return {
      item: {
        id: makeSlugId(finalUrl),
        title: title,
        url: finalUrl,
        posterUrl: poster,
        backdropUrl: poster,
        type: (isSeries || episodes.length > 0) ? "SERIES" : "MOVIE",
        year: extractYear(html) || extractYear(title),
        quality: "HD",
        languages: ["Hindi", "Tamil", "Telugu", "English", "Japanese"],
        genres: genres.slice(0, 6),
        rating: "",
        synopsis: synopsis
      },
      episodes: episodes
    };
  },

  async getStreams(url) {
    const baseUrl = getBaseUrl();
    const targetUrl = host.resolveUrl(baseUrl + "/", url);
    const res = await fetchHttp(targetUrl, baseUrl + "/");
    if (!res || !res.ok || !res.body) {
      throw new Error("Failed to load WatchAnimeWorld episode page (HTTP " + (res ? res.status : 0) + ")");
    }

    const html = res.body;
    const finalUrl = res.url || targetUrl;

    // Collect all iframe embed URLs (preferring FirePlayer/Zephyrix/Ravok /video/<hash> embeds)
    const embedUrls = [];
    const seen = {};
    const iframeRe = /<iframe\b[^>]*>/gi;
    let im;
    while ((im = iframeRe.exec(html)) !== null) {
      const tag = im[0];
      const srcM = tag.match(/\b(?:data-src|data-litespeed-src|src)=["']([^"']+)["']/i);
      if (!srcM || !srcM[1]) continue;
      const u = host.resolveUrl(finalUrl, decodeHtml(srcM[1]).trim());
      if (!u || /^about:|^javascript:/i.test(u) || seen[u]) continue;
      seen[u] = true;
      embedUrls.push(u);
    }

    // Also scan raw HTML for any direct /video/<hexhash> player URLs
    const directVideoRe = /https?:\/\/[a-z0-9.-]+\/video\/[a-f0-9]{16,}/gi;
    let dm;
    while ((dm = directVideoRe.exec(html)) !== null) {
      const u = decodeHtml(dm[0]);
      if (!seen[u]) {
        seen[u] = true;
        embedUrls.push(u);
      }
    }

    const fireEmbeds = embedUrls.filter(function (u) {
      return /\/video\/[a-f0-9]{12,}/i.test(u);
    });

    const resolvedList = await Promise.all(
      fireEmbeds.slice(0, 3).map(function (eu) {
        return resolveFirePlayerEmbed(eu, finalUrl).catch(function () { return null; });
      })
    );

    const streams = [];
    const sSeen = {};
    for (let i = 0; i < resolvedList.length; i++) {
      const st = resolvedList[i];
      if (!st || !st.url || sSeen[st.url]) continue;
      sSeen[st.url] = true;
      streams.push(st);
    }

    return { streams: streams };
  }
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = provider;
}
