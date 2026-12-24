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

const ANIKOTO_BASE = "https://anikototv.bz";
const ANIKOTO_ALT = "https://anikototv.to";

function anikotoBaseUrl() {
  return resolveBaseUrlFromMeta(ANIKOTO_BASE);
}

function anikotoRc4(key, input) {
  const s = [];
  for (let i = 0; i < 256; i++) s[i] = i;
  let a = 0;
  for (let n = 0; n < 256; n++) {
    a = (s[n] + a + key.charCodeAt(n % key.length)) % 256;
    const tmp = s[n];
    s[n] = s[a];
    s[a] = tmp;
  }
  let out = "";
  let n2 = 0;
  let a2 = 0;
  for (let r = 0; r < input.length; r++) {
    n2 = (n2 + 1) % 256;
    a2 = (s[n2] + a2) % 256;
    const tmp2 = s[n2];
    s[n2] = s[a2];
    s[a2] = tmp2;
    const k = s[(s[n2] + s[a2]) % 256];
    out += String.fromCharCode(input.charCodeAt(r) ^ k);
  }
  return out;
}

function anikotoBase64Encode(str) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let out = "";
  for (let i = 0; i < str.length; i += 3) {
    const b0 = str.charCodeAt(i) & 0xff;
    const b1 = i + 1 < str.length ? str.charCodeAt(i + 1) & 0xff : NaN;
    const b2 = i + 2 < str.length ? str.charCodeAt(i + 2) & 0xff : NaN;
    out += chars[b0 >> 2];
    out += chars[((b0 & 3) << 4) | (isNaN(b1) ? 0 : (b1 >> 4))];
    out += isNaN(b1) ? "=" : chars[((b1 & 15) << 2) | (isNaN(b2) ? 0 : (b2 >> 6))];
    out += isNaN(b2) ? "=" : chars[b2 & 63];
  }
  return out;
}

function anikotoBase64DecodeBytes(input) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const clean = String(input || "").replace(/-/g, "+").replace(/_/g, "/").replace(/[^A-Za-z0-9+/=]/g, "");
  const bytes = [];
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = chars.indexOf(clean[i]);
    const c1 = chars.indexOf(clean[i + 1]);
    const c2 = clean[i + 2] === "=" ? -1 : chars.indexOf(clean[i + 2]);
    const c3 = clean[i + 3] === "=" ? -1 : chars.indexOf(clean[i + 3]);
    if (c0 < 0 || c1 < 0) break;
    bytes.push(((c0 << 2) | (c1 >> 4)) & 0xff);
    if (c2 >= 0) bytes.push((((c1 & 15) << 4) | (c2 >> 2)) & 0xff);
    if (c3 >= 0) bytes.push((((c2 & 3) << 6) | c3) & 0xff);
  }
  return bytes;
}

function anikotoBase64DecodeLatin1(input) {
  const bytes = anikotoBase64DecodeBytes(input);
  let out = "";
  for (let i = 0; i < bytes.length; i++) out += String.fromCharCode(bytes[i]);
  return out;
}

function anikotoVrf(animeId) {
  return anikotoBase64Encode(anikotoRc4("simple-hash", String(animeId)));
}

function parseAnikotoCards(html, baseUrl) {
  const items = [];
  const seen = {};
  const blocks = extractAllTags(html, "div");
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    if (block.indexOf("/watch/") === -1) continue;
    const hrefMatch = block.match(/href=["']([^"']*\/watch\/[^"']+)["']/i);
    if (!hrefMatch) continue;
    const link = resolveUrl(baseUrl, hrefMatch[1]).replace(/^https?:\/\/(?:www\.)?anikototv\.[a-z]+/i, baseUrl);
    if (seen[link]) continue;
    const imgTag = (block.match(/<img\b[^>]*>/i) || [""])[0];
    const poster = resolveUrl(baseUrl, extractAttr(imgTag, "src") || extractAttr(imgTag, "data-src"));
    const titleMatch = block.match(/class=["'][^"']*(?:name|d-title)[^"']*["'][^>]*>([\s\S]*?)<\/a>/i);
    const title = decodeHtmlText(titleMatch ? titleMatch[1] : extractAttr(imgTag, "alt"));
    if (!title || !link) continue;
    seen[link] = true;
    items.push({
      id: link,
      title: title,
      url: link,
      posterUrl: poster,
      type: "ANIME",
      providerId: "anikoto"
    });
  }
  return items;
}

function parseM3u8Variants(m3u8Text, baseUrl, serverLabel, headers, skipIntervals, subtitles, seenUrls) {
  const out = [];
  const lines = String(m3u8Text || "").split(/\r?\n/);
  const prefix = baseUrl.slice(0, baseUrl.lastIndexOf("/") + 1);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.indexOf("#EXT-X-STREAM-INF") === 0) {
      const resM = line.match(/RESOLUTION=\d+x(\d+)/);
      const q = resM ? resM[1] + "p" : "Auto";
      const next = (lines[i + 1] || "").trim();
      if (!next || next.charAt(0) === "#") continue;
      const full = next.indexOf("http") === 0 ? next : prefix + next;
      if (seenUrls[full]) continue;
      seenUrls[full] = true;
      out.push({
        url: full,
        quality: serverLabel + " · " + q,
        isHls: true,
        headers: headers,
        audioLanguages: [],
        subtitles: subtitles
      });
    }
  }
  return out;
}

const provider = {
  meta: {
    id: "anikoto",
    name: "Anikoto",
    version: "1.0.0",
    baseUrl: ANIKOTO_BASE
  },

  getCatalog: function () {
    return [
      { id: "popular", title: "Popular", path: "/most-viewed" },
      { id: "updated", title: "Recently Updated", path: "/latest-updated" },
      { id: "new", title: "New Releases", path: "/new-release" },
      { id: "movies", title: "Anime Movies", path: "/type/movie" },
      { id: "ongoing", title: "Ongoing", path: "/status/currently-airing" },
      { id: "completed", title: "Completed", path: "/status/finished-airing" }
    ];
  },

  getHome: function (params) {
    const base = anikotoBaseUrl();
    const page = toInt(params && params.page, 1);
    const path = (params && params.path) || "/most-viewed";
    const sep = path.indexOf("?") === -1 ? "?" : "&";
    const url = base + path + sep + "page=" + page;
    const res = httpGetText(url, { Referer: base + "/" });
    return { items: parseAnikotoCards(res.text, base) };
  },

  search: function (params) {
    const base = anikotoBaseUrl();
    const q = encodeURIComponent((params && params.query) || "");
    const page = toInt(params && params.page, 1);
    if (!q) return { items: [] };
    const url = base + "/filter?keyword=" + q + "&page=" + page;
    const res = httpGetText(url, { Referer: base + "/" });
    return { items: parseAnikotoCards(res.text, base) };
  },

  getDetails: function (params) {
    const base = anikotoBaseUrl();
    let watchUrl = resolveUrl(base, (params && params.url) || (params && params.id) || "");
    watchUrl = watchUrl.replace(/^https?:\/\/(?:www\.)?anikototv\.[a-z]+/i, base);
    if (watchUrl.indexOf("/ep-") === -1) {
      watchUrl = stripTrailingSlash(watchUrl) + "/ep-1";
    }
    const slugMatch = watchUrl.match(/\/watch\/([^/?#]+)/);
    const slug = slugMatch ? slugMatch[1] : stripTrailingSlash(watchUrl).split("/").pop() || "";

    const pageRes = httpGetText(watchUrl, { Referer: base + "/" });
    const html = pageRes.text;

    const titleMatch = html.match(/<h1[^>]*class=["'][^"']*title[^"']*["'][^>]*>([\s\S]*?)<\/h1>/i) || html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const title = decodeHtmlText(titleMatch ? titleMatch[1] : slug) || slug;
    const synMatch = html.match(/<div[^>]*class=["'][^"']*synopsis[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
    const synopsis = decodeHtmlText(synMatch ? synMatch[1] : "");
    const posterMatch = html.match(/<img[^>]+src=["']([^"']+)["'][^>]*>/i);
    const posterUrl = resolveUrl(base, posterMatch ? posterMatch[1] : "");

    const idMatch = html.match(/data-id=["']([^"']+)["']/i);
    const animeId = idMatch ? idMatch[1] : "";
    const episodes = [];

    if (animeId) {
      const vrf = encodeURIComponent(anikotoVrf(animeId));
      const origins = [base, base === ANIKOTO_BASE ? ANIKOTO_ALT : ANIKOTO_BASE];
      for (let oi = 0; oi < origins.length; oi++) {
        const origin = origins[oi];
        try {
          const epRes = httpGetText(
            origin + "/ajax/episode/list/" + animeId + "?vrf=" + vrf + "&style=default",
            {
              "X-Requested-With": "XMLHttpRequest",
              "Referer": origin + "/watch/" + slug + "/ep-1"
            },
            10000
          );
          const epJson = parseJsonSafe(epRes.text);
          if (!epJson || epJson.status !== 200 || !epJson.result) continue;
          const matches = epJson.result.match(/<a\b[^>]*data-num=["']([^"']+)["'][^>]*>/gi) || [];
          for (let i = 0; i < matches.length; i++) {
            const tag = matches[i];
            const num = extractAttr(tag, "data-num");
            if (!num) continue;
            const dataIds = extractAttr(tag, "data-ids");
            const epTitle = extractAttr(tag, "title") || ("Episode " + num);
            episodes.push({
              id: slug + ":ep:" + num,
              title: epTitle,
              season: 1,
              number: toInt(num, i + 1),
              url: JSON.stringify({
                slug: slug,
                epNum: num,
                dataIds: dataIds,
                origin: origin
              })
            });
          }
          if (episodes.length > 0) break;
        } catch (e) {}
      }
    }

    if (episodes.length === 0) {
      episodes.push({
        id: slug + ":ep:1",
        title: "Episode 1",
        season: 1,
        number: 1,
        url: JSON.stringify({ slug: slug, epNum: "1", dataIds: "", origin: base })
      });
    }

    return {
      item: {
        id: watchUrl,
        title: title,
        url: watchUrl,
        posterUrl: posterUrl,
        synopsis: synopsis,
        type: "SERIES",
        providerId: "anikoto"
      },
      episodes: episodes
    };
  },

  getStreams: function (params) {
    const rawLink = (params && params.url) || "";
    const payload = parseJsonSafe(rawLink) || { slug: rawLink, epNum: "1", dataIds: "", origin: anikotoBaseUrl() };
    let slug = payload.slug || "";
    let epNum = String(payload.epNum || "1");
    let dataIds = String(payload.dataIds || "");
    let origin = payload.origin || anikotoBaseUrl();

    if (!slug) return { streams: [] };

    if (!dataIds) {
      const detail = httpGetText(origin + "/watch/" + slug + "/ep-" + epNum, { Referer: origin + "/" });
      const idMatch = detail.text.match(/data-id=["']([^"']+)["']/i);
      if (idMatch && idMatch[1]) {
        const vrf = encodeURIComponent(anikotoVrf(idMatch[1]));
        const epRes = httpGetText(
          origin + "/ajax/episode/list/" + idMatch[1] + "?vrf=" + vrf + "&style=default",
          { "X-Requested-With": "XMLHttpRequest", "Referer": origin + "/watch/" + slug + "/ep-" + epNum },
          10000
        );
        const epJson = parseJsonSafe(epRes.text);
        if (epJson && epJson.result) {
          const epTagM = epJson.result.match(new RegExp("<a\\b[^>]*data-num=[\"']" + epNum + "[\"'][^>]*>", "i"));
          if (epTagM) dataIds = extractAttr(epTagM[0], "data-ids");
        }
      }
    }
    if (!dataIds) return { streams: [] };

    const srvRes = httpGetText(
      origin + "/ajax/server/list?servers=" + encodeURIComponent(dataIds),
      { "X-Requested-With": "XMLHttpRequest", "Referer": origin + "/watch/" + slug + "/ep-" + epNum },
      10000
    );
    const srvJson = parseJsonSafe(srvRes.text);
    if (!srvJson || srvJson.status !== 200 || !srvJson.result) return { streams: [] };

    const tasks = [];
    const seenIds = {};
    const nodeMatches = srvJson.result.match(/<[^>]+data-(?:link-id|id)=["'][^"']+["'][^>]*>[\s\S]*?<\/[^>]+>/gi) || [];
    for (let i = 0; i < nodeMatches.length; i++) {
      const node = nodeMatches[i];
      const linkId = extractAttr(node, "data-link-id") || extractAttr(node, "data-id");
      if (!linkId || seenIds[linkId]) continue;
      seenIds[linkId] = true;
      const name = decodeHtmlText(node) || "Server";
      const typeM = node.match(/data-type=["']([^"']+)["']/i);
      tasks.push({ linkId: linkId, name: name, audioType: (typeM ? typeM[1] : "sub").toUpperCase() });
    }

    const streams = [];
    const seenUrls = {};

    for (let i = 0; i < tasks.length; i++) {
      const t = tasks[i];
      try {
        const getRes = httpGetText(
          origin + "/ajax/server?get=" + encodeURIComponent(t.linkId),
          { "X-Requested-With": "XMLHttpRequest", "Referer": origin + "/watch/" + slug + "/ep-" + epNum },
          8000
        );
        const getJson = parseJsonSafe(getRes.text);
        const iframeUrl = getJson && getJson.result ? getJson.result.url : "";
        if (!iframeUrl) continue;

        const hashIdx = iframeUrl.indexOf("#");
        if (hashIdx !== -1) {
          const decoded = anikotoBase64DecodeLatin1(iframeUrl.slice(hashIdx + 1));
          if (decoded && decoded.indexOf("http") === 0) {
            const hdrs = { Referer: "https://vibeplayer.site/", Origin: "https://vibeplayer.site", "User-Agent": DEFAULT_UA };
            const label = "Anikoto · " + t.name + " (" + t.audioType + ")";
            if (!seenUrls[decoded]) {
              seenUrls[decoded] = true;
              streams.push({ url: decoded, quality: label + " · Auto", isHls: true, headers: hdrs, audioLanguages: [], subtitles: [] });
            }
            try {
              const m3u8 = httpGetText(decoded, hdrs, 6000);
              const vars = parseM3u8Variants(m3u8.text, decoded, label, hdrs, null, [], seenUrls);
              for (let k = 0; k < vars.length; k++) streams.push(vars[k]);
            } catch (e) {}
          }
        }
      } catch (e) {}
    }

    return { streams: streams };
  }
};
