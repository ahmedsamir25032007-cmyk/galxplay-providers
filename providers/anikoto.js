const DEFAULT_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

function stripTrailingSlash(url) {
  return String(url || "").trim().replace(/\/+$/, "");
}

function getOrigin(url) {
  const m = String(url || "").match(/^(https?:\/\/[^\/?#]+)/i);
  return m ? m[1] : "";
}

function resolveAbsUrl(baseUrl, href) {
  const raw = String(href || "").trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.indexOf("//") === 0) return "https:" + raw;
  try {
    if (typeof host !== "undefined" && host && typeof host.resolveUrl === "function") {
      return host.resolveUrl(stripTrailingSlash(baseUrl) + "/", raw);
    }
  } catch (e) {}
  const origin = getOrigin(baseUrl) || stripTrailingSlash(baseUrl);
  return raw.charAt(0) === "/" ? origin + raw : origin + "/" + raw;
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
    if (k === key) {
      const val = eq === -1 ? "" : parts[i].slice(eq + 1);
      try {
        return decodeURIComponent(val.replace(/\+/g, " "));
      } catch (e) {
        return val;
      }
    }
  }
  return "";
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

function decodeHtml(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&#8217;/g, "'")
    .replace(/&#8211;/g, "-")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");
}

function stripTags(html) {
  return decodeHtml(
    String(html || "")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
  ).replace(/\s+/g, " ").trim();
}

function extractAttr(tag, attrName) {
  const re = new RegExp("\\b" + attrName + "\\s*=\\s*([\"'])([\\s\\S]*?)\\1", "i");
  const m = String(tag || "").match(re);
  return m ? decodeHtml(m[2]).trim() : "";
}

function splitByClassMarker(html, tagName, classToken, maxSlice) {
  const re = new RegExp("<" + tagName + "\\b[^>]*class=[\"'][^\"']*\\b" + classToken + "\\b[^\"']*[\"'][^>]*>", "gi");
  const indices = [];
  let m;
  const src = String(html || "");
  while ((m = re.exec(src)) !== null) {
    indices.push(m.index);
  }
  const limit = maxSlice || 6000;
  const chunks = [];
  for (let i = 0; i < indices.length; i++) {
    const start = indices[i];
    const end = i + 1 < indices.length ? Math.min(indices[i + 1], start + limit) : Math.min(src.length, start + limit);
    chunks.push(src.slice(start, end));
  }
  return chunks;
}

function makeItemId(url) {
  return String(url || "").replace(/^https?:\/\/[^\/]+/, "").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64) || "item";
}

function normalizeBaseKey(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[\(\[][^\)\]]*[\)\]]/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function parseAnimeSeasonInfo(rawTitle) {
  let clean = String(rawTitle || "").replace(/\s+/g, " ").trim();
  clean = clean.replace(/\s*\((?:tv|sub|dub|uncensored|censored)\)\s*$/i, "").trim();

  const isPv = /\b(?:pv|teaser|trailer)\b\s*$/i.test(clean);
  const isExtra = isPv || /\b(?:specials?|ova|ona|recap|picture drama|mini anime)\b/i.test(clean);

  const partM = clean.match(/\b(?:part|cour)\s*(\d{1,2})\b/i);
  const part = partM ? toInt(partM[1], 1) : 1;

  let season = 1;
  let explicit = false;
  let baseTitle = clean;

  const patterns = [
    /^(.+?)\s*[:\-–]?\s*\bseason\s*(\d{1,2})\b(?:[\s:\-–].*)?$/i,
    /^(.+?)\s*[:\-–]?\s*\b(\d{1,2})(?:st|nd|rd|th)\s+season\b(?:[\s:\-–].*)?$/i,
    /^(.+?)\s*[:\-–]?\s*\bS(\d{1,2})\b(?:[\s:\-–].*)?$/i
  ];

  for (let i = 0; i < patterns.length; i++) {
    const m = clean.match(patterns[i]);
    if (m && m[1] && m[2]) {
      const candidateBase = m[1].replace(/[\s:\-–]+$/, "").trim();
      const sNum = toInt(m[2], 1);
      if (candidateBase.length >= 2 && sNum >= 1 && sNum <= 30) {
        baseTitle = candidateBase;
        season = sNum;
        explicit = true;
        break;
      }
    }
  }

  if (!explicit) {
    const partOnly = clean.match(/^(.+?)\s*[:\-–]?\s*\b(?:part|cour)\s*(\d{1,2})\b$/i);
    if (partOnly && partOnly[1] && partOnly[1].trim().length >= 2) {
      baseTitle = partOnly[1].replace(/[\s:\-–]+$/, "").trim();
    }
  }

  return {
    cleanBaseTitle: baseTitle || clean,
    baseKey: normalizeBaseKey(baseTitle || clean),
    season: season,
    part: part,
    explicit: explicit,
    isPv: isPv,
    isExtra: isExtra
  };
}

function dedupeAnimeSeriesCards(items) {
  const out = [];
  const seriesGroups = {};

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (!it || !it.title) continue;
    const info = parseAnimeSeasonInfo(it.title);
    if (info.isPv) continue;

    if (it.type !== "SERIES" || info.isExtra || !info.baseKey) {
      out.push(it);
      continue;
    }

    const existing = seriesGroups[info.baseKey];
    if (!existing) {
      const card = Object.assign({}, it, { title: info.cleanBaseTitle });
      seriesGroups[info.baseKey] = {
        index: out.length,
        season: info.season,
        part: info.part,
        explicit: info.explicit
      };
      out.push(card);
    } else {
      const isBetter =
        info.season < existing.season ||
        (info.season === existing.season && info.part < existing.part) ||
        (info.season === existing.season && info.part === existing.part && !info.explicit && existing.explicit);
      if (isBetter) {
        out[existing.index] = Object.assign({}, it, { title: info.cleanBaseTitle });
        existing.season = info.season;
        existing.part = info.part;
        existing.explicit = info.explicit;
      }
    }
  }

  return out;
}

function b64EncodeLatin1(str) {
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

function b64DecodeBytes(input) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const clean = String(input || "").replace(/-/g, "+").replace(/_/g, "/").replace(/[^A-Za-z0-9+/=]/g, "");
  const bytes = [];
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = chars.indexOf(clean[i]);
    const c1 = chars.indexOf(clean[i + 1]);
    const c2 = clean[i + 2] === "=" || i + 2 >= clean.length ? -1 : chars.indexOf(clean[i + 2]);
    const c3 = clean[i + 3] === "=" || i + 3 >= clean.length ? -1 : chars.indexOf(clean[i + 3]);
    if (c0 < 0 || c1 < 0) break;
    bytes.push(((c0 << 2) | (c1 >> 4)) & 0xff);
    if (c2 >= 0) bytes.push((((c1 & 15) << 4) | (c2 >> 2)) & 0xff);
    if (c3 >= 0) bytes.push((((c2 & 3) << 6) | c3) & 0xff);
  }
  return new Uint8Array(bytes);
}

function bytesToUtf8(bytes) {
  let out = "";
  let i = 0;
  while (i < bytes.length) {
    const b0 = bytes[i++];
    if (b0 < 0x80) {
      out += String.fromCharCode(b0);
    } else if ((b0 & 0xe0) === 0xc0 && i < bytes.length) {
      const b1 = bytes[i++];
      out += String.fromCharCode(((b0 & 0x1f) << 6) | (b1 & 0x3f));
    } else if ((b0 & 0xf0) === 0xe0 && i + 1 < bytes.length) {
      const b1 = bytes[i++];
      const b2 = bytes[i++];
      out += String.fromCharCode(((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f));
    } else if ((b0 & 0xf8) === 0xf0 && i + 2 < bytes.length) {
      const b1 = bytes[i++];
      const b2 = bytes[i++];
      const b3 = bytes[i++];
      const cp = (((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f)) - 0x10000;
      out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
    }
  }
  return out;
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

async function fetchHttp(url, referer, extraHeaders) {
  const headers = {
    "User-Agent": DEFAULT_UA,
    "Accept": "text/html,application/json,*/*",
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
  const parsed = parseJsonSafe(raw);
  return parsed || { status: 0, ok: false, url: url, body: "", headers: {} };
}

async function postHttp(url, body, referer, extraHeaders) {
  if (typeof host === "undefined" || !host || typeof host.httpPost !== "function") {
    return { status: 0, ok: false, url: url, body: "", headers: {} };
  }
  const headers = {
    "User-Agent": DEFAULT_UA,
    "Accept": "*/*",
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
  const raw = await host.httpPost(url, body == null ? "" : String(body), JSON.stringify(headers));
  const parsed = parseJsonSafe(raw);
  return parsed || { status: 0, ok: false, url: url, body: "", headers: {} };
}

const DEFAULT_BASE_URL = "https://anikototv.bz";
const ALT_BASE_URL = "https://anikototv.to";

const CATEGORY_PATHS = {
  popular: "/most-viewed",
  updated: "/latest-updated",
  new: "/new-release",
  movies: "/type/movie",
  ongoing: "/status/currently-airing",
  completed: "/status/finished-airing"
};

function getBaseUrl() {
  return resolveBaseUrlFromMeta(DEFAULT_BASE_URL);
}

function canonicalAnikotoUrl(href, baseUrl) {
  const abs = resolveAbsUrl(baseUrl, href);
  return abs.replace(/^https?:\/\/(?:www\.)?anikototv\.[a-z]+/i, baseUrl);
}

function rc4(key, input) {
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

function encodeVrf(animeId) {
  return b64EncodeLatin1(rc4("simple-hash", String(animeId)));
}

const AES_SBOX = [
  0x63,0x7c,0x77,0x7b,0xf2,0x6b,0x6f,0xc5,0x30,0x01,0x67,0x2b,0xfe,0xd7,0xab,0x76,
  0xca,0x82,0xc9,0x7d,0xfa,0x59,0x47,0xf0,0xad,0xd4,0xa2,0xaf,0x9c,0xa4,0x72,0xc0,
  0xb7,0xfd,0x93,0x26,0x36,0x3f,0xf7,0xcc,0x34,0xa5,0xe5,0xf1,0x71,0xd8,0x31,0x15,
  0x04,0xc7,0x23,0xc3,0x18,0x96,0x05,0x9a,0x07,0x12,0x80,0xe2,0xeb,0x27,0xb2,0x75,
  0x09,0x83,0x2c,0x1a,0x1b,0x6e,0x5a,0xa0,0x52,0x3b,0xd6,0xb3,0x29,0xe3,0x2f,0x84,
  0x53,0xd1,0x00,0xed,0x20,0xfc,0xb1,0x5b,0x6a,0xcb,0xbe,0x39,0x4a,0x4c,0x58,0xcf,
  0xd0,0xef,0xaa,0xfb,0x43,0x4d,0x33,0x85,0x45,0xf9,0x02,0x7f,0x50,0x3c,0x9f,0xa8,
  0x51,0xa3,0x40,0x8f,0x92,0x9d,0x38,0xf5,0xbc,0xb6,0xda,0x21,0x10,0xff,0xf3,0xd2,
  0xcd,0x0c,0x13,0xec,0x5f,0x97,0x44,0x17,0xc4,0xa7,0x7e,0x3d,0x64,0x5d,0x19,0x73,
  0x60,0x81,0x4f,0xdc,0x22,0x2a,0x90,0x88,0x46,0xee,0xb8,0x14,0xde,0x5e,0x0b,0xdb,
  0xe0,0x32,0x3a,0x0a,0x49,0x06,0x24,0x5c,0xc2,0xd3,0xac,0x62,0x91,0x95,0xe4,0x79,
  0xe7,0xc8,0x37,0x6d,0x8d,0xd5,0x4e,0xa9,0x6c,0x56,0xf4,0xea,0x65,0x7a,0xae,0x08,
  0xba,0x78,0x25,0x2e,0x1c,0xa6,0xb4,0xc6,0xe8,0xdd,0x74,0x1f,0x4b,0xbd,0x8b,0x8a,
  0x70,0x3e,0xb5,0x66,0x48,0x03,0xf6,0x0e,0x61,0x35,0x57,0xb9,0x86,0xc1,0x1d,0x9e,
  0xe1,0xf8,0x98,0x11,0x69,0xd9,0x8e,0x94,0x9b,0x1e,0x87,0xe9,0xce,0x55,0x28,0xdf,
  0x8c,0xa1,0x89,0x0d,0xbf,0xe6,0x42,0x68,0x41,0x99,0x2d,0x0f,0xb0,0x54,0xbb,0x16
];
const AES_INV_SBOX = new Uint8Array(256);
for (let i = 0; i < 256; i++) AES_INV_SBOX[AES_SBOX[i]] = i;
const AES_RCON = [0x00, 0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36];

function aesKeyExpansion(keyBytes) {
  const w = new Uint32Array(60);
  for (let i = 0; i < 8; i++) {
    w[i] = ((keyBytes[4 * i] << 24) | (keyBytes[4 * i + 1] << 16) | (keyBytes[4 * i + 2] << 8) | keyBytes[4 * i + 3]) >>> 0;
  }
  for (let i = 8; i < 60; i++) {
    let temp = w[i - 1];
    if (i % 8 === 0) {
      temp = ((temp << 8) | (temp >>> 24)) >>> 0;
      temp = (
        (AES_SBOX[(temp >>> 24) & 0xff] << 24) |
        (AES_SBOX[(temp >>> 16) & 0xff] << 16) |
        (AES_SBOX[(temp >>> 8) & 0xff] << 8) |
        AES_SBOX[temp & 0xff]
      ) >>> 0;
      temp = (temp ^ (AES_RCON[i / 8] << 24)) >>> 0;
    } else if (i % 8 === 4) {
      temp = (
        (AES_SBOX[(temp >>> 24) & 0xff] << 24) |
        (AES_SBOX[(temp >>> 16) & 0xff] << 16) |
        (AES_SBOX[(temp >>> 8) & 0xff] << 8) |
        AES_SBOX[temp & 0xff]
      ) >>> 0;
    }
    w[i] = (w[i - 8] ^ temp) >>> 0;
  }
  return w;
}

function aesMul(a, b) {
  let p = 0;
  for (let i = 0; i < 8; i++) {
    if (b & 1) p ^= a;
    const hi = a & 0x80;
    a = (a << 1) & 0xff;
    if (hi) a ^= 0x1b;
    b >>= 1;
  }
  return p;
}

function aesInvMixColumns(s) {
  for (let c = 0; c < 4; c++) {
    const i = c * 4;
    const a = s[i], b = s[i + 1], d = s[i + 2], e = s[i + 3];
    s[i] = aesMul(0x0e, a) ^ aesMul(0x0b, b) ^ aesMul(0x0d, d) ^ aesMul(0x09, e);
    s[i + 1] = aesMul(0x09, a) ^ aesMul(0x0e, b) ^ aesMul(0x0b, d) ^ aesMul(0x0d, e);
    s[i + 2] = aesMul(0x0d, a) ^ aesMul(0x09, b) ^ aesMul(0x0e, d) ^ aesMul(0x0b, e);
    s[i + 3] = aesMul(0x0b, a) ^ aesMul(0x0d, b) ^ aesMul(0x09, d) ^ aesMul(0x0e, e);
  }
}

function aesDecryptBlock(block, w) {
  const state = new Uint8Array(16);
  for (let i = 0; i < 16; i++) state[i] = block[i];
  const Nr = 14;
  for (let c = 0; c < 4; c++) {
    const rk = w[Nr * 4 + c];
    state[c * 4] ^= (rk >>> 24) & 0xff;
    state[c * 4 + 1] ^= (rk >>> 16) & 0xff;
    state[c * 4 + 2] ^= (rk >>> 8) & 0xff;
    state[c * 4 + 3] ^= rk & 0xff;
  }
  for (let round = Nr - 1; round >= 1; round--) {
    let t = state[13]; state[13] = state[9]; state[9] = state[5]; state[5] = state[1]; state[1] = t;
    t = state[2]; state[2] = state[10]; state[10] = t;
    t = state[6]; state[6] = state[14]; state[14] = t;
    t = state[3]; state[3] = state[7]; state[7] = state[11]; state[11] = state[15]; state[15] = t;
    for (let i = 0; i < 16; i++) state[i] = AES_INV_SBOX[state[i]];
    for (let c = 0; c < 4; c++) {
      const rk = w[round * 4 + c];
      state[c * 4] ^= (rk >>> 24) & 0xff;
      state[c * 4 + 1] ^= (rk >>> 16) & 0xff;
      state[c * 4 + 2] ^= (rk >>> 8) & 0xff;
      state[c * 4 + 3] ^= rk & 0xff;
    }
    aesInvMixColumns(state);
  }
  let t = state[13]; state[13] = state[9]; state[9] = state[5]; state[5] = state[1]; state[1] = t;
  t = state[2]; state[2] = state[10]; state[10] = t;
  t = state[6]; state[6] = state[14]; state[14] = t;
  t = state[3]; state[3] = state[7]; state[7] = state[11]; state[11] = state[15]; state[15] = t;
  for (let i = 0; i < 16; i++) state[i] = AES_INV_SBOX[state[i]];
  for (let c = 0; c < 4; c++) {
    const rk = w[c];
    state[c * 4] ^= (rk >>> 24) & 0xff;
    state[c * 4 + 1] ^= (rk >>> 16) & 0xff;
    state[c * 4 + 2] ^= (rk >>> 8) & 0xff;
    state[c * 4 + 3] ^= rk & 0xff;
  }
  return state;
}

function decryptMegaPlay(encStr) {
  if (!encStr || typeof encStr !== "string") return "";
  try {
    const keyStr = "i?LMTAx0Q6,:}50U";
    const ivStr = "W0;27ToaUpl_P%'c";
    const keyBytes = new Uint8Array(32);
    const ivBytes = new Uint8Array(16);
    for (let i = 0; i < keyStr.length && i < 32; i++) keyBytes[i] = keyStr.charCodeAt(i);
    for (let i = 0; i < ivStr.length && i < 16; i++) ivBytes[i] = ivStr.charCodeAt(i);
    const cipherBytes = b64DecodeBytes(encStr);
    if (!cipherBytes.length || cipherBytes.length % 16 !== 0) return "";
    const w = aesKeyExpansion(keyBytes);
    const out = new Uint8Array(cipherBytes.length);
    let prev = ivBytes;
    for (let offset = 0; offset < cipherBytes.length; offset += 16) {
      const block = cipherBytes.subarray(offset, offset + 16);
      const dec = aesDecryptBlock(block, w);
      for (let i = 0; i < 16; i++) out[offset + i] = dec[i] ^ prev[i];
      prev = block;
    }
    const pad = out[out.length - 1];
    const trimmed = pad > 0 && pad <= 16 ? out.subarray(0, out.length - pad) : out;
    return bytesToUtf8(trimmed);
  } catch (e) {
    return "";
  }
}

function parseAnikotoCards(html, baseUrl) {
  const chunks = splitByClassMarker(html, "div", "item", 4500);
  const items = [];
  const seen = {};

  for (let i = 0; i < chunks.length; i++) {
    const block = chunks[i];
    if (block.indexOf("/watch/") === -1) continue;

    const hrefM = block.match(/<a\b[^>]*href=["']([^"']*\/watch\/[^"']+)["'][^>]*>/i);
    if (!hrefM) continue;
    const link = canonicalAnikotoUrl(hrefM[1], baseUrl);
    if (!link || seen[link]) continue;

    const imgM = block.match(/<img\b[^>]*>/i);
    const imgTag = imgM ? imgM[0] : "";
    const poster = resolveAbsUrl(baseUrl, extractAttr(imgTag, "src") || extractAttr(imgTag, "data-src"));

    const titleA = block.match(/<a\b[^>]*class=["'][^"']*(?:name|d-title)[^"']*["'][^>]*>([\s\S]*?)<\/a>/i);
    let title = titleA ? stripTags(titleA[1]) : "";
    if (!title && titleA) title = extractAttr(titleA[0], "data-jp");
    if (!title) title = extractAttr(imgTag, "alt");
    if (!title) continue;

    const langs = [];
    if (/class=["'][^"']*\bsub\b/i.test(block)) langs.push("Japanese");
    if (/class=["'][^"']*\bdub\b/i.test(block)) langs.push("English");
    const isMovie = /\bmovie\b/i.test(block.slice(0, 1800));

    seen[link] = true;
    items.push({
      id: makeItemId(link),
      title: title,
      url: link,
      posterUrl: poster,
      backdropUrl: poster,
      type: isMovie ? "MOVIE" : "SERIES",
      year: "",
      quality: "HD",
      languages: langs,
      genres: [],
      rating: "",
      synopsis: ""
    });
  }

  return items;
}

async function fetchAnikotoSeasonData(watchUrlRaw, baseUrl, seasonNum) {
  let watchUrl = canonicalAnikotoUrl(watchUrlRaw, baseUrl).split("?")[0];
  if (watchUrl.indexOf("/ep-") === -1) {
    watchUrl = stripTrailingSlash(watchUrl) + "/ep-1";
  }
  const slugM = watchUrl.match(/\/watch\/([^/?#]+)/);
  const slug = slugM ? slugM[1] : stripTrailingSlash(watchUrl).split("/").pop() || "";

  const res = await fetchHttp(watchUrl, baseUrl + "/");
  if (!res || !res.ok || !res.body) return null;

  const html = res.body;
  const activeOrigin = getOrigin(res.url) || baseUrl;
  const h1M = html.match(/<h1[^>]*class=["'][^"']*title[^"']*["'][^>]*>([\s\S]*?)<\/h1>/i) || html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const title = stripTags(h1M ? h1M[1] : slug) || slug;
  const synM = html.match(/<div[^>]*class=["'][^"']*synopsis[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
  const synopsis = stripTags(synM ? synM[1] : "");
  const posterM = html.match(/class=["'][^"']*poster[^"']*["'][^>]*>[\s\S]{0,400}?<img[^>]+src=["']([^"']+)["']/i)
    || html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
  const poster = resolveAbsUrl(baseUrl, posterM ? posterM[1] : "");
  const ratingM = html.match(/itemprop=["']ratingValue["'][^>]*>([^<]+)</i) || html.match(/MAL:\s*([0-9]+(?:\.[0-9]+)?)/i);
  const rating = ratingM ? stripTags(ratingM[1]) : "";
  const isMovie = /Type[\s\S]{0,120}?Movie/i.test(html);

  const idM = html.match(/(?:id=["'](?:watch-page|watch-main)["']|class=["'][^"']*watch-wrap[^"']*["'])[^>]*data-id=["']([^"']+)["']/i)
    || html.match(/data-id=["']([a-zA-Z0-9_-]{3,24})["']/i);
  const animeId = idM ? idM[1] : "";

  const episodes = [];
  if (animeId) {
    const vrf = encodeURIComponent(encodeVrf(animeId));
    const origins = [activeOrigin, activeOrigin === DEFAULT_BASE_URL ? ALT_BASE_URL : DEFAULT_BASE_URL];
    for (let oi = 0; oi < origins.length; oi++) {
      const origin = origins[oi];
      const epRes = await fetchHttp(
        origin + "/ajax/episode/list/" + animeId + "?vrf=" + vrf + "&style=default",
        origin + "/watch/" + slug + "/ep-1",
        { "X-Requested-With": "XMLHttpRequest" }
      );
      const epJson = epRes && epRes.ok ? parseJsonSafe(epRes.body) : null;
      if (!epJson || epJson.status !== 200 || !epJson.result) continue;

      const tags = String(epJson.result).match(/<a\b[^>]*data-num=["'][^"']+["'][^>]*>/gi) || [];
      const seenEp = {};
      for (let i = 0; i < tags.length; i++) {
        const tag = tags[i];
        const numStr = extractAttr(tag, "data-num");
        if (!numStr || seenEp[numStr]) continue;
        seenEp[numStr] = true;
        const dataIds = extractAttr(tag, "data-ids");
        const epTitle = extractAttr(tag, "title") || ("Episode " + numStr);
        const epNum = toInt(numStr, i + 1);
        episodes.push({
          id: "s" + seasonNum + "e" + epNum,
          season: seasonNum,
          number: epNum,
          title: epTitle,
          url: origin + "/watch/" + slug + "/ep-" + numStr + "?" + buildQuery({ dataIds: dataIds }),
          thumbnailUrl: poster
        });
      }
      if (episodes.length) break;
    }
  }

  return {
    watchUrl: watchUrl,
    slug: slug,
    origin: activeOrigin,
    title: title,
    synopsis: synopsis,
    poster: poster,
    rating: rating,
    isMovie: isMovie && episodes.length <= 1,
    episodes: episodes
  };
}

function parseHlsSubStreams(m3u8Text, masterUrl, labelPrefix, headers, langs, seenUrls) {
  const out = [];
  const lines = String(m3u8Text || "").split(/\r?\n/);
  const basePrefix = masterUrl.slice(0, masterUrl.lastIndexOf("/") + 1);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.indexOf("#EXT-X-STREAM-INF") === 0) {
      const resM = line.match(/RESOLUTION=\d+x(\d+)/);
      const q = resM ? resM[1] + "p" : "";
      const next = (lines[i + 1] || "").trim();
      if (!next || next.charAt(0) === "#") continue;
      const full = /^https?:\/\//i.test(next) ? next : resolveAbsUrl(basePrefix, next);
      if (!full || seenUrls[full]) continue;
      seenUrls[full] = true;
      out.push({
        url: full,
        quality: (q ? q + " · " : "") + labelPrefix,
        isHls: true,
        headers: headers,
        audioLanguages: langs,
        subtitles: []
      });
    }
  }
  return out;
}

const provider = {
  meta: {
    id: "anikoto",
    name: "Anikoto",
    version: "1.0.3",
    baseUrl: DEFAULT_BASE_URL
  },

  async getHome(page) {
    const baseUrl = getBaseUrl();
    const p = Math.max(1, Number(page) || 1);

    if (p > 1) {
      const res = await fetchHttp(baseUrl + "/most-viewed?page=" + p, baseUrl + "/");
      const items = res && res.ok ? dedupeAnimeSeriesCards(parseAnikotoCards(res.body, baseUrl)) : [];
      return {
        sections: items.length
          ? [{ title: "Popular Anime — Page " + p, categoryId: "popular", items: items }]
          : []
      };
    }

    const targets = [
      { title: "Popular Anime", categoryId: "popular", path: "/most-viewed?page=1" },
      { title: "Recently Updated", categoryId: "updated", path: "/latest-updated?page=1" },
      { title: "New Releases", categoryId: "new", path: "/new-release?page=1" },
      { title: "Anime Movies", categoryId: "movies", path: "/type/movie?page=1" }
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
      const items = dedupeAnimeSeriesCards(parseAnikotoCards(res.body, baseUrl));
      if (items.length) {
        sections.push({
          title: targets[i].title,
          categoryId: targets[i].categoryId,
          items: items.slice(0, 20)
        });
      }
    }

    if (!sections.length) {
      throw new Error("Failed to load Anikoto home sections");
    }
    return { sections: sections };
  },

  async getCategory(categoryId, page) {
    const baseUrl = getBaseUrl();
    const key = String(categoryId || "").trim().toLowerCase();
    const p = Math.max(1, Number(page) || 1);
    const path = CATEGORY_PATHS[key] || "/most-viewed";
    const sep = path.indexOf("?") === -1 ? "?" : "&";
    const res = await fetchHttp(baseUrl + path + sep + "page=" + p, baseUrl + "/");
    return { items: res && res.ok ? dedupeAnimeSeriesCards(parseAnikotoCards(res.body, baseUrl)) : [] };
  },

  async search(query, page) {
    const baseUrl = getBaseUrl();
    const q = String(query || "").trim();
    if (!q) return { items: [] };
    const p = Math.max(1, Number(page) || 1);
    const url = baseUrl + "/filter?" + buildQuery({ keyword: q, page: p });
    const res = await fetchHttp(url, baseUrl + "/");
    if (!res || !res.ok || !res.body) return { items: [] };
    return { items: dedupeAnimeSeriesCards(parseAnikotoCards(res.body, baseUrl)) };
  },

  async getDetails(url) {
    const baseUrl = getBaseUrl();
    const initial = await fetchAnikotoSeasonData(url, baseUrl, 1);
    if (!initial) {
      throw new Error("Failed to load Anikoto page");
    }

    const parsedSelf = parseAnimeSeasonInfo(initial.title);
    const isMovie = initial.isMovie;

    // Fix own season numbers immediately in case sibling discovery is skipped or fails
    for (let i = 0; i < initial.episodes.length; i++) {
      initial.episodes[i].season = parsedSelf.season;
      initial.episodes[i].id = "s" + parsedSelf.season + "e" + initial.episodes[i].number;
    }

    if (isMovie || parsedSelf.isExtra || !parsedSelf.baseKey) {
      const eps = initial.episodes.length ? initial.episodes : [{
        id: "s1e1",
        season: 1,
        number: 1,
        title: isMovie ? initial.title : "Episode 1",
        url: initial.watchUrl,
        thumbnailUrl: initial.poster
      }];
      return {
        item: {
          id: makeItemId(initial.watchUrl),
          title: initial.title,
          url: initial.watchUrl,
          posterUrl: initial.poster,
          backdropUrl: initial.poster,
          type: isMovie ? "MOVIE" : "SERIES",
          year: "",
          quality: "HD",
          languages: ["Japanese", "English"],
          genres: [],
          rating: initial.rating,
          synopsis: initial.synopsis
        },
        episodes: eps
      };
    }

    // Discover sibling seasons via fast search on base title
    const candidates = [{
      slug: initial.slug,
      url: initial.watchUrl,
      season: parsedSelf.season,
      part: parsedSelf.part,
      loaded: initial
    }];
    const seenSlugs = {};
    seenSlugs[initial.slug] = true;

    try {
      const searchRes = await fetchHttp(
        baseUrl + "/filter?" + buildQuery({ keyword: parsedSelf.cleanBaseTitle, page: 1 }),
        baseUrl + "/"
      );
      if (searchRes && searchRes.ok && searchRes.body) {
        const cards = parseAnikotoCards(searchRes.body, baseUrl);
        for (let i = 0; i < cards.length; i++) {
          const c = cards[i];
          if (c.type !== "SERIES") continue;
          const ci = parseAnimeSeasonInfo(c.title);
          if (ci.isExtra || ci.baseKey !== parsedSelf.baseKey) continue;
          const sm = c.url.match(/\/watch\/([^/?#]+)/);
          const slug = sm ? sm[1] : "";
          if (!slug || seenSlugs[slug]) continue;
          seenSlugs[slug] = true;
          candidates.push({
            slug: slug,
            url: c.url,
            season: ci.season,
            part: ci.part,
            loaded: null
          });
        }
      }
    } catch (e) {}

    candidates.sort(function (a, b) {
      if (a.season !== b.season) return a.season - b.season;
      return a.part - b.part;
    });

    const capped = candidates.slice(0, 8);
    await Promise.all(
      capped.map(async function (cand) {
        if (cand.loaded) return;
        try {
          cand.loaded = await fetchAnikotoSeasonData(cand.url, baseUrl, cand.season);
        } catch (e) {}
      })
    );

    const mergedEpisodes = [];
    const seasonEpMax = {};
    let primaryMeta = initial;

    for (let i = 0; i < capped.length; i++) {
      const cand = capped[i];
      const data = cand.loaded;
      if (!data || !data.episodes || !data.episodes.length) continue;
      if (cand.season === 1 && cand.part === 1) {
        primaryMeta = data;
      }
      const sNum = cand.season;
      const offset = seasonEpMax[sNum] || 0;
      let maxInPart = offset;

      for (let j = 0; j < data.episodes.length; j++) {
        const ep = data.episodes[j];
        const finalNum = offset > 0 ? (offset + j + 1) : ep.number;
        if (finalNum > maxInPart) maxInPart = finalNum;
        mergedEpisodes.push({
          id: "s" + sNum + "e" + finalNum,
          season: sNum,
          number: finalNum,
          title: ep.title,
          url: ep.url,
          thumbnailUrl: ep.thumbnailUrl || data.poster || primaryMeta.poster
        });
      }
      seasonEpMax[sNum] = maxInPart;
    }

    if (!mergedEpisodes.length) {
      mergedEpisodes.push({
        id: "s" + parsedSelf.season + "e1",
        season: parsedSelf.season,
        number: 1,
        title: "Episode 1",
        url: initial.watchUrl,
        thumbnailUrl: initial.poster
      });
    }

    return {
      item: {
        id: makeItemId(primaryMeta.watchUrl),
        title: parsedSelf.cleanBaseTitle,
        url: primaryMeta.watchUrl,
        posterUrl: primaryMeta.poster || initial.poster,
        backdropUrl: primaryMeta.poster || initial.poster,
        type: "SERIES",
        year: "",
        quality: "HD",
        languages: ["Japanese", "English"],
        genres: [],
        rating: primaryMeta.rating || initial.rating,
        synopsis: primaryMeta.synopsis || initial.synopsis
      },
      episodes: mergedEpisodes
    };
  },

  async getStreams(url, opts) {
    const baseUrl = getBaseUrl();
    const rawUrl = resolveAbsUrl(baseUrl, url);
    let origin = getOrigin(rawUrl) || baseUrl;
    let dataIds = getQueryParam(rawUrl, "dataIds");
    const mWatch = rawUrl.match(/\/watch\/([^/?#]+)(?:\/ep-(\d+))?/i);
    const slug = mWatch ? mWatch[1] : "";
    const epNum = (mWatch && mWatch[2]) || "1";

    if (!slug) return { streams: [] };
    const watchReferer = origin + "/watch/" + slug + "/ep-" + epNum;

    if (!dataIds) {
      const pageRes = await fetchHttp(watchReferer, origin + "/");
      if (pageRes && pageRes.ok && pageRes.body) {
        origin = getOrigin(pageRes.url) || origin;
        const idM = pageRes.body.match(/data-id=["']([a-zA-Z0-9_-]{3,24})["']/i);
        if (idM && idM[1]) {
          const vrf = encodeURIComponent(encodeVrf(idM[1]));
          const epRes = await fetchHttp(
            origin + "/ajax/episode/list/" + idM[1] + "?vrf=" + vrf + "&style=default",
            watchReferer,
            { "X-Requested-With": "XMLHttpRequest" }
          );
          const epJson = epRes && epRes.ok ? parseJsonSafe(epRes.body) : null;
          if (epJson && epJson.result) {
            const epRe = new RegExp("<a\\b[^>]*data-num=[\"']" + epNum + "[\"'][^>]*>", "i");
            const epTag = String(epJson.result).match(epRe);
            if (epTag) dataIds = extractAttr(epTag[0], "data-ids");
          }
        }
      }
    }

    if (!dataIds) return { streams: [] };

    let srvRes = await fetchHttp(
      origin + "/ajax/server/list?servers=" + encodeURIComponent(dataIds),
      watchReferer,
      { "X-Requested-With": "XMLHttpRequest" }
    );
    let srvJson = srvRes && srvRes.ok ? parseJsonSafe(srvRes.body) : null;

    if (!srvJson || srvJson.status !== 200 || !srvJson.result) {
      const retryOrigin = origin === DEFAULT_BASE_URL ? ALT_BASE_URL : DEFAULT_BASE_URL;
      srvRes = await fetchHttp(
        retryOrigin + "/ajax/server/list?servers=" + encodeURIComponent(dataIds),
        retryOrigin + "/watch/" + slug + "/ep-" + epNum,
        { "X-Requested-With": "XMLHttpRequest" }
      );
      srvJson = srvRes && srvRes.ok ? parseJsonSafe(srvRes.body) : null;
      if (srvJson && srvJson.status === 200) origin = retryOrigin;
    }

    if (!srvJson || srvJson.status !== 200 || !srvJson.result) return { streams: [] };

    const srvHtml = String(srvJson.result);
    const typeChunks = splitByClassMarker(srvHtml, "div", "type", 4000);
    const blocksToScan = typeChunks.length ? typeChunks : [srvHtml];
    const tasks = [];
    const seenLinkIds = {};

    for (let bi = 0; bi < blocksToScan.length; bi++) {
      const blk = blocksToScan[bi];
      const dtM = blk.match(/data-type=["']([^"']+)["']/i);
      const dataType = (dtM ? dtM[1] : "sub").toLowerCase();
      const itemTags = blk.match(/<(?:li|a|div|span)\b[^>]*data-(?:link-id|id)=["'][^"']+["'][^>]*>[\s\S]*?<\/(?:li|a|div|span)>/gi) || [];
      for (let ti = 0; ti < itemTags.length; ti++) {
        const tag = itemTags[ti];
        const linkId = extractAttr(tag, "data-link-id") || extractAttr(tag, "data-id");
        if (!linkId || seenLinkIds[linkId]) continue;
        seenLinkIds[linkId] = true;
        tasks.push({
          linkId: linkId,
          dataType: dataType,
          serverName: stripTags(tag) || ("Server " + (tasks.length + 1))
        });
      }
    }

    const streams = [];
    const seenUrls = {};

    function addStream(s) {
      if (!s || !s.url || seenUrls[s.url]) return;
      seenUrls[s.url] = true;
      streams.push(s);
    }

    await Promise.all(
      tasks.slice(0, 8).map(async function (task) {
        try {
          const getRes = await fetchHttp(
            origin + "/ajax/server?get=" + encodeURIComponent(task.linkId),
            origin + "/watch/" + slug + "/ep-" + epNum,
            { "X-Requested-With": "XMLHttpRequest" }
          );
          const getJson = getRes && getRes.ok ? parseJsonSafe(getRes.body) : null;
          const iframeUrl = getJson && getJson.result && getJson.result.url ? String(getJson.result.url) : "";
          if (!iframeUrl) return;
          const skipTimings = [];
          const sd = getJson && getJson.result && getJson.result.skip_data;
          if (sd && typeof sd === "object") {
            if (Array.isArray(sd.intro) && sd.intro.length >= 2) {
              const f = Number(sd.intro[0]), t = Number(sd.intro[1]);
              if (isFinite(f) && isFinite(t) && t > f + 1) skipTimings.push({ title: "Intro", fromSec: f, toSec: t });
            }
            if (Array.isArray(sd.outro) && sd.outro.length >= 2) {
              const f = Number(sd.outro[0]), t = Number(sd.outro[1]);
              if (isFinite(f) && isFinite(t) && t > f + 1) skipTimings.push({ title: "Outro", fromSec: f, toSec: t });
            }
          }

          const audioLabel = task.dataType.toUpperCase();
          const langs = task.dataType.indexOf("dub") !== -1 ? ["English"] : ["Japanese"];
          const labelPrefix = task.serverName + " (" + audioLabel + ")";

          const hashIdx = iframeUrl.indexOf("#");
          if (hashIdx !== -1) {
            const frag = iframeUrl.slice(hashIdx + 1);
            const decoded = bytesToUtf8(b64DecodeBytes(frag)).trim();
            if (/^https?:\/\//i.test(decoded)) {
              const kiwiHeaders = {
                Referer: "https://vibeplayer.site/",
                Origin: "https://vibeplayer.site",
                "User-Agent": DEFAULT_UA
              };
              addStream({
                url: decoded,
                quality: "Auto · " + labelPrefix,
                isHls: true,
                headers: kiwiHeaders,
                audioLanguages: langs,
                subtitles: [],
                skipTimings: skipTimings
              });
              const m3u8Res = await fetchHttp(decoded, "https://vibeplayer.site/", { Origin: "https://vibeplayer.site" });
              if (m3u8Res && m3u8Res.ok && m3u8Res.body) {
                const vars = parseHlsSubStreams(m3u8Res.body, decoded, labelPrefix, kiwiHeaders, langs, seenUrls);
                for (let vi = 0; vi < vars.length; vi++) streams.push(vars[vi]);
              }
              return;
            }
          }

          const embedOrigin = getOrigin(iframeUrl);
          if (!embedOrigin) return;
          const pageRes = await fetchHttp(iframeUrl, embedOrigin + "/", { Origin: embedOrigin });
          if (!pageRes || !pageRes.ok || !pageRes.body) return;

          const mId = pageRes.body.match(/data-id=["']?([^"'\s>]+)["']?/i);
          const mRealId = pageRes.body.match(/data-realid=["']?([^"'\s>]+)["']?/i);
          const mUrlId = iframeUrl.match(/\/stream\/[^/]+\/([^/?#]+)/);
          const idCandidates = [];
          if (mId && mId[1]) idCandidates.push(mId[1]);
          else if (mUrlId && mUrlId[1]) idCandidates.push(mUrlId[1]);
          if (mRealId && mRealId[1] && idCandidates.indexOf(mRealId[1]) === -1) idCandidates.push(mRealId[1]);
          if (!idCandidates.length) return;

          const sParam = getQueryParam(iframeUrl, "s");
          let typeParam = task.dataType;
          if (iframeUrl.indexOf("/hsub") !== -1) typeParam = "hsub";
          else if (iframeUrl.indexOf("/hdub") !== -1) typeParam = "hdub";

          const typeCandidates = [typeParam, task.dataType, "sub", "dub"].filter(function (v, idx, a) {
            return v && a.indexOf(v) === idx;
          });
          const sCandidates = [sParam, "tcdn", "bcdn", ""].filter(function (v, idx, a) {
            return a.indexOf(v) === idx;
          });

          let masterUrl = "";
          for (let ii = 0; ii < idCandidates.length && !masterUrl; ii++) {
            for (let ti = 0; ti < typeCandidates.length && !masterUrl; ti++) {
              for (let si = 0; si < sCandidates.length && !masterUrl; si++) {
                const sQ = sCandidates[si] ? "&s=" + encodeURIComponent(sCandidates[si]) : "";
                const endpoints = [
                  embedOrigin + "/stream/getSources?id=" + idCandidates[ii] + "&type=" + typeCandidates[ti] + sQ,
                  embedOrigin + "/stream/getSourcesNew?id=" + idCandidates[ii] + "&type=" + typeCandidates[ti] + sQ
                ];
                for (let ei = 0; ei < endpoints.length && !masterUrl; ei++) {
                  const srcRes = await fetchHttp(endpoints[ei], iframeUrl, {
                    "X-Requested-With": "XMLHttpRequest",
                    Origin: embedOrigin
                  });
                  const data = srcRes && srcRes.ok ? parseJsonSafe(srcRes.body) : null;
                  if (!data) continue;

                  let candidate = "";
                  if (typeof data.enc === "string" && data.enc) {
                    const dec = decryptMegaPlay(data.enc);
                    const decJson = parseJsonSafe(dec);
                    if (typeof decJson === "string" && /^https?:\/\//i.test(decJson)) candidate = decJson;
                    else if (decJson && typeof decJson.file === "string") candidate = decJson.file;
                    else if (decJson && typeof decJson.sources === "string") candidate = decJson.sources;
                    else if (decJson && decJson.sources && typeof decJson.sources.file === "string") candidate = decJson.sources.file;
                    else if (decJson && Array.isArray(decJson.sources) && decJson.sources[0]) {
                      candidate = typeof decJson.sources[0] === "string" ? decJson.sources[0] : (decJson.sources[0].file || "");
                    } else if (/^https?:\/\//i.test(dec.trim())) {
                      candidate = dec.trim();
                    }
                  }
                  if (!candidate) {
                    if (typeof data.sources === "string") candidate = data.sources;
                    else if (data.sources && typeof data.sources.file === "string") candidate = data.sources.file;
                    else if (Array.isArray(data.sources) && data.sources[0]) {
                      candidate = typeof data.sources[0] === "string" ? data.sources[0] : (data.sources[0].file || "");
                    } else if (typeof data.file === "string") candidate = data.file;
                  }
                  if (candidate && /^https?:\/\//i.test(candidate)) {
                    masterUrl = candidate;
                  }
                }
              }
            }
          }

          if (masterUrl) {
            const streamHeaders = {
              Referer: embedOrigin + "/",
              Origin: embedOrigin,
              "User-Agent": DEFAULT_UA
            };
            addStream({
              url: masterUrl,
              quality: "Auto · " + labelPrefix,
              isHls: masterUrl.indexOf(".m3u8") !== -1 || masterUrl.indexOf(".mp4") === -1,
              headers: streamHeaders,
              audioLanguages: langs,
              subtitles: [],
              skipTimings: skipTimings
            });
            const m3u8Res = await fetchHttp(masterUrl, embedOrigin + "/", { Origin: embedOrigin });
            if (m3u8Res && m3u8Res.ok && m3u8Res.body && m3u8Res.body.indexOf("#EXT-X-STREAM-INF") !== -1) {
              const vars = parseHlsSubStreams(m3u8Res.body, masterUrl, labelPrefix, streamHeaders, langs, seenUrls);
              for (let vi = 0; vi < vars.length; vi++) streams.push(vars[vi]);
            }
          }
        } catch (e) {}
      })
    );

    return { streams: streams };
  }
};
