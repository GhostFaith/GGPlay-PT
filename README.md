# GG Play PT (Stremio Addon PT-PT) 🇵🇹🎬🧸

> **High-performance Stremio Addon for Movies, Series, and Animation in European Portuguese (PT-PT) and Portuguese Cinema**, featuring direct HTTP/HLS streams and enterprise-grade security architecture.

---

## 📌 Why did legacy addons stop working?

Previous addons (`anima-o-pt-pt-addon-stremio` and `filme-series-e-novelas-portuguesas`) failed due to three critical issues:

1. **ISP DNS Blocking in Portugal (DNS RPZ / MAPiNET)**:
   - Original upstream domains (`tvparapobreskids.com` and `novelasportuguesas.com`) were blocked by Portuguese ISPs (MEO, NOS, Vodafone) at IP `13.39.171.53`, returning **HTTP 451 (Unavailable For Legal Reasons)**.
2. **Vercel Serverless Timeout (10 seconds)**:
   - Legacy scrapers ran synchronous loops of up to 500 HTML pages per catalog request. On Vercel's free tier, serverless functions time out after 10 seconds, causing `504 Gateway Timeout`.
3. **Cold-Start Cache Loss**:
   - In-memory global cache variables were wiped on every Vercel cold start, forcing repeated full scrapes for every user.

---

## ✨ How GG Play PT solves this:

* **Hybrid Catalog Architecture (0ms latency)**:
  - **Tier 1 (Instant Seed)**: Curated catalog of classic animated titles and Portuguese cinema (The Lion King, Shrek, Toy Story, Finding Nemo, Cars, Shin Chan, Balas & Bolinhos, Variações, etc.) with instant responses resilient to upstream outages.
  - **Tier 2 (Dynamic Sync)**: Smart caching with real-time request deduplication.
* **Fast HTTP / HLS Streams on Cloudflare CDN**:
  - High-speed direct streams with verified **European Portuguese (PT-PT)** audio and dubbing in 4K, 1080p, and 720p.
* **Hardened Security (Based on `stremio-http-addon`)**:
  - **Anti-SSRF Protection**: Blocks private IP ranges (`127.0.0.1`, `10.0.0.0/8`, `192.168.0.0/16`, AWS/GCP `169.254.169.254`).
  - **HMAC-SHA256 Cryptographic Signing**: Proxy endpoints require a signed token with temporary expiration, preventing open-relay abuse.
  - **Sliding-Window Rate Limiting**: Per-IP traffic protection against botnets and abusive scraping.
  - **CRLF Injection Prevention**: Strict sanitization of headers and Stremio IDs.

---

## 🚀 Running Locally

### 1. 1-Click Start (Windows)
Double-click:
* **`Iniciar-GG-Play.bat`** (or `start.bat`)

The script will:
- Check if Node.js is installed.
- Automatically install dependencies on first run.
- Start the local server on port 7000.
- Automatically open the Installation Panel in your browser (`http://127.0.0.1:7000`).

> 💡 **Tip:** You can run `Criar-Atalho-Ambiente-Trabalho.bat` to create a shortcut directly on your Desktop!

### 2. Start via Terminal (Optional)
```bash
# Install dependencies
npm install

# Run tests
npm test

# Start server
npm start
```

Once started:
- **Web Installation Panel:** `http://127.0.0.1:7000`
- **Manifest URL:** `http://127.0.0.1:7000/manifest.json`
- **Install directly in Stremio:** `stremio://127.0.0.1:7000/manifest.json`

---

## ⚡ Deploy to Vercel (Free)

The project already includes `vercel.json` and `api/index.js` configured for Vercel:

1. Install the Vercel CLI or use the web dashboard:
   ```bash
   npm i -g vercel
   vercel
   ```
2. After deploying, your addon will be available 24/7 at:
   `https://your-project.vercel.app/manifest.json`

---

## 📺 How to Install in Stremio (Smart TV, PC, Mobile)

1. Open the **Stremio** app.
2. Click the puzzle icon 🧩 (**Addons**).
3. In the top search bar, paste your manifest URL:
   ```text
   https://your-project.vercel.app/manifest.json
   ```
4. Click **Install**!
