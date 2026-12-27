# GalxPlay Official Providers

Official external provider repository for **[GalxPlay](https://github.com/ahmedsamir25032007-cmyk/GalxPlay)** — a Liquid Glass Cosmic Android Cinema, Anime & Manga Player.

> [!IMPORTANT]
> **Why you must add this repository:** GalxPlay ships with only minimal built-in sources. Import this repository once to unlock all movies, web series, anime, and Manga Verse sources with automatic background updates.

---

## Official Repository Link (`repo.json`)

```text
https://raw.githubusercontent.com/ahmedsamir25032007-cmyk/galxplay-providers/main/repo.json
```

---

## How to Add in GalxPlay

### Option 1: 1-Tap Setup (Recommended)
1. Open **GalxPlay** -> **Me** -> **Providers & Plugins**.
2. Tap **1-Tap Add Repo** on the **Unlock Full Catalog** banner.
3. Wait a few seconds for providers to sync automatically.

### Option 2: Manual Import
1. Copy the `repo.json` URL above.
2. Open **GalxPlay** -> **Me** -> **Providers & Plugins** -> tap **+**.
3. Paste the URL and confirm. GalxPlay automatically keeps providers updated on launch.

---

## Included Providers (`v1.15.1` · 29 Total)

### Movies, Series & Anime (8)
| Provider | ID | Script Path | Style |
| :--- | :--- | :--- | :--- |
| **PvrPlay** | `pvrplay` | `providers/pvrplay.js` | `portrait` |
| **MovieBox** | `movieboxwatch` | `providers/movieboxwatch.js` | `portrait` |
| **MoviesDrive** | `moviesdrive` | `providers/moviesdrive.js` | `portrait` |
| **4KHDHub** | `4khdhub` | `providers/4khdhub.js` | `portrait` |
| **Anikoto** | `anikoto` | `providers/anikoto.js` | `portrait` |
| **AnimeSalt** | `animesalt` | `providers/animesalt.js` | `portrait` |
| **AniDream** | `anidream` | `providers/anidream.js` | `portrait` |
| **RareAnimes** | `rareanimes` | `providers/rareanimes.js` | `landscape` |

### Manga Verse — SFW (6)
| Provider | ID | Script Path | Style |
| :--- | :--- | :--- | :--- |
| **WeebCentral** | `weebcentral` | `providers/weebcentral.js` | `portrait` |
| **MangaPill** | `mangapill` | `providers/mangapill.js` | `portrait` |
| **FlameComics** | `flamecomics` | `providers/flamecomics.js` | `portrait` |
| **MangaKatana** | `mangakatana` | `providers/mangakatana.js` | `portrait` |
| **Atsumaru** | `atsumaru` | `providers/atsumaru.js` | `portrait` |
| **MangaFreak** | `mangafreak` | `providers/mangafreak.js` | `portrait` |

### 18+ Vault — Video (8)
*(Gated behind 18+ Vault toggle inside Providers Hub)*

| Provider | ID | Script Path | Style |
| :--- | :--- | :--- | :--- |
| **MissAV** | `missav` | `providers/missav.js` | `landscape` |
| **123AV** | `123av` | `providers/123av.js` | `landscape` |
| **JavGuru** | `javguru` | `providers/javguru.js` | `landscape` |
| **HentaiMama** | `hentaimama` | `providers/hentaimama.js` | `portrait` |
| **HentaiHaven** | `hentaihaven` | `providers/hentaihaven.js` | `portrait` |
| **Pornhub** | `pornhub` | `providers/pornhub.js` | `landscape` |
| **xHamster** | `xhamster` | `providers/xhamster.js` | `landscape` |
| **Eporner** | `eporner` | `providers/eporner.js` | `landscape` |

### 18+ Vault — Manga Verse (7)
*(Isolated inside Manga Verse 18+ Vault)*

| Provider | ID | Script Path | Style |
| :--- | :--- | :--- | :--- |
| **Manhwa18** | `manhwa18` | `providers/manhwa18.js` | `portrait` |
| **HentaiFox** | `hentaifox` | `providers/hentaifox.js` | `portrait` |
| **Hentai20** | `hentai20` | `providers/hentai20.js` | `portrait` |
| **HentaiRox** | `hentairox` | `providers/hentairox.js` | `portrait` |
| **IMHentai** | `imhentai` | `providers/imhentai.js` | `portrait` |
| **HentaiEra** | `hentaiera` | `providers/hentaiera.js` | `portrait` |
| **Hentaiser** | `hentaiser` | `providers/hentaiser.js` | `portrait` |

---

## Automated Domain Maintenance
- `urls.json` tracks live provider domains and fallback mirrors.
- GitHub Actions (`check-urls.yml` & `sync-urls.yml`) automatically verifies domains, runs Node.js syntax checks, and syncs updates without needing an app rebuild.

---

**Download GalxPlay:** [Official Website](https://galxplay.vercel.app/) · [Latest GitHub Release](https://github.com/ahmedsamir25032007-cmyk/GalxPlay/releases/latest)
