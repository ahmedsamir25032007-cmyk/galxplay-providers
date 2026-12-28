/**
 * GalxPlay Anime Provider: AnimeSalt (Hindi / Tamil / Telugu / English / Japanese)
 * Catalog: AniList GraphQL (Zero-CF, Clean Seasons)
 * Streams: https://animesalt.in/api/servers (Ravok Multi-Audio HLS + MegaPlay Sub/Dub)
 */

const DEFAULT_BASE_URL = "https://animesalt.in";
const ANILIST_API = "https://graphql.anilist.co";
const DEFAULT_ICON_URL = "https://animesalt.in/media/favicon.png";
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
    Accept: "application/json, text/html, */*;q=0.8"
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
    Accept: "application/json, text/plain, */*"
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

async function queryAniList(query, variables) {
  const res = await httpPost(
    ANILIST_API,
    JSON.stringify({ query: query, variables: variables || {} }),
    { "Content-Type": "application/json" }
  );
  if (!res.body) return null;
  try {
    const parsed = JSON.parse(res.body);
    return parsed && parsed.data ? parsed.data : null;
  } catch (e) {
    return null;
  }
}

function cleanText(str) {
  return String(str || "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&#x27;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function pickTitle(t) {
  if (!t) return "Untitled";
  return cleanText(t.english || t.romaji || t.native || "Untitled");
}

function mapAniListCard(m, base) {
  if (!m || !m.id || m.isAdult) return null;
  const title = pickTitle(m.title);
  const poster = (m.coverImage && (m.coverImage.extraLarge || m.coverImage.large || m.coverImage.medium)) || "";
  const backdrop = m.bannerImage || poster;
  const isMovie = String(m.format || "").toUpperCase() === "MOVIE";
  const rating = m.averageScore ? (Math.round(m.averageScore) / 10).toFixed(1) : "";
  const year = m.seasonYear ? String(m.seasonYear) : "";

  return {
    id: "al_" + m.id,
    title: title,
    url: base + "/anime/" + m.id,
    posterUrl: poster,
    backdropUrl: backdrop,
    type: isMovie ? "MOVIE" : "SERIES",
    year: year,
    quality: "1080p",
    languages: ["Hindi", "English", "Japanese"],
    genres: Array.isArray(m.genres) ? m.genres.slice(0, 6) : [],
    rating: rating,
    synopsis: cleanText(m.description || "").slice(0, 500)
  };
}

function getAiredEpisodeCount(node) {
  if (!node) return 12;
  if (node.nextAiringEpisode && Number(node.nextAiringEpisode.episode) > 1) {
    return Math.min(200, Number(node.nextAiringEpisode.episode) - 1);
  }
  if (Number(node.episodes) > 0) {
    return Math.min(200, Number(node.episodes));
  }
  return 12;
}

function isSeriesFormat(fmt) {
  const f = String(fmt || "").toUpperCase();
  return f === "TV" || f === "TV_SHORT" || f === "ONA";
}

const CARD_FIELDS = `
  id
  format
  status
  isAdult
  seasonYear
  averageScore
  episodes
  nextAiringEpisode { episode }
  title { english romaji native }
  coverImage { extraLarge large }
  bannerImage
  genres
  description(asHtml: false)
`;

const DETAIL_QUERY = `
query ($id: Int) {
  Media(id: $id, type: ANIME) {
    ${CARD_FIELDS}
    relations {
      edges {
        relationType
        node {
          id
          type
          format
          status
          isAdult
          episodes
          nextAiringEpisode { episode }
          seasonYear
          title { english romaji }
          coverImage { extraLarge large }
          bannerImage
        }
      }
    }
  }
}`;

function pickRelatedNode(media, relType) {
  const edges = (media && media.relations && Array.isArray(media.relations.edges)) ? media.relations.edges : [];
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    if (!e || e.relationType !== relType || !e.node) continue;
    const n = e.node;
    if (n.type !== "ANIME" || n.isAdult) continue;
    if (!isSeriesFormat(n.format)) continue;
    if (String(n.status || "").toUpperCase() === "NOT_YET_RELEASED") continue;
    return n;
  }
  return null;
}

async function fetchMediaWithRelations(id) {
  const data = await queryAniList(DETAIL_QUERY, { id: Number(id) });
  return (data && data.Media) ? data.Media : null;
}

function extractExplicitSeasonPart(title) {
  const s = String(title || "");
  const sm = s.match(/\bseason\s*(\d{1,2})\b/i) || s.match(/\b(\d{1,2})(?:st|nd|rd|th)\s+season\b/i);
  const pm = s.match(/\b(?:part|cour)\s*(\d{1,2})\b/i);
  return {
    season: sm ? parseInt(sm[1], 10) : 0,
    part: pm ? parseInt(pm[1], 10) : 0
  };
}

function parseOrigin(url) {
  const m = String(url || "").match(/^(https?:\/\/[^\/]+)/i);
  return m ? m[1] : "";
}

function parseMasterAudioAndQuality(m3u8Text) {
  const text = String(m3u8Text || "");
  const langs = [];
  const seen = {};
  const re = /#EXT-X-MEDIA:[^\n]*TYPE=AUDIO[^\n]*/gi;
  let m;
  while ((m = re.exec(text)) !== null) {
    const line = m[0];
    const nm = line.match(/NAME="([^"]+)"/i);
    const lm = line.match(/LANGUAGE="([^"]+)"/i);
    const raw = (nm && nm[1]) || (lm && lm[1]) || "";
    const label = raw.trim();
    if (label && !seen[label.toLowerCase()]) {
      seen[label.toLowerCase()] = true;
      langs.push(label);
    }
  }
  // Sort Hindi -> English -> Japanese -> Tamil -> Telugu -> others
  const order = { hindi: 0, english: 1, japanese: 2, tamil: 3, telugu: 4 };
  langs.sort(function (a, b) {
    const ia = Object.prototype.hasOwnProperty.call(order, a.toLowerCase()) ? order[a.toLowerCase()] : 9;
    const ib = Object.prototype.hasOwnProperty.call(order, b.toLowerCase()) ? order[b.toLowerCase()] : 9;
    return ia - ib;
  });

  let maxH = 0;
  const rre = /RESOLUTION=\d+x(\d+)/gi;
  let rm;
  while ((rm = rre.exec(text)) !== null) {
    const h = parseInt(rm[1], 10) || 0;
    if (h > maxH) maxH = h;
  }
  let q = "HLS Auto";
  if (maxH >= 1080) q = "1080p HLS";
  else if (maxH >= 720) q = "720p HLS";
  else if (maxH >= 480) q = "480p HLS";
  return { quality: q, audioLanguages: langs };
}

async function resolveRavokServer(srv, baseUrl) {
  const srvUrl = String(srv && srv.url || "").trim();
  const hashM = srvUrl.match(/\/video\/([a-zA-Z0-9_-]+)/i);
  if (!hashM) return null;
  const hash = hashM[1];
  const origin = parseOrigin(srvUrl) || "https://ravok.buzz";
  const apiUrl = origin + "/player/index.php?data=" + encodeURIComponent(hash) + "&do=getVideo";
  const body = "hash=" + encodeURIComponent(hash) + "&r=" + encodeURIComponent(baseUrl + "/");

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

const MP_ENC_KEY = "i?LMTAx0Q6,:}50U";
const MP_ENC_IV = "W0;27ToaUpl_P%'c";

const AES_TABLES = (function () {
  function mul(a, b) {
    let p = 0;
    for (let i = 0; i < 8; i++) {
      if (b & 1) p ^= a;
      const hi = a & 0x80;
      a = (a << 1) & 0xff;
      if (hi) a ^= 0x1b;
      b >>>= 1;
    }
    return p;
  }
  function pow(a, n) {
    let r = 1;
    while (n > 0) {
      if (n & 1) r = mul(r, a);
      a = mul(a, a);
      n >>>= 1;
    }
    return r;
  }
  const sbox = new Uint8Array(256);
  const invSbox = new Uint8Array(256);
  for (let x = 0; x < 256; x++) {
    const inv = x === 0 ? 0 : pow(x, 254);
    const s = inv ^ ((inv << 1) | (inv >>> 7)) ^ ((inv << 2) | (inv >>> 6)) ^
      ((inv << 3) | (inv >>> 5)) ^ ((inv << 4) | (inv >>> 4)) ^ 0x63;
    sbox[x] = s & 0xff;
    invSbox[s & 0xff] = x;
  }
  const rcon = [0x00, 0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36];
  return { sbox: sbox, invSbox: invSbox, rcon: rcon, mul: mul };
})();

function b64UrlToBytes(str) {
  const alpha = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let s = String(str || "").replace(/-/g, "+").replace(/_/g, "/").replace(/[^A-Za-z0-9+/]/g, "");
  while (s.length % 4) s += "=";
  const out = [];
  for (let i = 0; i < s.length; i += 4) {
    const c1 = alpha.indexOf(s.charAt(i));
    const c2 = alpha.indexOf(s.charAt(i + 1));
    const c3 = s.charAt(i + 2) === "=" ? -1 : alpha.indexOf(s.charAt(i + 2));
    const c4 = s.charAt(i + 3) === "=" ? -1 : alpha.indexOf(s.charAt(i + 3));
    if (c1 < 0 || c2 < 0) break;
    out.push((c1 << 2) | (c2 >>> 4));
    if (c3 >= 0) out.push(((c2 & 15) << 4) | (c3 >>> 2));
    if (c4 >= 0) out.push(((c3 & 3) << 6) | c4);
  }
  return new Uint8Array(out);
}

function asciiPadBytes(str, len) {
  const out = new Uint8Array(len);
  const s = String(str || "");
  for (let i = 0; i < s.length && i < len; i++) out[i] = s.charCodeAt(i) & 0xff;
  return out;
}

function bytesToUtf8(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    const b0 = bytes[i];
    if (b0 < 0x80) {
      out += String.fromCharCode(b0);
    } else if ((b0 & 0xe0) === 0xc0 && i + 1 < bytes.length) {
      out += String.fromCharCode(((b0 & 0x1f) << 6) | (bytes[++i] & 0x3f));
    } else if ((b0 & 0xf0) === 0xe0 && i + 2 < bytes.length) {
      out += String.fromCharCode(((b0 & 0x0f) << 12) | ((bytes[++i] & 0x3f) << 6) | (bytes[++i] & 0x3f));
    } else if (i + 3 < bytes.length) {
      const cp = (((b0 & 0x07) << 18) | ((bytes[++i] & 0x3f) << 12) | ((bytes[++i] & 0x3f) << 6) | (bytes[++i] & 0x3f)) - 0x10000;
      out += String.fromCharCode(0xd800 + (cp >>> 10), 0xdc00 + (cp & 0x3ff));
    }
  }
  return out;
}

function aes256CbcDecrypt(ctBytes, keyBytes, ivBytes) {
  if (!ctBytes || ctBytes.length < 16 || ctBytes.length % 16 !== 0) return null;
  const sbox = AES_TABLES.sbox;
  const invSbox = AES_TABLES.invSbox;
  const rcon = AES_TABLES.rcon;
  const mul = AES_TABLES.mul;

  // Expand 32-byte key -> 240 bytes (15 round keys)
  const rk = new Uint8Array(240);
  rk.set(keyBytes.subarray(0, 32), 0);
  for (let w = 8; w < 60; w++) {
    let b0 = rk[(w - 1) * 4];
    let b1 = rk[(w - 1) * 4 + 1];
    let b2 = rk[(w - 1) * 4 + 2];
    let b3 = rk[(w - 1) * 4 + 3];
    if (w % 8 === 0) {
      const t = b0;
      b0 = sbox[b1] ^ rcon[w / 8];
      b1 = sbox[b2];
      b2 = sbox[b3];
      b3 = sbox[t];
    } else if (w % 8 === 4) {
      b0 = sbox[b0];
      b1 = sbox[b1];
      b2 = sbox[b2];
      b3 = sbox[b3];
    }
    rk[w * 4] = rk[(w - 8) * 4] ^ b0;
    rk[w * 4 + 1] = rk[(w - 8) * 4 + 1] ^ b1;
    rk[w * 4 + 2] = rk[(w - 8) * 4 + 2] ^ b2;
    rk[w * 4 + 3] = rk[(w - 8) * 4 + 3] ^ b3;
  }

  function addKey(st, round) {
    const off = round * 16;
    for (let i = 0; i < 16; i++) st[i] ^= rk[off + i];
  }
  function invShiftRows(st) {
    let t = st[13]; st[13] = st[9]; st[9] = st[5]; st[5] = st[1]; st[1] = t;
    t = st[2]; st[2] = st[10]; st[10] = t;
    t = st[6]; st[6] = st[14]; st[14] = t;
    t = st[3]; st[3] = st[7]; st[7] = st[11]; st[11] = st[15]; st[15] = t;
  }
  function invSubBytes(st) {
    for (let i = 0; i < 16; i++) st[i] = invSbox[st[i]];
  }
  function invMixColumns(st) {
    for (let c = 0; c < 4; c++) {
      const i = c * 4;
      const a0 = st[i], a1 = st[i + 1], a2 = st[i + 2], a3 = st[i + 3];
      st[i]     = mul(a0, 14) ^ mul(a1, 11) ^ mul(a2, 13) ^ mul(a3, 9);
      st[i + 1] = mul(a0, 9)  ^ mul(a1, 14) ^ mul(a2, 11) ^ mul(a3, 13);
      st[i + 2] = mul(a0, 13) ^ mul(a1, 9)  ^ mul(a2, 14) ^ mul(a3, 11);
      st[i + 3] = mul(a0, 11) ^ mul(a1, 13) ^ mul(a2, 9)  ^ mul(a3, 14);
    }
  }

  const out = new Uint8Array(ctBytes.length);
  let prev = ivBytes;
  const st = new Uint8Array(16);

  for (let off = 0; off < ctBytes.length; off += 16) {
    for (let i = 0; i < 16; i++) st[i] = ctBytes[off + i];
    addKey(st, 14);
    for (let r = 13; r >= 1; r--) {
      invShiftRows(st);
      invSubBytes(st);
      addKey(st, r);
      invMixColumns(st);
    }
    invShiftRows(st);
    invSubBytes(st);
    addKey(st, 0);
    for (let i = 0; i < 16; i++) out[off + i] = st[i] ^ prev[i];
    prev = ctBytes.subarray(off, off + 16);
  }

  const pad = out[out.length - 1];
  if (pad < 1 || pad > 16) return null;
  for (let i = out.length - pad; i < out.length; i++) {
    if (out[i] !== pad) return null;
  }
  return out.subarray(0, out.length - pad);
}

function decryptMegaPlayEnc(encStr) {
  try {
    const ct = b64UrlToBytes(encStr);
    const pt = aes256CbcDecrypt(ct, asciiPadBytes(MP_ENC_KEY, 32), asciiPadBytes(MP_ENC_IV, 16));
    if (!pt) return null;
    return JSON.parse(bytesToUtf8(pt));
  } catch (e) {
    return null;
  }
}

async function resolveMegaPlayServer(srv, baseUrl) {
  const srvUrl = String(srv && srv.url || "").trim();
  const origin = parseOrigin(srvUrl) || "https://megaplay.buzz";
  const pageRes = await httpGet(srvUrl, { Referer: baseUrl + "/" });
  if (!pageRes.ok || !pageRes.body) return null;

  const idM = pageRes.body.match(/data-id=["'](\d+)["']/i);
  if (!idM) return null;
  const srcRes = await httpGet(origin + "/stream/getSources?id=" + idM[1], {
    Referer: srvUrl,
    "X-Requested-With": "XMLHttpRequest"
  });
  if (!srcRes.ok || !srcRes.body) return null;

  let j = null;
  try {
    j = JSON.parse(srcRes.body);
  } catch (e) {
    return null;
  }
  let fileUrl = "";
  if (j && j.enc) {
    const dec = decryptMegaPlayEnc(j.enc);
    if (dec && typeof dec.file === "string") fileUrl = dec.file;
  }
  if (!fileUrl && j && j.sources) {
    if (typeof j.sources === "string") fileUrl = j.sources;
    else if (Array.isArray(j.sources) && j.sources[0]) fileUrl = j.sources[0].file || j.sources[0].url || "";
    else if (typeof j.sources === "object") fileUrl = j.sources.file || j.sources.url || "";
  }
  fileUrl = String(fileUrl || "").trim();
  if (!fileUrl || !/^https?:\/\//i.test(fileUrl)) return null;

  const subtitles = [];
  const tracks = Array.isArray(j && j.tracks) ? j.tracks : [];
  for (let i = 0; i < tracks.length; i++) {
    const t = tracks[i];
    if (!t || !t.file) continue;
    const kind = String(t.kind || "").toLowerCase();
    if (kind === "thumbnails") continue;
    if (kind === "captions" || kind === "subtitles" || /\.(?:vtt|srt|ass)(\?|$)/i.test(t.file)) {
      const lbl = String(t.label || "English").trim();
      subtitles.push({
        url: String(t.file).trim(),
        label: lbl,
        language: lbl,
        lang: lbl.toLowerCase().slice(0, 2) || "en"
      });
    }
  }

  const isDub = String(srv && srv.type || "").toLowerCase() === "dub";
  const playHeaders = {
    "User-Agent": DEFAULT_UA,
    Referer: origin + "/",
    Origin: origin
  };

  return {
    _rank: isDub ? 820 : 800,
    url: fileUrl,
    quality: "HLS · MegaPlay " + (isDub ? "Dub" : "Sub"),
    isHls: true,
    headers: playHeaders,
    audioLanguages: isDub ? ["English"] : ["Japanese"],
    subtitles: subtitles
  };
}

const provider = {
  meta: {
    id: "animesalt",
    name: "AnimeSalt",
    version: "2.0.0",
    baseUrl: DEFAULT_BASE_URL,
    iconUrl: DEFAULT_ICON_URL,
    nsfw: false,
    posterStyle: "portrait"
  },

  async getHome(page) {
    const base = getBaseUrl();
    const p = Math.max(1, Number(page) || 1);
    const q = `
    query ($p: Int) {
      trending: Page(page: $p, perPage: 20) {
        media(type: ANIME, sort: TRENDING_DESC, isAdult: false, status_not: NOT_YET_RELEASED) { ${CARD_FIELDS} }
      }
      popular: Page(page: $p, perPage: 20) {
        media(type: ANIME, sort: POPULARITY_DESC, isAdult: false, format: TV) { ${CARD_FIELDS} }
      }
      airing: Page(page: $p, perPage: 20) {
        media(type: ANIME, sort: POPULARITY_DESC, isAdult: false, status: RELEASING) { ${CARD_FIELDS} }
      }
      top: Page(page: $p, perPage: 20) {
        media(type: ANIME, sort: SCORE_DESC, isAdult: false, format: TV) { ${CARD_FIELDS} }
      }
      movies: Page(page: $p, perPage: 20) {
        media(type: ANIME, sort: POPULARITY_DESC, isAdult: false, format: MOVIE, status_not: NOT_YET_RELEASED) { ${CARD_FIELDS} }
      }
    }`;

    const data = await queryAniList(q, { p: p });
    if (!data) throw new Error("Failed to load AnimeSalt home sections");

    const defs = [
      { key: "trending", title: "Trending Anime", cat: "trending" },
      { key: "airing", title: "Currently Airing", cat: "airing" },
      { key: "popular", title: "Most Popular", cat: "popular" },
      { key: "top", title: "Top Rated", cat: "top" },
      { key: "movies", title: "Anime Movies", cat: "movies" }
    ];
    const sections = [];
    for (let i = 0; i < defs.length; i++) {
      const raw = (data[defs[i].key] && Array.isArray(data[defs[i].key].media)) ? data[defs[i].key].media : [];
      const items = raw.map(function (m) { return mapAniListCard(m, base); }).filter(Boolean);
      if (items.length) {
        sections.push({
          title: defs[i].title,
          categoryId: defs[i].cat,
          items: items
        });
      }
    }
    if (!sections.length) throw new Error("Failed to load AnimeSalt home sections");
    return { sections: sections };
  },

  async getCategory(categoryId, page) {
    const base = getBaseUrl();
    const p = Math.max(1, Number(page) || 1);
    const key = String(categoryId || "trending").toLowerCase();

    let args = "type: ANIME, sort: TRENDING_DESC, isAdult: false, status_not: NOT_YET_RELEASED";
    if (key === "airing") args = "type: ANIME, sort: POPULARITY_DESC, isAdult: false, status: RELEASING";
    else if (key === "popular") args = "type: ANIME, sort: POPULARITY_DESC, isAdult: false, format: TV";
    else if (key === "top") args = "type: ANIME, sort: SCORE_DESC, isAdult: false, format: TV";
    else if (key === "movies") args = "type: ANIME, sort: POPULARITY_DESC, isAdult: false, format: MOVIE, status_not: NOT_YET_RELEASED";

    const q = `query ($p: Int) { Page(page: $p, perPage: 25) { pageInfo { hasNextPage } media(${args}) { ${CARD_FIELDS} } } }`;
    const data = await queryAniList(q, { p: p });
    const raw = (data && data.Page && Array.isArray(data.Page.media)) ? data.Page.media : [];
    const items = raw.map(function (m) { return mapAniListCard(m, base); }).filter(Boolean);
    return {
      items: items,
      hasNextPage: Boolean(data && data.Page && data.Page.pageInfo && data.Page.pageInfo.hasNextPage)
    };
  },

  async search(query, page) {
    const base = getBaseUrl();
    const s = String(query || "").trim();
    const p = Math.max(1, Number(page) || 1);
    if (!s) return { items: [], hasNextPage: false };

    const q = `
    query ($s: String, $p: Int) {
      Page(page: $p, perPage: 25) {
        pageInfo { hasNextPage }
        media(type: ANIME, search: $s, isAdult: false, status_not: NOT_YET_RELEASED) { ${CARD_FIELDS} }
      }
    }`;
    const data = await queryAniList(q, { s: s, p: p });
    const raw = (data && data.Page && Array.isArray(data.Page.media)) ? data.Page.media : [];
    const items = raw.map(function (m) { return mapAniListCard(m, base); }).filter(Boolean);
    return {
      items: items,
      hasNextPage: Boolean(data && data.Page && data.Page.pageInfo && data.Page.pageInfo.hasNextPage)
    };
  },

  async getDetails(url) {
    const base = getBaseUrl();
    const mId = String(url || "").match(/\/(?:anime|watch)\/(\d+)/i) || String(url || "").match(/(\d+)/);
    if (!mId) throw new Error("Invalid AnimeSalt URL: " + url);
    const startId = parseInt(mId[1], 10);

    const initial = await fetchMediaWithRelations(startId);
    if (!initial) throw new Error("Failed to load AnimeSalt details for " + startId);

    const isMovie = String(initial.format || "").toUpperCase() === "MOVIE";
    if (isMovie) {
      const card = mapAniListCard(initial, base);
      card.type = "MOVIE";
      card.url = base + "/watch/" + initial.id + "/1";
      return { item: card, episodes: [] };
    }

    // Walk PREQUEL chain to Season 1 root (max 5 hops)
    const visited = {};
    let root = initial;
    visited[root.id] = true;
    for (let h = 0; h < 5; h++) {
      const prev = pickRelatedNode(root, "PREQUEL");
      if (!prev || visited[prev.id]) break;
      const fullPrev = await fetchMediaWithRelations(prev.id);
      if (!fullPrev) break;
      visited[fullPrev.id] = true;
      root = fullPrev;
    }

    // Walk SEQUEL chain forward from Season 1 root (max 8 hops)
    const chain = [root];
    const inChain = {};
    inChain[root.id] = true;
    let cur = root;
    for (let h = 0; h < 8; h++) {
      const next = pickRelatedNode(cur, "SEQUEL");
      if (!next || inChain[next.id]) break;
      const fullNext = await fetchMediaWithRelations(next.id);
      if (!fullNext) break;
      inChain[fullNext.id] = true;
      chain.push(fullNext);
      cur = fullNext;
    }

    // Build clean seasons: only merge explicit Part 2 / Cour 2 into the same season number
    const episodes = [];
    let currentSeason = 0;
    let currentSeasonEpOffset = 0;
    let lastExplicitSeason = 0;

    for (let i = 0; i < chain.length; i++) {
      const node = chain[i];
      const title = pickTitle(node.title);
      const sp = extractExplicitSeasonPart(title);
      const isContinuationPart =
        i > 0 &&
        sp.part >= 2 &&
        (sp.season === 0 || sp.season === lastExplicitSeason || sp.season === currentSeason);

      if (!isContinuationPart) {
        currentSeason += 1;
        currentSeasonEpOffset = 0;
      }
      if (sp.season > 0) lastExplicitSeason = sp.season;

      const count = getAiredEpisodeCount(node);
      const thumb = node.bannerImage || (node.coverImage && (node.coverImage.large || node.coverImage.extraLarge)) || "";
      for (let ep = 1; ep <= count; ep++) {
        const displayNum = currentSeasonEpOffset + ep;
        episodes.push({
          id: "s" + currentSeason + "e" + displayNum,
          season: currentSeason,
          number: displayNum,
          title: "Episode " + displayNum,
          url: base + "/watch/" + node.id + "/" + ep,
          thumbnailUrl: thumb
        });
      }
      currentSeasonEpOffset += count;
    }

    const card = mapAniListCard(root, base);
    card.type = "SERIES";
    return {
      item: card,
      episodes: episodes
    };
  },

  async getStreams(url) {
    const base = getBaseUrl();
    const wm = String(url || "").match(/\/watch\/(\d+)\/(\d+)/i);
    if (!wm) return { streams: [] };
    const anilistId = wm[1];
    const epNum = wm[2];

    const srvRes = await httpGet(
      base + "/api/servers?id=" + encodeURIComponent(anilistId) + "&ep=" + encodeURIComponent(epNum),
      { Referer: base + "/" }
    );
    if (!srvRes.ok || !srvRes.body) return { streams: [] };

    let parsed = null;
    try {
      parsed = JSON.parse(srvRes.body);
    } catch (e) {
      return { streams: [] };
    }
    const servers = Array.isArray(parsed && parsed.servers) ? parsed.servers : [];
    if (!servers.length) return { streams: [] };

    const tasks = [];
    const seen = {};
    for (let i = 0; i < servers.length; i++) {
      const s = servers[i];
      if (!s || !s.url || seen[s.url]) continue;
      seen[s.url] = true;
      if (/ravok\./i.test(s.url) || /\/video\/[a-f0-9]+/i.test(s.url)) {
        tasks.push(resolveRavokServer(s, base).catch(function () { return null; }));
      } else if (/megaplay\./i.test(s.url)) {
        tasks.push(resolveMegaPlayServer(s, base).catch(function () { return null; }));
      }
    }

    const resolved = (await Promise.all(tasks)).filter(Boolean);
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
