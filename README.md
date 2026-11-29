# UltraRec

> ⚡ **Blazing-fast, 100% in-browser screen recorder** — no uploads, no account, no server.

[![Vercel](https://img.shields.io/badge/deployed-Vercel-black?logo=vercel)](https://ultrarec.vercel.app)
[![React](https://img.shields.io/badge/React-19-61dafb?logo=react)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178c6?logo=typescript)](https://typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-6-646cff?logo=vite)](https://vite.dev)

---

## ✨ Features

| Feature | Detail |
|---|---|
| 🎬 Screen Recording | Capture any tab, window, or full screen at up to 60 fps |
| 🎙 Microphone | Mix mic audio with noise suppression + echo cancellation |
| 🔊 System Audio | Capture system/browser audio (Chrome supported) |
| ⏸ Pause / Resume | Non-destructive pause without splitting the recording |
| 🎞 MP4 Export | In-browser FFmpeg.wasm conversion — nothing leaves your device |
| 🌐 WebM Export | Zero-convert instant export via VP9 codec |
| 🌗 Dark / Light | Fully themeable UI |
| 📱 Responsive | Works on desktop, tablet, and mobile |
| ♿ Accessible | Semantic HTML, ARIA labels, keyboard navigable |
| ⚡ LCP Optimized | Inline critical CSS skeleton, font preload, code-split chunks |

## 🚀 Getting Started

```bash
# Install dependencies
npm install

# Start dev server
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview
```

> **Note:** FFmpeg.wasm requires `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` headers. These are set in both `vite.config.ts` (dev) and `vercel.json` (production).

## 🗂 Project Structure

```
UltraRec/
├── public/
│   └── icon.svg         # App vector icon
├── src/
│   ├── App.tsx          # Main application component
│   ├── index.css        # Global styles (custom properties, responsive)
│   └── main.tsx         # React entry point
├── index.html           # SEO-optimized HTML shell with LCP skeleton
├── vite.config.ts       # Vite + build config (code splitting)
├── vercel.json          # Vercel headers + SPA rewrite rules
└── package.json
```

## 🧰 Tech Stack

- **React 19** — UI framework
- **TypeScript 5.8** — Type safety
- **Vite 6** — Lightning-fast build tool
- **@ffmpeg/ffmpeg** — WASM-based in-browser video conversion
- **MediaRecorder API** — Native browser recording
- **getDisplayMedia API** — Screen capture

## 📦 Deployment

This project is deployed on **Vercel** with:
- SPA fallback rewrite
- Strict security headers (COOP/COEP for SharedArrayBuffer / FFmpeg.wasm)
- Immutable cache for static assets

## 📄 License

MIT © UltraRec
