<div align="center">

<img src="https://raw.githubusercontent.com/ahmedsamir25032007-cmyk/GalxPlay/main/docs/favicon.svg" alt="GalxPlay Logo" width="88" />

# GalxPlay Official Providers

**Modular QuickJS Provider Repository for [GalxPlay](https://github.com/ahmedsamir25032007-cmyk/GalxPlay)**  
*Movies · Web Series · Anime · Manga Verse · Auto-Synced Domains*

<p>
  <a href="https://galxplay.vercel.app/"><img src="https://img.shields.io/badge/Official_Website-Download_App-38BDF8?style=for-the-badge" alt="Official Website" /></a>
  <a href="https://github.com/ahmedsamir25032007-cmyk/GalxPlay/releases/latest"><img src="https://img.shields.io/github/v/release/ahmedsamir25032007-cmyk/GalxPlay?style=for-the-badge&label=GalxPlay&color=F0D084" alt="Latest App Release" /></a>
  <img src="https://img.shields.io/badge/Catalog-v1.15.2_·_29_Sources-A78BFA?style=for-the-badge" alt="Catalog Version" />
  <img src="https://img.shields.io/badge/Auto_Sync-GitHub_Actions-34D399?style=for-the-badge" alt="Auto Sync" />
</p>

[Quick Setup](#-quick-setup) · [Provider Catalog](#-provider-catalog) · [Auto-Maintenance](#-automated-domain-maintenance) · [Main App](https://github.com/ahmedsamir25032007-cmyk/GalxPlay)

</div>

---

> [!IMPORTANT]
> **Why add this repository?** GalxPlay ships with only minimal built-in sources to stay lightweight and modular. Importing this repository once unlocks the complete catalog with automatic background updates and zero app reinstalls.

---

## ⚡ Quick Setup

### Option 1 — 1-Tap Setup *(Recommended)*
1. Open **GalxPlay** → **Me** → **Providers & Plugins**.
2. Tap **1-Tap Add Repo** on the **Unlock Full Catalog** banner.
3. Wait a few seconds while all SFW sources sync automatically.

### Option 2 — Manual Repository URL
Copy and paste this `repo.json` link into **Providers & Plugins → `+ Add Repo`**:

```text
https://raw.githubusercontent.com/ahmedsamir25032007-cmyk/galxplay-providers/main/repo.json
```

---

## 📦 Provider Catalog

<table>
  <tr>
    <td align="center" width="25%"><b>🎬 Movies, Series & Anime</b><br /><h2>8</h2><sub>SFW Video Sources</sub></td>
    <td align="center" width="25%"><b>📚 Manga Verse</b><br /><h2>6</h2><sub>SFW Manga Sources</sub></td>
    <td align="center" width="25%"><b>🔒 18+ Vault (Video)</b><br /><h2>8</h2><sub>Opt-In & Isolated</sub></td>
    <td align="center" width="25%"><b>🔞 18+ Vault (Manga)</b><br /><h2>7</h2><sub>Opt-In & Isolated</sub></td>
  </tr>
</table>

<details open>
<summary><b>🎬 Movies, Web Series & Anime — SFW (8)</b></summary>
<br />

| Provider | ID | Poster Style | Status | Script |
| :--- | :--- | :---: | :---: | :--- |
| **PvrPlay** | `pvrplay` | `Portrait` | `Active` | `providers/pvrplay.js` |
| **MovieBox** | `movieboxwatch` | `Portrait` | `Active` | `providers/movieboxwatch.js` |
| **MoviesDrive** | `moviesdrive` | `Portrait` | `Active` | `providers/moviesdrive.js` |
| **4KHDHub** | `4khdhub` | `Portrait` | `Active` | `providers/4khdhub.js` |
| **Anikoto** | `anikoto` | `Portrait` | `Active` | `providers/anikoto.js` |
| **AnimeSalt** | `animesalt` | `Portrait` | `Active` | `providers/animesalt.js` |
| **AniDream** | `anidream` | `Portrait` | `Active` | `providers/anidream.js` |
| **RareAnimes** | `rareanimes` | `Landscape` | `Active` | `providers/rareanimes.js` |

</details>

<details open>
<summary><b>📚 Manga Verse — SFW (6)</b></summary>
<br />

| Provider | ID | Poster Style | Status | Script |
| :--- | :--- | :---: | :---: | :--- |
| **WeebCentral** | `weebcentral` | `Portrait` | `Active` | `providers/weebcentral.js` |
| **MangaPill** | `mangapill` | `Portrait` | `Active` | `providers/mangapill.js` |
| **FlameComics** | `flamecomics` | `Portrait` | `Active` | `providers/flamecomics.js` |
| **MangaKatana** | `mangakatana` | `Portrait` | `Active` | `providers/mangakatana.js` |
| **Atsumaru** | `atsumaru` | `Portrait` | `Active` | `providers/atsumaru.js` |
| **MangaFreak** | `mangafreak` | `Portrait` | `Active` | `providers/mangafreak.js` |

</details>

<details>
<summary><b>🔒 18+ Vault — Video Sources (8)</b> · <i>Gated behind 18+ Vault toggle in Providers Hub</i></summary>
<br />

| Provider | ID | Poster Style | Status | Script |
| :--- | :--- | :---: | :---: | :--- |
| **MissAV** | `missav` | `Landscape` | `Active` | `providers/missav.js` |
| **123AV** | `123av` | `Landscape` | `Active` | `providers/123av.js` |
| **JavGuru** | `javguru` | `Landscape` | `Active` | `providers/javguru.js` |
| **HentaiMama** | `hentaimama` | `Portrait` | `Active` | `providers/hentaimama.js` |
| **HentaiHaven** | `hentaihaven` | `Portrait` | `Active` | `providers/hentaihaven.js` |
| **Pornhub** | `pornhub` | `Landscape` | `Active` | `providers/pornhub.js` |
| **xHamster** | `xhamster` | `Landscape` | `Active` | `providers/xhamster.js` |
| **Eporner** | `eporner` | `Landscape` | `Active` | `providers/eporner.js` |

</details>

<details>
<summary><b>🔞 18+ Vault — Manga Sources (7)</b> · <i>Isolated inside Manga Verse 18+ Vault</i></summary>
<br />

| Provider | ID | Poster Style | Status | Script |
| :--- | :--- | :---: | :---: | :--- |
| **Manhwa18** | `manhwa18` | `Portrait` | `Active` | `providers/manhwa18.js` |
| **HentaiFox** | `hentaifox` | `Portrait` | `Active` | `providers/hentaifox.js` |
| **Hentai20** | `hentai20` | `Portrait` | `Active` | `providers/hentai20.js` |
| **HentaiRox** | `hentairox` | `Portrait` | `Active` | `providers/hentairox.js` |
| **IMHentai** | `imhentai` | `Portrait` | `Active` | `providers/imhentai.js` |
| **HentaiEra** | `hentaiera` | `Portrait` | `Active` | `providers/hentaiera.js` |
| **Hentaiser** | `hentaiser` | `Portrait` | `Active` | `providers/hentaiser.js` |

</details>

---

## 🛠️ Automated Domain Maintenance & Runtime Features

| Capability | Description |
| :--- | :--- |
| **Live Domain Registry (`urls.json`)** | Tracks active domains and fallback mirrors for every provider. |
| **Scheduled Health Checks** | GitHub Actions (`check-urls.yml` & `sync-urls.yml`) verifies live domains, runs Node.js syntax checks, and pushes fixes automatically. |
| **Custom Domain Override** | Users can override any provider's mirror directly from **Providers Hub → Settings** (`BASE_URL_OVERRIDE`). |
| **Sandboxed `kvStore` (`v2.15.0+`)** | Providers can store per-provider session tokens/settings cleanly via `await kvStore.get/set/delete/keys/clear`. |
| **Deprecation Lifecycle (`v2.15.0+`)** | Marking a source `"disabled": true` in `repo.json` flags it as **DEPRECATED** in-app for 1-tap cleanup and hides it from new installs. |

---

## ⚖️ Disclaimer

This repository contains **JavaScript metadata and stream-extraction scripts only**. No media files, videos, or manga chapters are hosted or distributed here. Users are solely responsible for ensuring their usage complies with local laws.

---

<div align="center">

Built for **[GalxPlay](https://github.com/ahmedsamir25032007-cmyk/GalxPlay)** · [Official Website](https://galxplay.vercel.app/) · [Latest APK Release](https://github.com/ahmedsamir25032007-cmyk/GalxPlay/releases/latest)

</div>
