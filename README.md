# LoomDeck

[English](README.md) | [简体中文](README.zh-CN.md)

**A serene browser start page and developer desk uniting multi-engine search, curated quick links, full browser bookmark management, open tab sessions, custom wallpapers, and GH-Proxy GitHub & Docker acceleration.**

## Highlights

- **Google-Style Start Page**: Centered live clock, multi-engine search switcher (Google, Bing, Baidu, DuckDuckGo, GitHub, Perplexity, Bilibili, Custom), draggable Quick Links grid, and global `⌘K / Ctrl+K` command palette.
- **Browser Bookmarks Manager**: Native `chrome.bookmarks` folder tree, search, folder & bookmark creation, editing, pinning to Start Page, and full drag-and-drop reordering & cross-folder moving.
- **Tabs & Sessions**: Domain & Chrome Tab Group organizer, tab sleep/dedupe, and collapsible Saved Sessions.
- **GH-Proxy Acceleration**: 4 preset mirror nodes (`v4.gh-proxy.org`, `v6.gh-proxy.org`, `gh-proxy.org`, `gh-proxy.com`) + custom domains, GitHub webpage boost injection, optional HTTP download interception, toggleable `<> Code` Git Clone injection, private repo GitHub PAT support, and a full Git & Docker Mirror Workshop.
- **Wallpaper Studio & Backup**: 4 paper themes, 6 atmospheric presets, local image upload / URL wallpaper with blur & dim scrim controls, local JSON export/import, and a v2 sync schema ready for upcoming GitHub / Google cloud sync.

## Build & Load

```bash
bun install
bun test
bun run build
```

Load [`dist/`](dist/) as an unpacked extension in `chrome://extensions`.
