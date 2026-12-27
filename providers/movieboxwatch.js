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

// --- MovieBox Play V2 Crypto (Pure JS for QuickJS) ---
const MB_PLAY_V2_VERSION = 1;
const MB_SIGN_VERSION = "1";
const MB_SESSION_PATH = "/wefeed-h5api-bff/play/crypto/session";
const MB_PLAY_V2_PATH = "/wefeed-h5api-bff/subject/play/v2";
const MB_B64U = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const mbPlaySessions = {};

function mbUtf8Encode(str) {
  const s = unescape(encodeURIComponent(String(str || "")));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

function mbUtf8Decode(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return decodeURIComponent(escape(bin));
}

function mbB64uEncode(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += MB_B64U[b0 >> 2];
    out += MB_B64U[((b0 & 3) << 4) | (b1 >> 4)];
    if (i + 1 < bytes.length) out += MB_B64U[((b1 & 15) << 2) | (b2 >> 6)];
    if (i + 2 < bytes.length) out += MB_B64U[b2 & 63];
  }
  return out;
}

function mbB64uDecode(str) {
  const clean = String(str || "").replace(/=+$/, "");
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let acc = 0, bits = 0, idx = 0;
  for (let i = 0; i < clean.length; i++) {
    const v = MB_B64U.indexOf(clean[i]);
    if (v === -1) continue;
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[idx++] = (acc >> bits) & 255;
    }
  }
  return out.subarray(0, idx);
}

function mbConcatBytes() {
  let total = 0;
  for (let i = 0; i < arguments.length; i++) total += arguments[i].length;
  const out = new Uint8Array(total);
  let off = 0;
  for (let i = 0; i < arguments.length; i++) {
    out.set(arguments[i], off);
    off += arguments[i].length;
  }
  return out;
}

function mbU32be(n) {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, n >>> 0, false);
  return b;
}

function mbLenPrefixed(s) {
  const b = mbUtf8Encode(s);
  return mbConcatBytes(mbU32be(b.length), b);
}

function mbRandomBytes(n) {
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) out[i] = Math.floor(Math.random() * 256);
  return out;
}

const MB_SHA_K = new Uint32Array([
  0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
  0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
  0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
  0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
  0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
  0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
  0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
  0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
]);

function mbSha256(msg) {
  const len = msg.length;
  const paddedLen = Math.ceil((len + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(msg);
  padded[len] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(paddedLen - 4, (len * 8) >>> 0, false);
  dv.setUint32(paddedLen - 8, Math.floor((len * 8) / 0x100000000), false);
  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const w = new Uint32Array(64);
  const rotr = function (x, n) { return (x >>> n) | (x << (32 - n)); };
  for (let off = 0; off < paddedLen; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + MB_SHA_K[i] + w[i]) | 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
  }
  const out = new Uint8Array(32);
  const odv = new DataView(out.buffer);
  const hs = [h0, h1, h2, h3, h4, h5, h6, h7];
  for (let i = 0; i < 8; i++) odv.setUint32(i * 4, hs[i] >>> 0, false);
  return out;
}

function mbHmacSha256(key, data) {
  const k = key.length > 64 ? mbSha256(key) : key;
  const ipad = new Uint8Array(64);
  const opad = new Uint8Array(64);
  ipad.fill(0x36);
  opad.fill(0x5c);
  for (let i = 0; i < k.length; i++) {
    ipad[i] ^= k[i];
    opad[i] ^= k[i];
  }
  return mbSha256(mbConcatBytes(opad, mbSha256(mbConcatBytes(ipad, data))));
}

function mbHkdfSha256(ikm, salt, info, len) {
  const prk = mbHmacSha256(salt.length ? salt : new Uint8Array(32), ikm);
  const okm = new Uint8Array(len || 32);
  let prev = new Uint8Array(0);
  let off = 0;
  for (let c = 1; off < okm.length; c++) {
    prev = mbHmacSha256(prk, mbConcatBytes(prev, info, new Uint8Array([c])));
    const take = Math.min(32, okm.length - off);
    okm.set(prev.subarray(0, take), off);
    off += take;
  }
  return okm;
}

const MB_AES_SBOX = new Uint8Array([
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
]);

function mbExpandAes256Key(key) {
  const rk = new Uint32Array(60);
  const dv = new DataView(key.buffer, key.byteOffset, 32);
  for (let i = 0; i < 8; i++) rk[i] = dv.getUint32(i * 4, false);
  const rcon = [0, 1, 2, 4, 8, 16, 32, 64];
  for (let i = 8; i < 60; i++) {
    let t = rk[i - 1];
    if (i % 8 === 0) {
      t = ((MB_AES_SBOX[(t >>> 16) & 255] << 24) |
        (MB_AES_SBOX[(t >>> 8) & 255] << 16) |
        (MB_AES_SBOX[t & 255] << 8) |
        MB_AES_SBOX[(t >>> 24) & 255]) ^ (rcon[i / 8] << 24);
    } else if (i % 8 === 4) {
      t = (MB_AES_SBOX[(t >>> 24) & 255] << 24) |
        (MB_AES_SBOX[(t >>> 16) & 255] << 16) |
        (MB_AES_SBOX[(t >>> 8) & 255] << 8) |
        MB_AES_SBOX[t & 255];
    }
    rk[i] = (rk[i - 8] ^ t) >>> 0;
  }
  return rk;
}

function mbAes256EncryptBlock(rk, inp) {
  const s = new Uint8Array(inp);
  const addRk = function (round) {
    for (let c = 0; c < 4; c++) {
      const w = rk[round * 4 + c];
      s[c * 4] ^= (w >>> 24) & 255;
      s[c * 4 + 1] ^= (w >>> 16) & 255;
      s[c * 4 + 2] ^= (w >>> 8) & 255;
      s[c * 4 + 3] ^= w & 255;
    }
  };
  const xtime = function (x) { return ((x << 1) ^ (x & 0x80 ? 0x1b : 0)) & 255; };
  addRk(0);
  for (let r = 1; r <= 14; r++) {
    for (let i = 0; i < 16; i++) s[i] = MB_AES_SBOX[s[i]];
    let t = s[1]; s[1] = s[5]; s[5] = s[9]; s[9] = s[13]; s[13] = t;
    t = s[2]; s[2] = s[10]; s[10] = t; t = s[6]; s[6] = s[14]; s[14] = t;
    t = s[15]; s[15] = s[11]; s[11] = s[7]; s[7] = s[3]; s[3] = t;
    if (r < 14) {
      for (let c = 0; c < 4; c++) {
        const i = c * 4;
        const a0 = s[i], a1 = s[i + 1], a2 = s[i + 2], a3 = s[i + 3];
        const xr = a0 ^ a1 ^ a2 ^ a3;
        s[i] = a0 ^ xr ^ xtime(a0 ^ a1);
        s[i + 1] = a1 ^ xr ^ xtime(a1 ^ a2);
        s[i + 2] = a2 ^ xr ^ xtime(a2 ^ a3);
        s[i + 3] = a3 ^ xr ^ xtime(a3 ^ a0);
      }
    }
    addRk(r);
  }
  return s;
}

function mbGhashMul(x, h) {
  const z = new Uint8Array(16);
  const v = new Uint8Array(h);
  for (let i = 0; i < 128; i++) {
    if ((x[i >> 3] >>> (7 - (i & 7))) & 1) {
      for (let j = 0; j < 16; j++) z[j] ^= v[j];
    }
    const lsb = v[15] & 1;
    for (let j = 15; j > 0; j--) v[j] = (v[j] >>> 1) | ((v[j - 1] & 1) << 7);
    v[0] >>>= 1;
    if (lsb) v[0] ^= 0xe1;
  }
  return z;
}

function mbGhash(h, aad, ct) {
  let y = new Uint8Array(16);
  const feed = function (buf) {
    for (let off = 0; off < buf.length; off += 16) {
      const blk = new Uint8Array(16);
      blk.set(buf.subarray(off, Math.min(off + 16, buf.length)));
      for (let j = 0; j < 16; j++) y[j] ^= blk[j];
      y = mbGhashMul(y, h);
    }
  };
  feed(aad);
  feed(ct);
  const lenBlk = new Uint8Array(16);
  const dv = new DataView(lenBlk.buffer);
  dv.setUint32(4, (aad.length * 8) >>> 0, false);
  dv.setUint32(12, (ct.length * 8) >>> 0, false);
  for (let j = 0; j < 16; j++) y[j] ^= lenBlk[j];
  return mbGhashMul(y, h);
}

function mbAes256GcmDecrypt(key, iv, aad, ctWithTag) {
  const rk = mbExpandAes256Key(key);
  const H = mbAes256EncryptBlock(rk, new Uint8Array(16));
  const ct = ctWithTag.subarray(0, ctWithTag.length - 16);
  const tag = ctWithTag.subarray(ctWithTag.length - 16);
  const j0 = new Uint8Array(16);
  j0.set(iv.subarray(0, 12), 0);
  j0[15] = 1;
  const expectedTag = mbGhash(H, aad, ct);
  const ej0 = mbAes256EncryptBlock(rk, j0);
  let diff = 0;
  for (let i = 0; i < 16; i++) diff |= (expectedTag[i] ^ ej0[i]) ^ tag[i];
  if (diff !== 0) throw new Error("MovieBox Play V2 decrypt auth failed");
  const plain = new Uint8Array(ct.length);
  const ctr = new Uint8Array(j0);
  const dv = new DataView(ctr.buffer);
  for (let off = 0, c = 2; off < ct.length; off += 16, c++) {
    dv.setUint32(12, c >>> 0, false);
    const ks = mbAes256EncryptBlock(rk, ctr);
    const take = Math.min(16, ct.length - off);
    for (let i = 0; i < take; i++) plain[off + i] = ct[off + i] ^ ks[i];
  }
  return plain;
}

const MB_BI = BigInt;
const MB_P256_P = MB_BI("0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff");
const MB_P256_N = MB_BI("0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551");
const MB_P256_GX = MB_BI("0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296");
const MB_P256_GY = MB_BI("0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5");
const MB_ZERO = MB_BI(0), MB_ONE = MB_BI(1), MB_TWO = MB_BI(2), MB_THREE = MB_BI(3), MB_FOUR = MB_BI(4), MB_EIGHT = MB_BI(8);

function mbModP(a) {
  const r = a % MB_P256_P;
  return r < MB_ZERO ? r + MB_P256_P : r;
}

function mbModInv(a) {
  let lm = MB_ONE, hm = MB_ZERO, low = mbModP(a), high = MB_P256_P;
  while (low > MB_ONE) {
    const r = high / low;
    const nm = hm - lm * r;
    const nw = high - low * r;
    hm = lm; lm = nm; high = low; low = nw;
  }
  return mbModP(lm);
}

function mbJacDouble(pt) {
  const x = pt[0], y = pt[1], z = pt[2];
  if (y === MB_ZERO || z === MB_ZERO) return [MB_ONE, MB_ONE, MB_ZERO];
  const s = mbModP(MB_FOUR * x * y * y);
  const m = mbModP(MB_THREE * (x - z * z) * (x + z * z));
  const nx = mbModP(m * m - MB_TWO * s);
  const ny = mbModP(m * (s - nx) - MB_EIGHT * y * y * y * y);
  const nz = mbModP(MB_TWO * y * z);
  return [nx, ny, nz];
}

function mbJacAdd(p1, p2) {
  if (p1[2] === MB_ZERO) return p2;
  if (p2[2] === MB_ZERO) return p1;
  const z1z1 = mbModP(p1[2] * p1[2]);
  const z2z2 = mbModP(p2[2] * p2[2]);
  const u1 = mbModP(p1[0] * z2z2);
  const u2 = mbModP(p2[0] * z1z1);
  const s1 = mbModP(p1[1] * p2[2] * z2z2);
  const s2 = mbModP(p2[1] * p1[2] * z1z1);
  if (u1 === u2) return s1 === s2 ? mbJacDouble(p1) : [MB_ONE, MB_ONE, MB_ZERO];
  const h = mbModP(u2 - u1);
  const i = mbModP(MB_FOUR * h * h);
  const j = mbModP(h * i);
  const r = mbModP(MB_TWO * (s2 - s1));
  const v = mbModP(u1 * i);
  const nx = mbModP(r * r - j - MB_TWO * v);
  const ny = mbModP(r * (v - nx) - MB_TWO * s1 * j);
  const nz = mbModP(h * mbModP((p1[2] + p2[2]) * (p1[2] + p2[2]) - z1z1 - z2z2));
  return [nx, ny, nz];
}

function mbJacMul(k, pt) {
  let acc = [MB_ONE, MB_ONE, MB_ZERO];
  let cur = pt;
  let s = k;
  while (s > MB_ZERO) {
    if ((s & MB_ONE) === MB_ONE) acc = mbJacAdd(acc, cur);
    cur = mbJacDouble(cur);
    s >>= MB_ONE;
  }
  return acc;
}

function mbBytesToBigInt(b) {
  let hex = "0x";
  for (let i = 0; i < b.length; i++) hex += b[i].toString(16).padStart(2, "0");
  return MB_BI(hex);
}

function mbBigIntToBytes32(n) {
  const hex = n.toString(16).padStart(64, "0");
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function mbBuildPlayFingerprint(pageUrl) {
  const payload = {
    v: 1,
    d: { t: "Asia/Colombo", l: ["en-US"] },
    e: { c: "u", g: "u", h: "u", m: "u", s: "u", a: "u", p: "u", w: "u" },
    url: pageUrl,
    pId: "ssr-movieboxId"
  };
  return mbB64uEncode(mbUtf8Encode(JSON.stringify(payload)));
}

function mbBuildSignPayload(entries, kid, requestId, timestamp) {
  const sorted = entries.slice().sort(function (a, b) {
    return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0;
  });
  const parts = [mbUtf8Encode("wefeed-play-sign-v1"), mbU32be(sorted.length)];
  for (let i = 0; i < sorted.length; i++) {
    parts.push(mbLenPrefixed(sorted[i][0]), mbLenPrefixed(sorted[i][1]));
  }
  parts.push(
    mbLenPrefixed(kid),
    mbLenPrefixed(requestId),
    mbLenPrefixed(MB_SIGN_VERSION),
    mbLenPrefixed(timestamp)
  );
  return mbConcatBytes.apply(null, parts);
}

async function mbNegotiatePlaySession(baseUrl, headers) {
  if (typeof host.httpPost !== "function") return null;
  const jsPrivKey = (mbBytesToBigInt(mbRandomBytes(32)) % (MB_P256_N - MB_ONE)) + MB_ONE;
  const pubPt = mbJacMul(jsPrivKey, [MB_P256_GX, MB_P256_GY, MB_ONE]);
  const zi = mbModInv(pubPt[2]);
  const zi2 = mbModP(zi * zi);
  const ax = mbModP(pubPt[0] * zi2);
  const ay = mbModP(pubPt[1] * zi2 * zi);
  const rawPub = mbConcatBytes(new Uint8Array([4]), mbBigIntToBytes32(ax), mbBigIntToBytes32(ay));
  const clientPubB64u = mbB64uEncode(rawPub);

  const reqHeaders = Object.assign({}, headers, {
    Accept: "application/json",
    "Content-Type": "application/json"
  });
  const raw = await host.httpPost(
    stripTrailingSlash(baseUrl) + MB_SESSION_PATH,
    JSON.stringify({ v: MB_PLAY_V2_VERSION, client_public_key: clientPubB64u }),
    JSON.stringify(reqHeaders)
  );
  if (!raw) return null;
  let resp;
  try { resp = JSON.parse(raw); } catch (e) { return null; }
  let data = resp && resp.body ? resp.body : resp;
  if (typeof data === "string") {
    try { data = JSON.parse(data); } catch (e) { return null; }
  }
  if (!data || data.code !== 0 || !data.crypto || data.crypto.status !== "ok") return null;

  const cr = data.crypto;
  const salt = mbB64uDecode(cr.salt);
  const serverPubBytes = mbB64uDecode(cr.server_public_key);
  const sx = mbBytesToBigInt(serverPubBytes.subarray(1, 33));
  const sy = mbBytesToBigInt(serverPubBytes.subarray(33, 65));
  const sharedPt = mbJacMul(jsPrivKey, [sx, sy, MB_ONE]);
  const rzi = mbModInv(sharedPt[2]);
  const sharedBytes = mbBigIntToBytes32(mbModP(sharedPt[0] * rzi * rzi));
  const aesInfo = mbUtf8Encode(JSON.stringify(["wefeed-play", MB_PLAY_V2_VERSION, cr.kid, cr.site]));
  const signInfo = mbUtf8Encode(JSON.stringify(["wefeed-play-sign", MB_PLAY_V2_VERSION, cr.kid, cr.site]));
  const serverTime = Number(cr.server_time || data.server_time || Math.floor(Date.now() / 1000));
  const expiresAt = Number(cr.expires_at || (serverTime + 600));
  return {
    kid: cr.kid,
    site: cr.site,
    expiresAt: expiresAt,
    serverTimeOffsetMs: serverTime * 1000 - Date.now(),
    aesKeyBytes: mbHkdfSha256(sharedBytes, salt, aesInfo, 32),
    signKeyBytes: mbHkdfSha256(sharedBytes, salt, signInfo, 32)
  };
}

async function mbGetPlaySession(baseUrl, headers, forceRefresh) {
  const key = stripTrailingSlash(baseUrl);
  const existing = mbPlaySessions[key];
  if (!forceRefresh && existing && existing.expiresAt * 1000 > Date.now() + existing.serverTimeOffsetMs + 10000) {
    return existing;
  }
  const sess = await mbNegotiatePlaySession(baseUrl, headers);
  if (sess) mbPlaySessions[key] = sess;
  return sess;
}

async function mbFetchPlayV2(baseUrl, paramObj, refererUrl) {
  const entries = [];
  for (const k in paramObj) {
    if (!Object.prototype.hasOwnProperty.call(paramObj, k)) continue;
    const v = paramObj[k];
    if (v === undefined || v === null || v === "") continue;
    entries.push([k, String(v)]);
  }
  entries.push(["streamSignType", "1"]);
  const qs = entries.map(function (kv) {
    return encodeURIComponent(kv[0]) + "=" + encodeURIComponent(kv[1]);
  }).join("&");
  const playUrl = stripTrailingSlash(baseUrl) + MB_PLAY_V2_PATH + "?" + qs;
  const baseHeaders = {
    Cookie: "token=",
    Accept: "application/json",
    "User-Agent": DEFAULT_UA,
    "x-client-info": JSON.stringify({ timezone: "Asia/Colombo" }),
    "x-source": "",
    Referer: refererUrl,
    Origin: stripTrailingSlash(baseUrl),
    "X-Request-Lang": "en"
  };

  for (let attempt = 0; attempt < 2; attempt++) {
    const sess = await mbGetPlaySession(baseUrl, baseHeaders, attempt === 1);
    if (!sess) return null;
    const requestId = mbB64uEncode(mbRandomBytes(16));
    const timestamp = String(Math.floor((Date.now() + sess.serverTimeOffsetMs) / 1000));
    const signPayload = mbBuildSignPayload(entries, sess.kid, requestId, timestamp);
    const signature = mbB64uEncode(mbHmacSha256(sess.signKeyBytes, signPayload));

    const reqHeaders = Object.assign({}, baseHeaders, {
      "X-Play-Fingerprint": mbBuildPlayFingerprint(refererUrl),
      "X-Play-Key-Id": sess.kid,
      "X-Play-Request-Id": requestId,
      "X-Play-Sign-Version": MB_SIGN_VERSION,
      "X-Play-Timestamp": timestamp,
      "X-Play-Signature": signature
    });

    const raw = await host.httpGet(playUrl, JSON.stringify(reqHeaders));
    if (!raw) return null;
    let resp;
    try { resp = JSON.parse(raw); } catch (e) { return null; }
    let body = resp && resp.body ? resp.body : resp;
    if (typeof body === "string") {
      try { body = JSON.parse(body); } catch (e) { body = null; }
    }
    const reason = (body && (body.reason || body.message)) || "";
    if (attempt === 0 && (reason === "KEY_MISSING" || reason === "KEY_EXPIRED_OR_NOT_FOUND" || reason === "IP_MISMATCH")) {
      delete mbPlaySessions[stripTrailingSlash(baseUrl)];
      continue;
    }
    if (!body || body.code !== 0) return body;
    const enc = body.data;
    if (enc && enc.iv && enc.ciphertext) {
      const iv = mbB64uDecode(enc.iv);
      const ct = mbB64uDecode(enc.ciphertext);
      const aad = mbUtf8Encode(JSON.stringify([MB_PLAY_V2_VERSION, sess.kid, sess.site, requestId]));
      const plain = mbAes256GcmDecrypt(sess.aesKeyBytes, iv, aad, ct);
      return { code: 0, data: JSON.parse(mbUtf8Decode(plain)) };
    }
    return body;
  }
  return null;
}

const provider = {
  meta: {
    id: "movieboxwatch",
    name: "MovieBox",
    version: "1.1.0",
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

    let subjectId = getQueryParam(targetUrl, "sid");
    let se = getQueryParam(targetUrl, "se");
    let ep = getQueryParam(targetUrl, "ep");
    const detailReferer = baseUrl + "/detail/" + detailPath;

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

    const isSeries = parseInt(se, 10) > 0;
    const watchReferer = baseUrl + "/movies/" + detailPath + "?" + buildQuery({
      id: subjectId,
      type: "/movie/detail",
      detailSe: isSeries ? se : "",
      detailEp: isSeries ? ep : "",
      lang: "en"
    });

    const playParams = { subjectId: subjectId, detailPath: detailPath };
    if (isSeries) {
      playParams.se = se;
      playParams.ep = ep;
    }

    let playV2 = null;
    try {
      playV2 = await mbFetchPlayV2(baseUrl, playParams, watchReferer);
      const hasAny = playV2 && playV2.code === 0 && playV2.data && (
        (Array.isArray(playV2.data.streams) && playV2.data.streams.length > 0) ||
        (Array.isArray(playV2.data.hls) && playV2.data.hls.length > 0) ||
        (Array.isArray(playV2.data.dash) && playV2.data.dash.length > 0)
      );
      if (!hasAny && isSeries) {
        playV2 = await mbFetchPlayV2(baseUrl, { subjectId: subjectId, detailPath: detailPath }, watchReferer);
      }
    } catch (e) {
      host.log("[MovieBox PlayV2 ERR] " + (e && e.message ? e.message : String(e)));
    }

    const playData = (playV2 && playV2.data) ? playV2.data : {};
    const baseStreamHeaders = {
      "User-Agent": DEFAULT_UA,
      Referer: baseUrl + "/",
      Origin: baseUrl
    };

    const collected = [];
    const seen = {};

    function addCandidate(raw, serverTag, forceHls) {
      if (!raw || !raw.url || raw.vipLocked) return;
      const streamUrl = String(raw.url).trim();
      if (!streamUrl || streamUrl.indexOf("http") !== 0 || seen[streamUrl]) return;
      seen[streamUrl] = true;

      const resNum = parseInt(String(raw.resolutions || raw.resolution || "0").split(",").pop(), 10) || 0;
      const fmt = String(raw.format || "").toUpperCase();
      const isHls = Boolean(forceHls) || /\.m3u8(\?|$)/i.test(streamUrl) || fmt === "HLS" || fmt === "M3U8";
      const isDash = /\.mpd(\?|$)/i.test(streamUrl) || fmt === "DASH" || fmt === "MPD";
      const sizeText = typeof formatSizeMb === "function" ? formatSizeMb(raw.size) : "";
      const resText = resNum > 0 ? (resNum + "p") : (isHls ? "Auto" : (isDash ? "DASH" : "HD"));
      const labelParts = [serverTag, resText];
      if (sizeText) labelParts.push(sizeText);
      const qualityLabel = labelParts.join(" · ") + (isHls ? " (HLS)" : (isDash ? " (DASH)" : " (MP4)"));

      const hdrs = Object.assign({}, baseStreamHeaders);
      if (raw.signHeaderKey && raw.signCookie) {
        hdrs[raw.signHeaderKey] = raw.signCookie;
      }

      collected.push({
        _rank: (resNum * 10) + (isHls ? 6 : (isDash ? 3 : 5)),
        _id: raw.id || "",
        _format: raw.format || "",
        url: streamUrl,
        quality: qualityLabel,
        isHls: isHls,
        headers: hdrs,
        audioLanguages: [],
        subtitles: []
      });
    }

    const playStreams = Array.isArray(playData.streams) ? playData.streams : [];
    for (let i = 0; i < playStreams.length; i++) addCandidate(playStreams[i], "MovieBox", false);
    const playHls = Array.isArray(playData.hls) ? playData.hls : [];
    for (let i = 0; i < playHls.length; i++) addCandidate(playHls[i], "MovieBox", true);
    const playDash = Array.isArray(playData.dash) ? playData.dash : [];
    for (let i = 0; i < playDash.length; i++) addCandidate(playDash[i], "MovieBox", false);

    // Fetch subtitles for primary stream via /subject/caption
    let captions = [];
    if (collected.length > 0 && collected[0]._id && collected[0]._format) {
      try {
        const capJson = await fetchJson(
          baseUrl + "/wefeed-h5api-bff/subject/caption?" + buildQuery({
            format: collected[0]._format,
            id: collected[0]._id,
            subjectId: subjectId,
            detailPath: detailPath
          }),
          watchReferer
        );
        if (capJson && capJson.data && Array.isArray(capJson.data.captions) && typeof parseCaptions === "function") {
          captions = parseCaptions(capJson.data.captions);
        }
      } catch (e) {}
    }

    collected.sort(function (a, b) { return b._rank - a._rank; });

    const streams = [];
    for (let i = 0; i < collected.length; i++) {
      const c = collected[i];
      streams.push({
        url: c.url,
        quality: c.quality,
        isHls: c.isHls,
        headers: c.headers,
        audioLanguages: c.audioLanguages,
        subtitles: captions
      });
    }

    return { streams: streams };
  }
};
