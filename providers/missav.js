const DEFAULT_BASE_URL = "https://missav.live";
const MIRROR_BASES = [
  "https://missav.live",
  "https://missav123.com"
];
const DEFAULT_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

const CATEGORY_PATHS = {
  "most-viewed": "/en/release?sort=views",
  popular: "/en/release?sort=views",
  saved: "/en/release?sort=saved",
  new: "/en/new",
  latest: "/en/new",
  movies: "/en/new",
  release: "/en/release",
  trending: "/en/today-hot",
  hot: "/en/today-hot",
  "today-hot": "/en/today-hot",
  "weekly-hot": "/en/weekly-hot",
  weekly: "/en/weekly-hot",
  "monthly-hot": "/en/monthly-hot",
  monthly: "/en/monthly-hot",
  "english-subtitle": "/en/english-subtitle",
  "english-sub-most-viewed": "/en/english-subtitle?sort=views",
  sub: "/en/english-subtitle",
  uncensored: "/en/uncensored-leak",
  "uncensored-leak": "/en/uncensored-leak",
  "uncensored-most-viewed": "/en/uncensored-leak?sort=views",
  "uncensored-monthly": "/en/uncensored-leak?sort=monthly_views",
  fc2: "/en/fc2",
  "fc2-most-viewed": "/en/fc2?sort=views"
};

const SEARCH_SHORTCUTS = {
  "most viewed": "most-viewed",
  "most views": "most-viewed",
  "top viewed": "most-viewed",
  "most saved": "saved",
  "today hot": "today-hot",
  "weekly hot": "weekly-hot",
  "monthly hot": "monthly-hot",
  "new releases": "new",
  "new release": "new",
  "uncensored": "uncensored",
  "uncensored leak": "uncensored",
  "uncensored most viewed": "uncensored-most-viewed",
  "uncensored most views": "uncensored-most-viewed",
  "uncensored top": "uncensored-most-viewed",
  "uncensored monthly": "uncensored-monthly",
  "english sub": "english-subtitle",
  "english subtitle": "english-subtitle",
  "english subtitles": "english-subtitle",
  "english sub most viewed": "english-sub-most-viewed",
  "english sub most views": "english-sub-most-viewed",
  "english subtitle most viewed": "english-sub-most-viewed",
  "fc2": "fc2",
  "fc2 most viewed": "fc2-most-viewed"
};

const NON_VIDEO_SLUGS = {
  new: true,
  release: true,
  "today-hot": true,
  "weekly-hot": true,
  "monthly-hot": true,
  "english-subtitle": true,
  "uncensored-leak": true,
  genres: true,
  actresses: true,
  makers: true,
  tags: true,
  series: true,
  search: true,
  dmca: true,
  privacy: true,
  terms: true,
  contact: true,
  login: true,
  register: true,
  vip: true,
  siro: true,
  luxu: true,
  gana: true,
  maan: true,
  scute: true,
  ara: true,
  fc2: true,
  heyzo: true,
  tokyohot: true,
  "1pondo": true,
  caribbeancom: true,
  caribbeancompr: true,
  "10musume": true,
  pacopacomama: true,
  gachinco: true,
  xxxav: true,
  marriedslash: true,
  naughty4610: true,
  naughty0930: true,
  madou: true,
  twav: true,
  furuke: true,
  klive: true,
  clive: true,
  "chinese-subtitle": true,
  vr: true
};

function getOrigin(url) {
  const m = String(url || "").trim().match(/^(https?:\/\/[^\/?#]+)/i);
  return m ? m[1] : DEFAULT_BASE_URL;
}

function getBaseUrl() {
  try {
    if (typeof BASE_URL_OVERRIDE === "string" && BASE_URL_OVERRIDE.trim()) {
      return getOrigin(BASE_URL_OVERRIDE);
    }
  } catch (e) {}
  try {
    if (provider && provider.meta && provider.meta.baseUrl) {
      return getOrigin(provider.meta.baseUrl);
    }
  } catch (e) {}
  return DEFAULT_BASE_URL;
}

function getCandidateBases() {
  const primary = getBaseUrl();
  const list = [primary];
  for (let i = 0; i < MIRROR_BASES.length; i++) {
    if (list.indexOf(MIRROR_BASES[i]) === -1) {
      list.push(MIRROR_BASES[i]);
    }
  }
  return list;
}

function isCloudflareBlock(status, html) {
  const body = String(html || "");
  if (status === 403 || status === 503 || status === 429) return true;
  if (body.length < 18000 && /Just a moment|cf-browser-verification|Attention Required/i.test(body)) {
    return true;
  }
  return false;
}

function toPathWithQuery(urlOrPath) {
  const str = String(urlOrPath || "").trim();
  if (!str) return "/en";
  if (/^https?:\/\//i.test(str)) {
    const m = str.match(/^https?:\/\/[^\/]+(\/[\s\S]*)$/i);
    return m ? m[1] : "/en";
  }
  return str.charAt(0) === "/" ? str : ("/" + str);
}

function appendQueryParam(path, key, value) {
  const sep = String(path).indexOf("?") !== -1 ? "&" : "?";
  return path + sep + encodeURIComponent(key) + "=" + encodeURIComponent(String(value));
}

function toTitleCaseName(q) {
  return String(q || "")
    .trim()
    .split(/\s+/)
    .map(function (w) {
      return w ? (w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()) : "";
    })
    .filter(Boolean)
    .join(" ");
}

async function fetchHttpRaw(url, referer, extraHeaders) {
  const headers = {
    "User-Agent": DEFAULT_UA,
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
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

async function fetchPageWithMirror(pathOrUrl, referer) {
  const relPath = toPathWithQuery(pathOrUrl);
  const candidates = getCandidateBases();

  if (/^https?:\/\//i.test(String(pathOrUrl || ""))) {
    const passedOrigin = getOrigin(pathOrUrl);
    if (passedOrigin && candidates.indexOf(passedOrigin) === -1 && passedOrigin.indexOf("missav.ws") === -1) {
      candidates.unshift(passedOrigin);
    }
  }

  let lastRes = null;
  for (let i = 0; i < candidates.length; i++) {
    const base = candidates[i];
    const targetUrl = base + relPath;
    const ref = referer ? (base + toPathWithQuery(referer)) : (base + "/en");
    const res = await fetchHttpRaw(targetUrl, ref);
    lastRes = res;
    if (res && res.ok && res.body && !isCloudflareBlock(res.status, res.body)) {
      return {
        ok: true,
        baseUrl: getOrigin(res.url || base),
        finalUrl: res.url || targetUrl,
        html: res.body
      };
    }
  }

  return {
    ok: false,
    baseUrl: getBaseUrl(),
    finalUrl: (lastRes && lastRes.url) || (getBaseUrl() + relPath),
    html: (lastRes && lastRes.body) || ""
  };
}

function decodeEntities(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&#x([0-9a-fA-F]+);/g, function (_, hex) {
      try { return String.fromCharCode(parseInt(hex, 16)); } catch (e) { return _; }
    })
    .replace(/&#(\d+);/g, function (_, dec) {
      try { return String.fromCharCode(parseInt(dec, 10)); } catch (e) { return _; }
    })
    .replace(/\s+/g, " ")
    .trim();
}

function stripTags(html) {
  return decodeEntities(String(html || "").replace(/<[^>]+>/g, " "));
}

function normalizeVideoSlug(url) {
  const m = String(url || "").match(/\/(?:dm\d+\/)?en\/([^\/?#]+)/i);
  if (!m || !m[1]) return "";
  return m[1].toLowerCase().trim();
}

function isLikelyVideoSlug(slug) {
  if (!slug || NON_VIDEO_SLUGS[slug]) return false;
  if (slug.indexOf("/") !== -1) return false;
  return /[a-z0-9]+-[a-z0-9]+/i.test(slug) && /\d/.test(slug);
}

function formatCodeFromSlug(slug) {
  const cleaned = String(slug || "")
    .replace(/-uncensored-leak$/i, "")
    .replace(/-english-subtitle$/i, "")
    .replace(/-chinese-subtitle$/i, "");
  return cleaned.toUpperCase();
}

function extractCardsFromHtml(html, baseUrl, extraCastName) {
  const items = [];
  const seen = {};
  const src = String(html || "");
  if (!src) return items;

  const chunks = src.split(/class=["'][^"']*\bthumbnail\b[^"']*["']/i);
  for (let i = 1; i < chunks.length; i++) {
    const block = chunks[i].slice(0, 3200);

    const hrefRegex = /<a[^>]+href=["']([^"']+)["'][^>]*>/gi;
    let videoUrl = "";
    let slug = "";
    let match;
    while ((match = hrefRegex.exec(block)) !== null) {
      const candidate = match[1];
      const s = normalizeVideoSlug(candidate);
      if (isLikelyVideoSlug(s)) {
        slug = s;
        videoUrl = /^https?:\/\//i.test(candidate)
          ? (baseUrl + toPathWithQuery(candidate))
          : host.resolveUrl(baseUrl + "/", candidate);
        break;
      }
    }
    if (!slug || !videoUrl || seen[slug]) continue;
    seen[slug] = true;

    let posterUrl = "";
    let imgAlt = "";
    const imgMatch = block.match(/<img\b[^>]*>/i);
    if (imgMatch) {
      const imgTag = imgMatch[0];
      const dataSrcM = imgTag.match(/\bdata-src=["']([^"']+)["']/i);
      const srcM = imgTag.match(/\bsrc=["']([^"']+)["']/i);
      const altM = imgTag.match(/\balt=["']([^"']*)["']/i);
      if (dataSrcM && dataSrcM[1] && dataSrcM[1].indexOf("data:") !== 0) {
        posterUrl = dataSrcM[1].trim();
      } else if (srcM && srcM[1] && srcM[1].indexOf("data:") !== 0) {
        posterUrl = srcM[1].trim();
      }
      if (altM && altM[1]) {
        imgAlt = decodeEntities(altM[1]);
      }
    }
    if (posterUrl && posterUrl.indexOf("http") !== 0) {
      posterUrl = host.resolveUrl(baseUrl + "/", posterUrl);
    }

    const hdCoverUrl = posterUrl ? posterUrl.replace(/\/cover-t\.jpg/i, "/cover-n.jpg") : "";
    posterUrl = hdCoverUrl || posterUrl;
    const backdropUrl = hdCoverUrl || posterUrl;

    let rawTitle = "";
    const titleLinkM = block.match(/<a[^>]+class=["'][^"']*text-secondary[^"']*["'][^>]*>([\s\S]*?)<\/a>/i);
    if (titleLinkM && titleLinkM[1]) {
      rawTitle = stripTags(titleLinkM[1]);
    }
    if (!rawTitle && imgAlt) {
      rawTitle = imgAlt;
    }

    const code = formatCodeFromSlug(slug);
    let title = rawTitle || code;
    if (code && title.toUpperCase().indexOf(code) === -1) {
      title = code + " — " + title;
    }

    let duration = "";
    const durM = block.match(/<span[^>]*bottom-1\s+right-1[^>]*>([\s\S]*?)<\/span>/i);
    if (durM && durM[1]) {
      const dTxt = stripTags(durM[1]);
      if (/^\d{1,2}:\d{2}(?::\d{2})?$/.test(dTxt)) {
        duration = dTxt;
      }
    }

    const langs = [];
    if (/english-subtitle|eng sub/i.test(slug + " " + block)) langs.push("English Sub");
    if (/uncensored/i.test(slug)) langs.push("Uncensored");
    if (!langs.length) langs.push("Japanese");

    const item = {
      id: slug,
      title: title,
      url: videoUrl,
      posterUrl: posterUrl,
      backdropUrl: backdropUrl || posterUrl,
      type: "MOVIE",
      year: "",
      quality: duration ? ("HD · " + duration) : "HD",
      languages: langs,
      genres: [],
      rating: "",
      synopsis: ""
    };
    if (extraCastName) {
      item.cast = [extraCastName];
    }
    items.push(item);
  }

  return items;
}

function mergeUniqueItems(lists) {
  const merged = [];
  const seen = {};
  for (let i = 0; i < lists.length; i++) {
    const arr = lists[i] || [];
    for (let j = 0; j < arr.length; j++) {
      const it = arr[j];
      if (!it || !it.id || seen[it.id]) continue;
      seen[it.id] = true;
      merged.push(it);
    }
  }
  return merged;
}

function unpackPackerBlock(scriptText) {
  const results = [];
  const src = String(scriptText || "");
  const regex = /\}\('([\s\S]*?)',\s*(\d+),\s*(\d+),\s*'([\s\S]*?)'\.split\('\|'\)/g;
  let m;
  while ((m = regex.exec(src)) !== null) {
    let p = m[1].replace(/\\'/g, "'").replace(/\\\\/g, "\\");
    const a = parseInt(m[2], 10);
    let c = parseInt(m[3], 10);
    const k = m[4].split("|");
    if (!a || a < 2 || a > 62 || !c || c > 2000) continue;

    function toBase(n) {
      return (n < a ? "" : toBase(parseInt(n / a, 10))) +
        ((n = n % a) > 35 ? String.fromCharCode(n + 29) : n.toString(36));
    }

    while (c--) {
      if (k[c]) {
        p = p.replace(new RegExp("\\b" + toBase(c) + "\\b", "g"), k[c]);
      }
    }
    results.push(p);
  }
  return results;
}

function qualityRankFromLabel(label) {
  const m = String(label || "").match(/(\d{3,4})p/i);
  if (m) return parseInt(m[1], 10) * 10;
  if (/auto|master/i.test(String(label || ""))) return 9500;
  return 5000;
}

function inferQualityFromUrl(url) {
  const s = String(url || "");
  const pMatch = s.match(/\/(\d{3,4})p\//i);
  if (pMatch) return pMatch[1] + "p";
  const resMatch = s.match(/\/(\d{3,4})x(\d{3,4})\//i);
  if (resMatch) return resMatch[2] + "p";
  if (/playlist\.m3u8/i.test(s)) return "Auto";
  return "HD";
}

function parseMasterHlsVariants(playlistText, masterUrl) {
  const variants = [];
  const lines = String(playlistText || "").replace(/\r/g, "").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.indexOf("#EXT-X-STREAM-INF:") !== 0) continue;

    let resHeight = 0;
    const resM = line.match(/RESOLUTION=\d+x(\d+)/i);
    if (resM) resHeight = parseInt(resM[1], 10) || 0;

    let nextUri = "";
    for (let j = i + 1; j < lines.length; j++) {
      const candidate = lines[j].trim();
      if (!candidate) continue;
      if (candidate.charAt(0) === "#") continue;
      nextUri = candidate;
      i = j;
      break;
    }
    if (!nextUri) continue;

    const fullUrl = host.resolveUrl(masterUrl, nextUri);
    if (!fullUrl) continue;

    const label = resHeight > 0 ? (resHeight + "p") : inferQualityFromUrl(fullUrl);
    variants.push({
      url: fullUrl,
      label: label,
      rank: resHeight > 0 ? (resHeight * 10) : qualityRankFromLabel(label)
    });
  }
  return variants;
}

function extractMetaFieldLinks(html, labelRegex) {
  const values = [];
  const blockM = String(html || "").match(labelRegex);
  if (!blockM || !blockM[1]) return values;
  const linkRe = /<a[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = linkRe.exec(blockM[1])) !== null) {
    const txt = stripTags(m[1]);
    if (txt && values.indexOf(txt) === -1) values.push(txt);
  }
  return values;
}

const provider = {
  meta: {
    id: "missav",
    name: "MissAV",
    version: "1.1.2",
    baseUrl: DEFAULT_BASE_URL
  },

  async getHome(page) {
    const p = Math.max(1, Number(page) || 1);

    if (p > 1) {
      const res = await fetchPageWithMirror("/en/new?page=" + p, "/en/new");
      if (!res.ok) return { sections: [] };
      const items = extractCardsFromHtml(res.html, res.baseUrl);
      return {
        sections: items.length
          ? [{ title: "New Releases — Page " + p, categoryId: "new", items: items }]
          : []
      };
    }

    const batch1 = [
      { title: "Most Viewed (All Time)", categoryId: "most-viewed", path: "/en/release?sort=views" },
      { title: "Today Hot", categoryId: "today-hot", path: "/en/today-hot" },
      { title: "Weekly Hot", categoryId: "weekly-hot", path: "/en/weekly-hot" },
      { title: "Monthly Hot", categoryId: "monthly-hot", path: "/en/monthly-hot" }
    ];
    const batch2 = [
      { title: "Uncensored · Most Viewed", categoryId: "uncensored-most-viewed", path: "/en/uncensored-leak?sort=views" },
      { title: "Uncensored Leak", categoryId: "uncensored", path: "/en/uncensored-leak" },
      { title: "English Sub · Most Viewed", categoryId: "english-sub-most-viewed", path: "/en/english-subtitle?sort=views" },
      { title: "New Releases", categoryId: "new", path: "/en/new" },
      { title: "FC2", categoryId: "fc2", path: "/en/fc2" }
    ];

    const res1 = await Promise.all(batch1.map(function (s) { return fetchPageWithMirror(s.path, "/en"); }));
    const res2 = await Promise.all(batch2.map(function (s) { return fetchPageWithMirror(s.path, "/en"); }));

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
      const homeRes = await fetchPageWithMirror("/dm265/en", "/en");
      if (homeRes.ok) {
        const fallbackItems = extractCardsFromHtml(homeRes.html, homeRes.baseUrl);
        if (fallbackItems.length) {
          sections.push({
            title: "Featured",
            categoryId: "new",
            items: fallbackItems.slice(0, 24)
          });
        }
      }
    }

    if (!sections.length) {
      throw new Error("Failed to load MissAV catalog (all mirrors blocked or unreachable)");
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
    const res = await fetchPageWithMirror(path, basePath);
    if (!res.ok) return { items: [] };
    return { items: extractCardsFromHtml(res.html, res.baseUrl) };
  },

  async search(query, page) {
    let q = String(query || "")
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/\s+/g, " ")
      .trim();
    if (!q) return { items: [] };
    const p = Math.max(1, Number(page) || 1);

    // 1. Direct category/sort shortcuts (e.g. "most viewed", "uncensored most viewed")
    const lowerQ = q.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(SEARCH_SHORTCUTS, lowerQ)) {
      return await provider.getCategory(SEARCH_SHORTCUTS[lowerQ], p);
    }

    // 2. Check optional "most viewed" / "popular" suffix on a model/keyword query
    let sortByViews = false;
    if (/\s+(?:most\s+(?:viewed|views?)|top\s+(?:viewed|views?)|popular)$/i.test(q)) {
      sortByViews = true;
      q = q.replace(/\s+(?:most\s+(?:viewed|views?)|top\s+(?:viewed|views?)|popular)$/i, "").trim();
      if (!q) return await provider.getCategory("most-viewed", p);
    }

    let searchPath = "/en/search/" + encodeURIComponent(q);
    if (sortByViews) searchPath = appendQueryParam(searchPath, "sort", "views");
    if (p > 1) searchPath = appendQueryParam(searchPath, "page", p);

    // 3. If query looks like a model/actress name (letters only, no digits), also query /en/actresses/<Name>
    const looksLikeModelName = !/\d/.test(q) && /^[a-zA-Z][a-zA-Z\s'-]{2,40}$/.test(q);
    if (looksLikeModelName) {
      const modelName = toTitleCaseName(q);
      let actressPath = "/en/actresses/" + encodeURIComponent(modelName);
      actressPath = appendQueryParam(actressPath, "sort", "views");
      if (p > 1) actressPath = appendQueryParam(actressPath, "page", p);

      const pair = await Promise.all([
        fetchPageWithMirror(actressPath, "/en/actresses"),
        fetchPageWithMirror(searchPath, "/en")
      ]);
      const actressRes = pair[0];
      const searchRes = pair[1];

      const actressItems = (actressRes && actressRes.ok)
        ? extractCardsFromHtml(actressRes.html, actressRes.baseUrl, modelName)
        : [];
      const searchItems = (searchRes && searchRes.ok)
        ? extractCardsFromHtml(searchRes.html, searchRes.baseUrl, actressItems.length ? modelName : "")
        : [];

      // If direct actress URL didn't match (e.g. reversed name order), check actress link inside search HTML
      let discoveredActressItems = [];
      if (!actressItems.length && searchRes && searchRes.ok && searchRes.html) {
        const actLinkM = searchRes.html.match(/href=["']((?:https?:\/\/[^"']+)?\/(?:dm\d+\/)?en\/actresses\/([^"'?#\/]+))["']/i);
        if (actLinkM && actLinkM[1]) {
          let discPath = toPathWithQuery(actLinkM[1]);
          discPath = appendQueryParam(discPath, "sort", "views");
          if (p > 1) discPath = appendQueryParam(discPath, "page", p);
          const discRes = await fetchPageWithMirror(discPath, "/en/actresses");
          if (discRes && discRes.ok) {
            discoveredActressItems = extractCardsFromHtml(discRes.html, discRes.baseUrl, modelName);
          }
        }
      }

      return { items: mergeUniqueItems([actressItems, discoveredActressItems, searchItems]) };
    }

    const res = await fetchPageWithMirror(searchPath, "/en");
    let items = (res && res.ok) ? extractCardsFromHtml(res.html, res.baseUrl) : [];

    // missav.live often returns HTTP 200 with empty search results; fall back to missav.ws
    // so GalxPlay v2.13.0+ Cloudflare WebView popup can solve the 403 challenge and return real results.
    if (!items.length) {
      const wsBase = "https://missav.ws";
      const wsRes = await fetchHttpRaw(wsBase + searchPath, wsBase + "/en");
      if (wsRes && wsRes.ok && wsRes.body) {
        items = extractCardsFromHtml(wsRes.body, getOrigin(wsRes.url || wsBase));
      }
    }
    return { items: items };
  },

  async getDetails(url) {
    const res = await fetchPageWithMirror(url, "/en");
    if (!res.ok || !res.html) {
      throw new Error("Failed to load MissAV video details");
    }

    const html = res.html;
    const slug = normalizeVideoSlug(res.finalUrl || url) || "missav-video";

    const ogTitleM = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)
      || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i);
    const h1M = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const title = (ogTitleM && decodeEntities(ogTitleM[1]))
      || (h1M && stripTags(h1M[1]))
      || formatCodeFromSlug(slug);

    const ogImgM = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)
      || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
    const posterUrl = ogImgM ? ogImgM[1].trim() : "";

    const ogDescM = html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i)
      || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:description["']/i);
    let synopsis = ogDescM ? decodeEntities(ogDescM[1]) : "";
    if (/Best Japan AV|over 100,000 videos/i.test(synopsis)) {
      synopsis = "";
    }

    let year = "";
    const dateM = html.match(/Release date:[\s\S]{0,160}?(\d{4}-\d{2}-\d{2})/i);
    if (dateM && dateM[1]) {
      year = dateM[1].slice(0, 4);
      if (!synopsis) synopsis = "Release Date: " + dateM[1];
    }

    const cast = extractMetaFieldLinks(html, /Actress:[\s\S]{0,800}?(<a[\s\S]*?)<\/div>/i).slice(0, 10);
    const genres = extractMetaFieldLinks(html, /Genre:[\s\S]{0,1200}?(<a[\s\S]*?)<\/div>/i).slice(0, 8);

    const langs = [];
    if (/english-subtitle|English subtitle/i.test(res.finalUrl + " " + title)) langs.push("English Sub");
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
    const res = await fetchPageWithMirror(url, "/en");
    if (!res.ok || !res.html) {
      throw new Error("Failed to load MissAV stream page");
    }

    const html = res.html;
    const pageOrigin = res.baseUrl;
    const streamHeaders = {
      "User-Agent": DEFAULT_UA,
      Referer: pageOrigin + "/",
      Origin: pageOrigin
    };

    const rawM3u8s = [];
    const seenRaw = {};
    function collectUrl(u) {
      const clean = String(u || "").trim();
      if (!clean || clean.indexOf("http") !== 0 || seenRaw[clean]) return;
      seenRaw[clean] = true;
      rawM3u8s.push(clean);
    }

    const unpackedBlocks = unpackPackerBlock(html);
    for (let i = 0; i < unpackedBlocks.length; i++) {
      const block = unpackedBlocks[i];
      const matches = block.match(/https?:\/\/[^'"\s;\\]+\.m3u8[^'"\s;\\]*/gi) || [];
      for (let j = 0; j < matches.length; j++) {
        collectUrl(matches[j]);
      }
    }

    if (!rawM3u8s.length) {
      const directMatches = html.match(/https?:\/\/[^'"\s;\\]+\.m3u8[^'"\s;\\]*/gi) || [];
      for (let i = 0; i < directMatches.length; i++) {
        collectUrl(directMatches[i]);
      }
    }

    if (!rawM3u8s.length) {
      throw new Error("No playable HLS stream found on MissAV page");
    }

    const candidates = [];
    const seenStream = {};
    function addStream(streamUrl, label, rank) {
      if (!streamUrl || seenStream[streamUrl]) return;
      seenStream[streamUrl] = true;
      candidates.push({
        _rank: rank,
        url: streamUrl,
        quality: label + " (HLS)",
        isHls: true,
        headers: streamHeaders,
        audioLanguages: ["Japanese"],
        subtitles: []
      });
    }

    let masterUrl = "";
    for (let i = 0; i < rawM3u8s.length; i++) {
      if (/playlist\.m3u8/i.test(rawM3u8s[i])) {
        masterUrl = rawM3u8s[i];
        break;
      }
    }

    if (masterUrl) {
      const masterRes = await fetchHttpRaw(masterUrl, pageOrigin + "/", {
        Accept: "application/vnd.apple.mpegurl, application/x-mpegURL, */*",
        Origin: pageOrigin
      });
      if (masterRes && masterRes.ok && masterRes.body && masterRes.body.indexOf("#EXTM3U") !== -1) {
        const variants = parseMasterHlsVariants(masterRes.body, masterUrl);
        for (let i = 0; i < variants.length; i++) {
          addStream(variants[i].url, variants[i].label, variants[i].rank);
        }
      }
      addStream(masterUrl, "Auto", 9500);
    }

    for (let i = 0; i < rawM3u8s.length; i++) {
      const u = rawM3u8s[i];
      const lbl = inferQualityFromUrl(u);
      addStream(u, lbl, qualityRankFromLabel(lbl));
    }

    candidates.sort(function (a, b) {
      return b._rank - a._rank;
    });

    const streams = [];
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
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
