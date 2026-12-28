const DEFAULT_BASE_URL = "https://new8.moviesdrive.cyou";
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

function decodeHtml(str) {
  return String(str || "")
    .replace(/&#(\d+);/g, function (_, n) {
      try { return String.fromCodePoint(parseInt(n, 10)); } catch (e) { return ""; }
    })
    .replace(/&#x([0-9a-fA-F]+);/g, function (_, h) {
      try { return String.fromCodePoint(parseInt(h, 16)); } catch (e) { return ""; }
    })
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&ndash;/g, "-")
    .replace(/&mdash;/g, "-")
    .replace(/&nbsp;/g, " ")
    .replace(/&diams;/g, "");
}

function stripTags(html) {
  return decodeHtml(String(html || "").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function stripStylesAndScripts(html) {
  return String(html || "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ");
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

async function fetchJson(url, referer) {
  const res = await fetchHttp(url, referer);
  if (!res || !res.ok || !res.body) return null;
  try {
    return JSON.parse(res.body);
  } catch (e) {
    return null;
  }
}

function extractYear(text) {
  const m = String(text || "").match(/\b((?:19|20)\d{2})\b/);
  return m ? m[1] : "";
}

function extractLanguages(text) {
  const s = String(text || "");
  const langs = [];
  const list = [
    ["Hindi", /\b(hindi|hin)\b/i],
    ["English", /\b(english|eng)\b/i],
    ["Tamil", /\b(tamil|tam)\b/i],
    ["Telugu", /\b(telugu|tel)\b/i],
    ["Bengali", /\b(bengali|bangla)\b/i],
    ["Malayalam", /\b(malayalam)\b/i],
    ["Kannada", /\b(kannada)\b/i],
    ["Korean", /\b(korean|kor)\b/i],
    ["Japanese", /\b(japanese|jap)\b/i],
    ["Dual Audio", /\bdual[\s-]*audio\b/i]
  ];
  for (let i = 0; i < list.length; i++) {
    if (list[i][1].test(s) && langs.indexOf(list[i][0]) === -1) {
      langs.push(list[i][0]);
    }
  }
  return langs.slice(0, 6);
}

function extractQualityBadge(text, fallback) {
  const s = String(text || "").toLowerCase();
  if (s.indexOf("2160p") !== -1 || /\b4k\b/.test(s)) return "4K";
  if (s.indexOf("1080p") !== -1 || /\bfhd\b/.test(s)) return "1080p";
  if (s.indexOf("720p") !== -1) return "720p";
  if (s.indexOf("480p") !== -1) return "480p";
  if (s.indexOf("hdcam") !== -1 || s.indexOf("hdtc") !== -1 || /\bcam\b/.test(s)) return "CAM";
  return fallback || "HD";
}

function isSeriesTitle(text, url) {
  const combined = String(text || "") + " " + String(url || "");
  return /\b(season\s*\d+|s\d{1,2}\b|web[\s-]*series|ep\s*0*\d+|single\s*episode)\b/i.test(combined);
}

function cleanDisplayTitle(rawTitle) {
  let t = decodeHtml(rawTitle || "").replace(/\s+/g, " ").trim();
  t = t.replace(/^(?:4K|FHD|HD|CAM|SD|Download)\s+/i, "");
  const cutPatterns = [
    /\s+\b(?:WEB-?DL|WEBRip|BluRay|HDRip|HDTC|HDCAM|DVDRip|DS4K|HQ-?HDTC|v\d+\s+HQ)\b[\s\S]*$/i,
    /\s+\[[\s\S]*$/,
    /\s+\b(?:480p|720p|1080p|2160p)\b[\s\S]*$/i,
    /\s+\|\s*Full\s*Movie[\s\S]*$/i
  ];
  for (let i = 0; i < cutPatterns.length; i++) {
    const next = t.replace(cutPatterns[i], "").trim();
    if (next.length >= 3) t = next;
  }
  return t.replace(/[\-\|–:]+$/, "").trim() || decodeHtml(rawTitle || "Untitled").trim();
}

function extractPosterFromHtml(html, baseUrl) {
  const tmdb = String(html || "").match(/https?:\/\/image\.tmdb\.org\/t\/p\/[^"'\s<>]+/i);
  if (tmdb) return decodeHtml(tmdb[0]);

  const imgRe = /<img[^>]+src=["']([^"']+)["']/gi;
  let m;
  while ((m = imgRe.exec(html || "")) !== null) {
    const src = decodeHtml(m[1]).trim();
    if (!src || src.indexOf("data:image") === 0) continue;
    const low = src.toLowerCase();
    if (low.indexOf("logo") !== -1 || low.indexOf("log.png") !== -1 || low.indexOf("icon") !== -1 || low.indexOf("t.jpg") !== -1) {
      continue;
    }
    return host.resolveUrl(baseUrl + "/", src);
  }
  return "";
}

function parsePosterCards(html, baseUrl) {
  const items = [];
  const seen = {};
  const anchorRe = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;

  while ((m = anchorRe.exec(html || "")) !== null) {
    const inner = m[2];
    if (inner.indexOf("poster-card") === -1) continue;

    const fullUrl = host.resolveUrl(baseUrl + "/", decodeHtml(m[1]).trim());
    if (!fullUrl || seen[fullUrl]) continue;
    seen[fullUrl] = true;

    const titleMatch = inner.match(/<p[^>]*class=["'][^"']*poster-title[^"']*["'][^>]*>([\s\S]*?)<\/p>/i);
    const altMatch = inner.match(/<img[^>]+alt=["']([^"']+)["']/i);
    const rawTitle = stripTags((titleMatch && titleMatch[1]) || (altMatch && altMatch[1]) || "");
    if (!rawTitle) continue;

    const qualityMatch = inner.match(/<span[^>]*class=["'][^"']*poster-quality[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);
    const badge = stripTags(qualityMatch ? qualityMatch[1] : "");
    const poster = extractPosterFromHtml(inner, baseUrl);
    const series = isSeriesTitle(rawTitle, fullUrl);

    items.push({
      id: fullUrl.replace(/^https?:\/\/[^\/]+/, "").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64),
      title: cleanDisplayTitle(rawTitle),
      url: fullUrl,
      posterUrl: poster,
      backdropUrl: poster,
      type: series ? "SERIES" : "MOVIE",
      year: extractYear(rawTitle),
      quality: extractQualityBadge(rawTitle, badge || "HD"),
      languages: extractLanguages(rawTitle),
      genres: [],
      rating: "",
      synopsis: ""
    });
  }

  return items;
}

function parseMdriveLinksFromDetail(detailHtml, baseUrl) {
  const cleanHtml = stripStylesAndScripts(detailHtml);
  const links = [];
  const seen = {};
  const re = /<a\b[^>]*href=["'](https?:\/\/[^"']*mdrive\.[^"']*\/archive\/\d+\/?[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;

  while ((m = re.exec(cleanHtml)) !== null) {
    const href = decodeHtml(m[1]).trim();
    const label = stripTags(m[2]);
    if (!href || seen[href]) continue;

    const lowLabel = label.toLowerCase();
    if (lowLabel.indexOf("zip") !== -1 || lowLabel.indexOf("pack") !== -1 || lowLabel.indexOf("batch") !== -1 || lowLabel.indexOf("rar") !== -1) continue;

    // Look back slightly in HTML if anchor label lacks quality text
    let ctxLabel = label;
    if (!/(480p|720p|1080p|2160p|4k)/i.test(ctxLabel)) {
      const before = stripTags(cleanHtml.slice(Math.max(0, m.index - 260), m.index));
      const qm = before.match(/((?:4K\s*)?(?:2160p|1080p|720p|480p)[^\n]{0,40})$/i);
      if (qm) ctxLabel = (qm[1] + " " + ctxLabel).trim();
    }

    seen[href] = true;
    links.push({
      url: href,
      label: ctxLabel || "HD",
      isEpisodePack: /single\s*episode|episode/i.test(ctxLabel)
    });
  }

  return links;
}

function qualityScore(label) {
  const s = String(label || "").toLowerCase();
  if (s.indexOf("2160") !== -1 || /\b4k\b/.test(s)) return 400;
  if (s.indexOf("hq") !== -1 && s.indexOf("1080") !== -1) return 320;
  if (s.indexOf("1080") !== -1) return 300;
  if (s.indexOf("720") !== -1) return 200;
  if (s.indexOf("480") !== -1) return 100;
  return 150;
}

function parseEpisodesFromMdriveHtml(mdHtml) {
  const body = stripStylesAndScripts(mdHtml);
  const headingRe = /<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/gi;
  const epMarkers = [];
  let m;

  while ((m = headingRe.exec(body)) !== null) {
    const txt = stripTags(m[1]);
    const epMatch = txt.match(/\b(?:EP|Episode)\s*0*(\d+)\b/i);
    if (!epMatch) continue;
    const epNum = parseInt(epMatch[1], 10);
    if (!epNum || epNum <= 0) continue;
    epMarkers.push({
      epNum: epNum,
      heading: txt,
      start: m.index,
      end: headingRe.lastIndex
    });
  }

  const episodes = [];
  for (let i = 0; i < epMarkers.length; i++) {
    const cur = epMarkers[i];
    const nextStart = i + 1 < epMarkers.length ? epMarkers[i + 1].start : Math.min(body.length, cur.end + 2500);
    const slice = body.slice(cur.end, nextStart);

    const hcLinks = [];
    const gdLinks = [];
    const aRe = /href=["'](https?:\/\/[^"']+)["']/gi;
    let am;
    while ((am = aRe.exec(slice)) !== null) {
      const u = decodeHtml(am[1]).trim();
      const low = u.toLowerCase();
      if (low.indexOf("hubcloud") !== -1 && hcLinks.indexOf(u) === -1) {
        hcLinks.push(u);
      } else if ((low.indexOf("gdflix") !== -1 || low.indexOf("only-apis") !== -1) && gdLinks.indexOf(u) === -1) {
        gdLinks.push(u);
      }
    }

    const sizeMatch = cur.heading.match(/\[([^\]]+(?:MB|GB))\]/i);
    episodes.push({
      epNum: cur.epNum,
      size: sizeMatch ? sizeMatch[1].trim() : "",
      hubcloud: hcLinks,
      gdflix: gdLinks
    });
  }

  return episodes;
}

function extractHostsFromMovieMdrive(mdHtml) {
  const body = stripStylesAndScripts(mdHtml);
  const hcLinks = [];
  const gdLinks = [];
  const aRe = /href=["'](https?:\/\/[^"']+)["']/gi;
  let m;

  while ((m = aRe.exec(body)) !== null) {
    const u = decodeHtml(m[1]).trim();
    const low = u.toLowerCase();
    if (low.indexOf("hubcloud") !== -1 && hcLinks.indexOf(u) === -1) {
      hcLinks.push(u);
    } else if ((low.indexOf("gdflix") !== -1 || low.indexOf("only-apis") !== -1) && gdLinks.indexOf(u) === -1) {
      gdLinks.push(u);
    }
  }

  return { hubcloud: hcLinks, gdflix: gdLinks };
}

function isPlayableDirectCandidate(url, label) {
  const rawUrl = String(url || "").trim();
  const lowUrl = rawUrl.toLowerCase();
  const lowLbl = String(label || "").toLowerCase();
  if (!lowUrl || lowUrl.indexOf("http") !== 0) return false;

  let decodedUrl = lowUrl;
  try {
    decodedUrl = decodeURIComponent(rawUrl).toLowerCase();
  } catch (e) {}

  const hostOnly = getOrigin(rawUrl).toLowerCase();
  const pathOnly = lowUrl.split("?")[0];

  if (/\.(png|jpg|jpeg|webp|gif|css|js|ico|zip|rar|7z|tar|gz|apk|exe|html?|php)$/.test(pathOnly)) {
    return false;
  }
  if (/\.(zip|rar|7z|tar|apk)(?:["'&\s?#;]|$)/.test(decodedUrl)) {
    return false;
  }

  const blockedLabels = [
    "tbox",
    "buzz",
    "pixel",
    "zip",
    "rar",
    "batch",
    "torrent",
    "magnet",
    "watch online",
    "tutorial",
    "telegram",
    "login",
    "vpn",
    "idm",
    "ida"
  ];
  for (let i = 0; i < blockedLabels.length; i++) {
    if (lowLbl.indexOf(blockedLabels[i]) !== -1) return false;
  }

  const blockedHosts = [
    "cloudserver-",
    "fuckingfast.",
    "pixeldrain.",
    "t.me",
    "telegram.",
    "maintenance-now.",
    "moviesdrive",
    "moviedrive",
    "wordpress.org",
    "hubcloud.",
    "play4u.pages.dev",
    "one.one.one.one",
    "tinyurl.com",
    "snvhost.com",
    "google.com",
    "facebook.",
    "twitter."
  ];
  for (let i = 0; i < blockedHosts.length; i++) {
    if (hostOnly.indexOf(blockedHosts[i]) !== -1) return false;
  }

  if (hostOnly.indexOf("r2.cloudflarestorage.com") !== -1 || hostOnly.indexOf(".r2.dev") !== -1) {
    return true;
  }
  if (/\bfsl/i.test(lowLbl)) {
    return true;
  }
  if (/\.(mkv|mp4|m3u8|webm)(\?|$)/.test(lowUrl)) {
    return true;
  }
  return false;
}

async function resolveHubCloud(hcUrl, referer, qualityLabel) {
  const step1 = await fetchHttp(hcUrl, referer);
  if (!step1 || !step1.ok || !step1.body) return [];

  const html1 = step1.body;
  const final1 = step1.url || hcUrl;

  const hcHeaders = html1.match(/<(?:title|h[1-5])[^>]*>[\s\S]*?<\/(?:title|h[1-5])>/gi);
  if (hcHeaders && /\.(zip|rar|7z)(\b|$)/i.test(stripTags(hcHeaders.slice(0, 4).join(" ")))) {
    return [];
  }

  let step2Url = "";
  const directPhp = html1.match(/https?:\/\/[^\s"'<>\\]+(?:hubcloud\.php|gamerxyt\.com|carnewz\.site|cryptoinsights\.site)[^\s"'<>\\]*/i);
  if (directPhp) {
    step2Url = decodeHtml(directPhp[0]);
  } else {
    const dlAnchor = html1.match(/<a\b[^>]*id=["']download["'][^>]*href=["']([^"']+)["']/i)
      || html1.match(/<a\b[^>]*href=["']([^"']+)["'][^>]*id=["']download["']/i);
    if (dlAnchor) {
      step2Url = host.resolveUrl(final1, decodeHtml(dlAnchor[1]).trim());
    }
  }
  if (!step2Url) return [];

  const step2 = await fetchHttp(step2Url, final1);
  if (!step2 || !step2.ok || !step2.body) return [];

  const html2 = step2.body;
  const final2 = step2.url || step2Url;
  const results = [];
  const seen = {};

  const aRe = /<a\b[^>]*href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = aRe.exec(html2)) !== null) {
    const candUrl = decodeHtml(m[1]).trim();
    const candLabel = stripTags(m[2]);
    if (seen[candUrl] || !isPlayableDirectCandidate(candUrl, candLabel)) continue;
    seen[candUrl] = true;

    const isHls = /\.m3u8(\?|$)/i.test(candUrl);
    const serverTag = /fsl/i.test(candLabel) || candUrl.indexOf("r2.cloudflarestorage.com") !== -1
      ? "HubCloud FSL"
      : (candLabel.replace(/^Download\s*/i, "").replace(/[\[\]]/g, "").trim() || "HubCloud Direct");

    const lowCandUrl = candUrl.toLowerCase();
    const isWorkersHost = lowCandUrl.indexOf(".workers.dev") !== -1;
    const isQuotaFreeCdn =
      lowCandUrl.indexOf("r2.cloudflarestorage.com") !== -1 ||
      lowCandUrl.indexOf(".r2.dev") !== -1 ||
      (/\bfsl/i.test(candLabel) && !isWorkersHost);
    const serverBoost = isQuotaFreeCdn ? 300 : (isWorkersHost ? 0 : 120);

    results.push({
      _rank: qualityScore(qualityLabel) + serverBoost,
      url: candUrl,
      quality: qualityLabel + " · " + serverTag,
      isHls: isHls,
      headers: {
        "User-Agent": DEFAULT_UA,
        Referer: final2
      },
      audioLanguages: [],
      subtitles: []
    });
  }

  return results;
}

const CATEGORY_SLUGS = {
  latest: "",
  movies: "",
  bollywood: "/category/bollywood/",
  hollywood: "/category/hollywood/",
  south: "/category/south/",
  "south indian": "/category/south/",
  series: "/category/web/",
  web: "/category/web/",
  "web-series": "/category/web/",
  netflix: "/category/netflix/",
  prime: "/category/amzn-prime-video/",
  "dual-audio": "/category/dual-audio/",
  "hindi-dubbed": "/category/hindi-dubbed/",
  korean: "/category/k-drama/",
  "k-drama": "/category/k-drama/",
  action: "/category/action/",
  romance: "/category/romance/",
  "18": "/category/18/",
  "18+": "/category/18/",
  adult: "/category/18/"
};

const provider = {
  meta: {
    id: "moviesdrive",
    name: "MoviesDrive",
    version: "1.0.3",
    baseUrl: DEFAULT_BASE_URL
  },

  async getHome(page) {
    const baseUrl = getBaseUrl();
    const p = Math.max(1, Number(page) || 1);

    if (p > 1) {
      const res = await fetchHttp(baseUrl + "/page/" + p + "/", baseUrl + "/");
      const items = res && res.ok ? parsePosterCards(res.body, baseUrl) : [];
      return {
        sections: items.length
          ? [{ title: "Latest Releases — Page " + p, categoryId: "latest", items: items }]
          : []
      };
    }

    const targets = [
      { title: "Latest Releases", categoryId: "latest", path: "/" },
      { title: "Bollywood", categoryId: "bollywood", path: "/category/bollywood/" },
      { title: "Hollywood", categoryId: "hollywood", path: "/category/hollywood/" },
      { title: "South Indian", categoryId: "south", path: "/category/south/" },
      { title: "Web Series", categoryId: "series", path: "/category/web/" },
      { title: "Adult 18+", categoryId: "18", path: "/category/18/" }
    ];

    const responses = await Promise.all(
      targets.map(function (t) {
        return fetchHttp(baseUrl + t.path, baseUrl + "/");
      })
    );

    const sections = [];
    for (let i = 0; i < targets.length; i++) {
      const res = responses[i];
      if (!res || !res.ok || !res.body) continue;
      const items = parsePosterCards(res.body, baseUrl);
      if (items.length) {
        sections.push({
          title: targets[i].title,
          categoryId: targets[i].categoryId,
          items: items.slice(0, 20)
        });
      }
    }

    if (!sections.length) {
      throw new Error("Failed to load MoviesDrive home sections");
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
      const items = res && res.ok ? parsePosterCards(res.body, baseUrl) : [];
      return { items: items };
    }

    return await provider.search(categoryId, p);
  },

  async search(query, page) {
    const baseUrl = getBaseUrl();
    const q = String(query || "").trim();
    if (!q) return { items: [] };
    const p = Math.max(1, Number(page) || 1);

    const apiUrl = baseUrl + "/wp-json/wp/v2/posts?" + buildQuery({
      search: q,
      page: p,
      per_page: 20,
      _fields: "id,link,title,content"
    });

    const arr = await fetchJson(apiUrl, baseUrl + "/");
    if (!Array.isArray(arr)) return { items: [] };

    const items = [];
    const seen = {};
    for (let i = 0; i < arr.length; i++) {
      const post = arr[i];
      if (!post || !post.link) continue;
      const postUrl = host.resolveUrl(baseUrl + "/", String(post.link).trim());
      if (!postUrl || seen[postUrl]) continue;
      seen[postUrl] = true;

      const rawTitle = stripTags((post.title && post.title.rendered) || "");
      if (!rawTitle) continue;

      const contentHtml = (post.content && post.content.rendered) || "";
      const poster = extractPosterFromHtml(contentHtml, baseUrl);
      const series = isSeriesTitle(rawTitle, postUrl);

      items.push({
        id: String(post.id || postUrl),
        title: cleanDisplayTitle(rawTitle),
        url: postUrl,
        posterUrl: poster,
        backdropUrl: poster,
        type: series ? "SERIES" : "MOVIE",
        year: extractYear(rawTitle),
        quality: extractQualityBadge(rawTitle, "HD"),
        languages: extractLanguages(rawTitle),
        genres: [],
        rating: "",
        synopsis: ""
      });
    }

    return { items: items };
  },

  async getDetails(url) {
    const baseUrl = getBaseUrl();
    const targetUrl = host.resolveUrl(baseUrl + "/", url).split("?")[0];

    const res = await fetchHttp(targetUrl, baseUrl + "/");
    if (!res || !res.ok || !res.body) {
      throw new Error("Failed to load MoviesDrive page (HTTP " + (res ? res.status : 0) + ")");
    }

    const html = res.body;
    const bodyOnly = html.indexOf("</head>") !== -1 ? html.split("</head>")[1] : html;
    const h1Match = bodyOnly.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const titleTag = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const rawTitle = stripTags((h1Match && h1Match[1]) || (titleTag && titleTag[1]) || "Untitled");

    const poster = extractPosterFromHtml(bodyOnly, baseUrl);
    const ssMatch = bodyOnly.match(/https?:\/\/(?:catimages\.org|imgbb\.|i\.ibb\.co)[^"'\s<>]+\.(?:jpg|jpeg|png|webp)/i);
    const backdrop = ssMatch ? decodeHtml(ssMatch[0]) : poster;

    const cleanText = stripTags(stripStylesAndScripts(bodyOnly));
    const ratingMatch = cleanText.match(/IMDb\s*Rating\s*[:\-–]*\s*([0-9]+(?:\.[0-9]+)?)/i);
    const rating = ratingMatch ? ratingMatch[1] : "";

    let synopsis = "";
    const storyMatch = cleanText.match(/Storyline\s*[:\-–]*\s*([\s\S]{20,420}?)(?:SCREENSHOTS|Screen-Shots|DOWNLOAD\s+LINKS|Watch\s+Online|$)/i);
    if (storyMatch) {
      synopsis = storyMatch[1].replace(/\s+/g, " ").trim();
    }

    const seasonMatch = rawTitle.match(/Season\s*0*(\d+)/i) || targetUrl.match(/season-0*(\d+)/i);
    const seasonNum = seasonMatch ? (parseInt(seasonMatch[1], 10) || 1) : 1;

    const mdriveLinks = parseMdriveLinksFromDetail(bodyOnly, baseUrl);
    const episodeArchives = mdriveLinks.filter(function (l) { return l.isEpisodePack; });
    const isSeries = episodeArchives.length > 0 || isSeriesTitle(rawTitle, targetUrl);

    const episodes = [];
    if (isSeries && episodeArchives.length > 0) {
      // Inspect first Single Episode archive to build the episode list quickly
      const firstMd = await fetchHttp(episodeArchives[0].url, targetUrl);
      if (firstMd && firstMd.ok && firstMd.body) {
        const parsedEps = parseEpisodesFromMdriveHtml(firstMd.body);
        for (let i = 0; i < parsedEps.length; i++) {
          const ep = parsedEps[i];
          episodes.push({
            id: "s" + seasonNum + "e" + ep.epNum,
            season: seasonNum,
            number: ep.epNum,
            title: "Episode " + ep.epNum,
            url: targetUrl + "?" + buildQuery({ md_ep: ep.epNum, md_se: seasonNum }),
            thumbnailUrl: backdrop || poster
          });
        }
      }
    }

    return {
      item: {
        id: targetUrl.replace(/^https?:\/\/[^\/]+/, "").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64),
        title: cleanDisplayTitle(rawTitle),
        url: targetUrl,
        posterUrl: poster,
        backdropUrl: backdrop,
        type: (isSeries && episodes.length > 0) ? "SERIES" : "MOVIE",
        year: extractYear(rawTitle),
        quality: extractQualityBadge(rawTitle, "1080p"),
        languages: extractLanguages(rawTitle),
        genres: [],
        rating: rating,
        synopsis: synopsis
      },
      episodes: episodes
    };
  },

  async getStreams(url) {
    const baseUrl = getBaseUrl();
    const fullTarget = host.resolveUrl(baseUrl + "/", url);
    const detailUrl = fullTarget.split("?")[0];
    const epParam = parseInt(getQueryParam(fullTarget, "md_ep"), 10) || 0;

    const detailRes = await fetchHttp(detailUrl, baseUrl + "/");
    if (!detailRes || !detailRes.ok || !detailRes.body) {
      throw new Error("Failed to load MoviesDrive page for streams");
    }

    const bodyOnly = detailRes.body.indexOf("</head>") !== -1 ? detailRes.body.split("</head>")[1] : detailRes.body;
    const allArchives = parseMdriveLinksFromDetail(bodyOnly, baseUrl);
    if (!allArchives.length) {
      throw new Error("No download/stream archives found on this MoviesDrive page");
    }

    // Pick relevant archives (episode packs for series, normal archives for movies), sorted highest quality first
    let selected = epParam > 0
      ? allArchives.filter(function (a) { return a.isEpisodePack; })
      : allArchives.filter(function (a) { return !a.isEpisodePack; });

    if (!selected.length) selected = allArchives;

    selected.sort(function (a, b) {
      return qualityScore(b.label) - qualityScore(a.label);
    });

    // Limit to top 4 distinct archives to keep stream loading fast
    const topArchives = selected.slice(0, 4);

    const mdPages = await Promise.all(
      topArchives.map(function (arch) {
        return fetchHttp(arch.url, detailUrl).then(function (r) {
          return { arch: arch, res: r };
        });
      })
    );

    const resolveTasks = [];
    for (let i = 0; i < mdPages.length; i++) {
      const item = mdPages[i];
      if (!item.res || !item.res.ok || !item.res.body) continue;

      const archLabel = extractQualityBadge(item.arch.label, item.arch.label.slice(0, 20));
      const sizeInLabel = item.arch.label.match(/\[([^\]]+(?:MB|GB))\]/i);

      if (epParam > 0) {
        const eps = parseEpisodesFromMdriveHtml(item.res.body);
        for (let j = 0; j < eps.length; j++) {
          if (eps[j].epNum === epParam && eps[j].hubcloud.length > 0) {
            const qText = archLabel + (eps[j].size ? (" (" + eps[j].size + ")") : "");
            resolveTasks.push(resolveHubCloud(eps[j].hubcloud[0], item.arch.url, qText));
            break;
          }
        }
      } else {
        const hosts = extractHostsFromMovieMdrive(item.res.body);
        if (hosts.hubcloud.length > 0) {
          const qText = archLabel + (sizeInLabel ? (" (" + sizeInLabel[1] + ")") : "");
          resolveTasks.push(resolveHubCloud(hosts.hubcloud[0], item.arch.url, qText));
        }
      }
    }

    const nested = await Promise.all(resolveTasks);
    const collected = [];
    const seen = {};

    for (let i = 0; i < nested.length; i++) {
      const list = nested[i];
      for (let j = 0; j < list.length; j++) {
        const s = list[j];
        if (!s || !s.url || seen[s.url]) continue;
        seen[s.url] = true;
        collected.push(s);
      }
    }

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
